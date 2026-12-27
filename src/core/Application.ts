import { Log, type LogSpecification } from "./Log";
import type { Layer } from "./Layer";
import type { Event } from "./Event";
import { LayerStack } from "./LayerStack";
import { EventBus } from "./EventBus";
import { ServiceContainer, type ServiceIdentifier } from "./ServiceContainer";
import { ServiceLocator } from "./ServiceLocator";
import type { Service } from "./Service";
import { InvalidArgumentError } from "./Errors";

/**
 * Holds specification data for the Application.
 *
 * @export
 * @interface ApplicationSpecification
 */
export interface ApplicationSpecification {
    /**
     * The name of the Application. Used for logging.
     *
     * @type {string}
     * @memberof ApplicationSpecification
     */
    name: string;

    /**
     * If `true`, the application will run a continuous update loop (`tick`).
     * This is useful for real-time applications like games or simulations.
     * If `false` or `undefined`, the application will run in Event-Driven mode
     * (no loop), which is ideal for REST APIs or WebSockets services to save resources.
     *
     * @type {boolean}
     * @memberof ApplicationSpecification
     */
    runLoop?: boolean;
}

/**
 * The main `Application` class.
 *
 * It is responsible for managing the `ServiceContainer`,
 * `LayerStack`, and the main application loop.
 *
 * @export
 * @class Application
 * @example
 * ```typescript
 * // Example 1: API Mode (Default)
 * const app = new Application({ name: "MyAPI" });
 * app.run(); // Runs without a loop, waiting for events.
 *
 * // Example 2: Game Loop Mode
 * const app = new Application({ name: "MyGame", runLoop: true });
 * app.run(); // Starts the continuous tick loop.
 * ```
 */
export class Application {
    /**
     * The `LayerStack` for the `Application`.
     *
     * @private
     * @type {LayerStack}
     * @memberof Application
     */
    private layerStack: LayerStack = new LayerStack();

    /**
     * The `ApplicationSpecification`.
     *
     * @private
     * @type {ApplicationSpecification}
     * @memberof Application
     */
    private specification: ApplicationSpecification;

    /**
     * Variable that holds the running state of the `Application`.
     *
     * @private
     * @type {boolean}
     * @memberof Application
     */
    private running: boolean = false;

    /**
     * Variable that holds the last tick time of the `Application`.
     *
     * @private
     * @type {number}
     * @memberof Application
     */
    private lastTickTime: number = 0;

    /**
     * The `Application`'s internal `ServiceContainer`.
     *
     * @private
     * @type {ServiceContainer}
     * @memberof Application
     */
    private serviceContainer: ServiceContainer = new ServiceContainer();

    /**
     * Variable that tracks whether a close/shutdown is already in progress
     * to prevent duplicate shutdown sequences.
     *
     * @private
     * @type {boolean}
     * @memberof Application
     */
    private closing: boolean = false;

    /**
     * Creates an instance of `Application`.
     *
     * @param {ApplicationSpecification} specification The `ApplicationSpecification`.
     * @throws {InvalidArgumentError} If the `name` in the specification is null, undefined, or empty.
     * @memberof Application
     */
    constructor(specification: ApplicationSpecification) {
        if (!specification.name?.trim()) {
            throw new InvalidArgumentError(
                "Application::constructor - 'name' must be a non-empty string.",
            );
        }

        this.specification = specification;

        this.initialize();
    }

    /**
     * Starts the application.
     *
     * If `runLoop` is `true`, it starts the non-blocking main loop, which will
     * begin processing `onUpdate` ticks for all layers.
     * Otherwise, it runs in Event-Driven mode.
     *
     * @memberof Application
     */
    public run(): void {
        Log.info("Application::run - Starting Application");

        // Set the `running` flag.
        this.running = true;

        // Only start the `tick` if the configuration requests it.
        if (this.specification.runLoop) {
            Log.info("Application::run - Starting Main Loop (tick Mode)");

            // initialize `lastTickTime` *before* starting the loop.
            this.lastTickTime = Date.now();

            // Start the first tick.
            // The tick() method will schedule itself to run again,
            // creating the non-blocking loop.
            this.tick();
        } else {
            Log.info("Application::run - Started in Event-Driven Mode (No Loop)");

            // Node.js will keep the process alive as long as there
            // are active event listeners (such as the HTTP server).
        }
    }

    /**
     * Internal method for the application's main loop.
     * Yields to the Node.js event loop using `setImmediate`
     * to prevent blocking.
     *
     * @private
     * @memberof Application
     */
    private tick(): void {
        // If `running` was set to false
        // we stop the loop and run `shutdown`.
        if (!this.running) {
            this.shutdown();

            return;
        }

        // Calculate timstep.
        const time: number = Date.now();
        const timestep: number = time - this.lastTickTime;
        this.lastTickTime = time;

        // Propagate update to the `LayerStack`.
        try {
            this.layerStack.onUpdate(timestep);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            Log.error(`Application::tick - Unhandled error in LayerStack.onUpdate: ${message}`);
            this.close();
            return;
        }

        // Schedule the next tick.
        setImmediate(this.tick.bind(this));
    }

    /**
     * Emits an `Event` to the `LayerStack`.
     *
     * The `Event` will propagate down the stack (from top-most to bottom-most layer)
     * until it is consumed.
     *
     * This is called internally by the `EventBus`.
     *
     * @param {Event} event The `Event` to emit.
     * @memberof Application
     */
    public emitEvent(event: Event): void {
        // Propagate event to the layer stack.
        try {
            this.layerStack.onEvent(event);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            Log.error(`Application::emitEvent - Unhandled error in LayerStack.onEvent: ${message}`);
        }
    }

    /**
     * Pushes a regular `Layer` to the `LayerStack`.
     *
     * Regular layers are processed in the order they are pushed (FIFO).
     *
     * @param {Layer} layer The `Layer` instance to push.
     * @memberof Application
     */
    public pushLayer(layer: Layer): void {
        this.layerStack.pushLayer(layer);
    }

    /**
     * Pushes an Overlay onto the `LayerStack`.
     *
     * Overlays are always processed *after* regular layers for `onUpdate`,
     * but *before* regular layers for `onEvent`.
     *
     * @param {Layer} overlay The Overlay instance to push.
     * @memberof Application
     */
    public pushOverlay(overlay: Layer): void {
        this.layerStack.pushOverlay(overlay);
    }

    /**
     * Registers a `Service` instance with the `Application`'s container.
     *
     * This must be called *before* `initializeServices()`.
     *
     * @template T
     * @param {ServiceIdentifier<T>} identifier The `Service` class.
     * @param {T} instance The `Service` instance.
     * @memberof Application
     * @example
     * ```typescript
     * app.registerService(DatabaseService, new DatabaseService());
     * ```
     */
    public registerService<T extends Service>(identifier: ServiceIdentifier<T>, instance: T): void {
        Log.info(`Application::registerService - Registering service: ${identifier.name}`);

        this.serviceContainer.register(identifier, instance);
    }

    /**
     * Calls the `initialize()` method on all registered services.
     *
     * This must be called *after* registering all services
     * and *before* pushing layers that depend on them.
     *
     * @returns {Promise<void>}
     * @memberof Application
     */
    public async initializeServices(): Promise<void> {
        await this.serviceContainer.initialize();
    }

    /**
     * Stops the `Application` from running.
     *
     * The loop will stop on the *next* tick and perform a graceful shutdown.
     *
     * @memberof Application
     */
    public close(): void {
        Log.info("Application::close - Closing the Application");

        if (this.closing) {
            Log.warning(
                "Application::close - close() was called more than once. Ignoring duplicate call.",
            );
            return;
        }

        this.closing = true;

        // This will be detected by the `tick()` method,
        // which will then trigger `shutdown()`.
        this.running = false;

        // If we are NOT in a loop, we need to trigger shutdown manually immediately,
        // because the tick() won't be there to detect `running = false`.
        if (!this.specification.runLoop) {
            this.shutdown();
        }
    }

    /**
     * Returns the `ApplicationSpecification`.
     *
     * @returns {ApplicationSpecification}
     * @memberof Application
     */
    public getSpecification(): ApplicationSpecification {
        return this.specification;
    }

    /**
     * Returns the `Application`'s internal `ServiceContainer`.
     *
     * @returns {ServiceContainer}
     * @memberof Application
     */
    public getServiceContainer(): ServiceContainer {
        return this.serviceContainer;
    }

    /**
     * Initializes the `Application`'s core components
     * (`Log`, `EventBus`, `ServiceLocator`...).
     *
     * @private
     * @memberof Application
     */
    private initialize(): void {
        Log.info("Application::initialize - Initializing the Application");

        // Create the `LogSpecification`.
        const logSpecification: LogSpecification = {
            name: this.specification.name,
        };

        // initialize the Log.
        Log.initialize(logSpecification);

        // initialize the `EventBus`.
        EventBus.initialize(this.emitEvent.bind(this));

        // initialize the `ServiceLocator`.
        ServiceLocator.initialize(this.serviceContainer);

        Log.info("Application::initialize - Application has been initialized");
    }

    /**
     * Shuts down the `Application`, services, and layers gracefully.
     *
     * @private
     * @memberof Application
     */
    private async shutdown(): Promise<void> {
        Log.info("Application::shutdown - Shutting down the Application");

        // Shut down all services first.
        try {
            await this.serviceContainer.shutdown();
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            Log.error(`Application::shutdown - ServiceContainer failed to shut down: ${message}`);
        }

        // Then shut down the `LayerStack`.
        try {
            this.layerStack.shutdown();
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            Log.error(`Application::shutdown - LayerStack failed to shutdown: ${message}`);
        }

        Log.info("Application::shutdown - shutdown complete. Exiting process.");

        process.exit(0);
    }
}
