import type { Service } from "./Service";
import { Log } from "./Log";
import {
    InvalidArgumentError,
    ServiceAlreadyRegisteredError,
    ServiceNotFoundError,
    ServiceShutdownError,
} from "./Errors";

/**
 * A type alias for a `Service`'s constructor.
 *
 * This is used as the key for registering and retrieving services.
 *
 * @export
 * @template T The `Service` type.
 * @example
 * ```typescript
 * ServiceContainer.get(DatabaseService)
 * ```
 */
// biome-ignore lint/suspicious/noExplicitAny: Constructor parameters are not used by the container.
export type ServiceIdentifier<T extends Service> = new (...args: any[]) => T;

/**
 * The `ServiceContainer` is responsible for managing
 * the lifecycle of Services within the Application.
 *
 * This class is managed internally by the `Application`.
 *
 * @export
 * @class ServiceContainer
 * @internal
 */
export class ServiceContainer {
    /**
     * The Map holding all registered `Service` instances.
     * The key is the class and the value is the instance.
     *
     * @private
     * @type {Map<ServiceIdentifier<Service>, Service>}
     * @memberof ServiceContainer
     */
    private services: Map<ServiceIdentifier<Service>, Service> = new Map();

    /**
     * Registers a `Service` instance against its class identifier.
     *
     * @template T
     * @param {ServiceIdentifier<T>} identifier The `Service` class.
     * @param {T} instance The `Service` instance.
     * @returns {void}
     * @throws {InvalidArgumentError} If `instance` is null or undefined.
     * @throws {ServiceAlreadyRegisteredError} If the `Service` is already registered.
     * @memberof ServiceContainer
     */
    public register<T extends Service>(identifier: ServiceIdentifier<T>, instance: T): void {
        if (!instance) {
            throw new InvalidArgumentError(
                `ServiceContainer::register - 'instance' must not be null or undefined.`,
            );
        }

        if (this.services.has(identifier)) {
            // This is a developer error, so we throw.
            throw new ServiceAlreadyRegisteredError(
                `ServiceContainer::register - Service already registered: '${identifier.name}'`,
            );
        }

        this.services.set(identifier, instance);
    }

    /**
     * Retrieves a `Service` instance using its class identifier.
     *
     * @template T
     * @param {ServiceIdentifier<T>} identifier The class to retrieve.
     * @returns {T} The `Service` instance.
     * @throws {InvalidArgumentError} If `identifier` is null or undefined.
     * @throws {ServiceNotFoundError} If the `Service` is not registered.
     * @memberof ServiceContainer
     */
    public get<T extends Service>(identifier: ServiceIdentifier<T>): T {
        if (!identifier) {
            throw new InvalidArgumentError(
                "ServiceContainer::get - 'identifier' must not be null or undefined.",
            );
        }

        const service = this.services.get(identifier) as T;

        if (!service) {
            throw new ServiceNotFoundError(
                `ServiceContainer::get - Service not found: '${identifier.name}'. ` +
                    `Did you forget to call 'app.registerService()'?`,
            );
        }

        return service;
    }

    /**
     * Calls the `initialize()` method on all registered services.
     *
     * @returns {Promise<void>}
     * @memberof ServiceContainer
     */
    public async initialize(): Promise<void> {
        Log.info("ServiceContainer::initialize - Initializing all services...");

        for (const [identifier, service] of this.services) {
            try {
                Log.info(`ServiceContainer::initialize - Initializing service: ${identifier.name}`);
                await service.initialize();
            } catch (error: unknown) {
                const message = error instanceof Error ? error.message : String(error);
                Log.error(
                    `ServiceContainer::initialize - Failed to initialize service '${identifier.name}': ${message}`,
                );
                throw error;
            }
        }

        Log.info("ServiceContainer::initialize - All services have been initialized");
    }

    /**
     * Calls the `shutdown()` method on all registered services.
     *
     * @returns {Promise<void>}
     * @throws {ServiceShutdownError} If one or more services fail to shut down. The error message will contain details on which services failed.
     * @remarks Even if one service fails to shut down, this method will attempt to shut down all services before throwing the error.
     * This is to ensure that all services have a chance to clean up resources, even if one service encounters an issue during shutdown.
     * The error message in the thrown `ServiceShutdownError` will contain details on which services failed to shut down and their respective error messages.
     * @memberof ServiceContainer
     */
    public async shutdown(): Promise<void> {
        Log.info("ServiceContainer::shutdown - Shutting down all services...");

        const errors: string[] = [];

        for (const [identifier, service] of this.services) {
            Log.info(`ServiceContainer::shutdown - Shutting down service: ${identifier.name}`);

            try {
                await service.shutdown();
            } catch (error: unknown) {
                const message = error instanceof Error ? error.message : String(error);
                Log.error(
                    `ServiceContainer::shutdown - Failed to shut down service '${identifier.name}': ${message}`,
                );
                errors.push(`'${identifier.name}': ${message}`);
            }
        }

        if (errors.length > 0) {
            throw new ServiceShutdownError(
                `ServiceContainer::shutdown - One or more services failed to shut down:\n${errors.join("\n")}`,
            );
        }

        Log.info("ServiceContainer::shutdown - All services have been shut down");
    }
}
