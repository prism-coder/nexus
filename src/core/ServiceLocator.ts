import type { ServiceContainer, ServiceIdentifier } from "./ServiceContainer";
import type { Service } from "./Service";
import { AlreadyInitializedError, InvalidArgumentError, NotInitializedError } from "./Errors";

/**
 * A static `ServiceLocator` pattern implementation.
 *
 * It holds the single `ServiceContainer` instance for
 * the entire application, allowing any part of the app
 * to retrieve services without "prop drilling".
 *
 * It is initialized automatically by the `Application`.
 *
 * @export
 * @class ServiceLocator
 * @example
 * ```typescript
 * // In a Layer's onAttach() method:
 * import { ServiceLocator } from "@prism-dev/nexus";
 * import { ConfigService } from "../Services/ConfigService";
 *
 * class MyLayer extends Layer {
 *     private config: ConfigService;
 *
 *     onAttach(): void {
 *         // get the service from the static locator.
 *         this.config = ServiceLocator.get(ConfigService);
 *         const port = this.config.getPort();
 *         Log.info(`MyLayer attached, port is ${port}`);
 *     }
 *
 *     // ...
 * }
 * ```
 */
export class ServiceLocator {
    /**
     * The single, static container instance.
     *
     * @private
     * @static
     * @type {(ServiceContainer | null)}
     * @memberof ServiceLocator
     */
    private static container: ServiceContainer | null = null;

    /**
     * Initializes the `ServiceLocator` with the app's `ServiceContainer`.
     * This should only be called once by the `Application`.
     *
     * @static
     * @param {ServiceContainer} container The `ServiceContainer` instance.
     * @internal
     * @throws {InvalidArgumentError} If the `container` is null or undefined.
     * @throws {AlreadyInitializedError} If the `ServiceLocator` has already been initialized.
     * @memberof ServiceLocator
     */
    public static initialize(container: ServiceContainer): void {
        if (!container) {
            throw new InvalidArgumentError(
                "ServiceLocator::initialize - 'container' must not be null or undefined.",
            );
        }

        if (this.container) {
            throw new AlreadyInitializedError(
                "ServiceLocator::initialize - ServiceLocator has already been initialized! " +
                    "Did you call 'ServiceLocator.initialize()' more than once?",
            );
        }

        this.container = container;
    }

    /**
     * Retrieves a `Service` instance from the global `ServiceContainer`.
     *
     * @template T
     * @param {ServiceIdentifier<T>} identifier The `Service` class.
     * @returns {T} The requested `Service` instance.
     * @throws {NotInitializedError} If the `ServiceLocator` hasn't been initialized.
     * @throws {ServiceNotFoundError} If the `Service` is not found in the container.
     * @throws {NotInitializedError} If the `Service` hasn't been initialized.
     * @memberof ServiceLocator
     */
    public static get<T extends Service>(identifier: ServiceIdentifier<T>): T {
        if (!this.container) {
            throw new NotInitializedError(
                "ServiceLocator::get - ServiceLocator has not been initialized! " +
                    "Did you forget to call 'ServiceLocator.initialize()'?",
            );
        }

        // The container.get() will throw if the service isn't registered.
        const service = this.container.get(identifier);

        // Ensure the Service is initialized.
        if (!service.isInitialized()) {
            throw new NotInitializedError(
                `ServiceLocator::get - An attempt was made to retrieve the service '${identifier.name}' before it was initialized. ` +
                    `Did you forget to call 'app.initializeServices()' in your main.ts file?`,
            );
        }

        return service;
    }
}
