/**
 * Base abstract class for all Services.
 *
 * Services are typically long-lived objects that handle
 * infrastructure concerns like database connections,
 * API clients, configuration, etc.
 *
 * They are managed by the Application's `ServiceContainer`.
 *
 * @export
 * @abstract
 * @class Service
 * @example
 * ```typescript
 * import { Service, Log } from "@prism-dev/nexus";
 *
 * // Example: A service to manage configuration.
 * export class ConfigService extends Service {
 *     private port: number = 3000;
 *
 *     public async onInitialize(): Promise<void> {
 *         // Load .env file, etc.
 *         this.port = parseInt(process.env.PORT || '3000', 10);
 *         Log.info("ConfigService initialized");
 *     }
 *
 *     public async onShutdown(): Promise<void> {
 *         Log.info("ConfigService Shut Down");
 *     }
 *
 *     public getPort(): number {
 *         return this.port;
 *     }
 * }
 * ```
 */
export abstract class Service {
    /**
     * Variable that says whether the `Service` has been initialized or not.
     *
     * @protected
     * @type {boolean}
     * @memberof Service
     */
    protected initialized: boolean = false;

    /**
     * Method that fires when the `Service` is initialized
     * by the `Application` (via `app.initializeServices()`).
     *
     * @returns {Promise<void>}
     * @memberof Service
     */
    public async initialize(): Promise<void> {
        await this.onInitialize();
        this.initialized = true;
    }

    /**
     * Method that fires when the `Service` is shut down.
     * (via `app.close()`).
     *
     * @returns {Promise<void>}
     * @memberof Service
     */
    public async shutdown(): Promise<void> {
        await this.onShutdown();
        this.initialized = false;
    }

    /**
     * Checks whether the `Service` has been initialized or not.
     *
     * @returns {boolean} `true` if the `Service` has been initialized, `false` otherwise.
     * @memberof Service
     */
    public isInitialized(): boolean {
        return this.initialized;
    }

    /**
     * `Service` initialization logic.
     *
     * Use this for async setup, database connections, etc.
     *
     * @abstract
     * @returns {Promise<void>}
     * @memberof Service
     */
    abstract onInitialize(): Promise<void>;

    /**
     * `Service` shutdown logic.
     *
     * Use this for cleanup and closing connections.
     *
     * @abstract
     * @returns {Promise<void>}
     * @memberof Service
     */
    abstract onShutdown(): Promise<void>;
}
