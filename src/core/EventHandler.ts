import { type Event, EventCategory } from "./Event";
import { Log } from "./Log";
import { InvalidArgumentError } from "./Errors";

/**
 * A helper class to handle events to dedicated handler functions
 * based on the Event's type.
 * This provides a clean, type-safe way to handle events inside a Layer's `onEvent` method.
 *
 * @export
 * @class EventHandler
 * @example
 * ```typescript
 * // Define your Event types
 * export const EventType = {
 *     User: {
 *         Registered: "User:Registered",
 *         LoggedIn: "User:LoggedIn",
 *     },
 *     Data: {
 *         Received: "Data:Received",
 *     }
 * }
 *
 * // In your Layer's onEvent method:
 * onEvent(event: Event): void {
 *     const handler = new EventHandler(event);
 *
 *     // The handler will only call onUserRegistered if the event
 *     // type matches EventType.User.Registered.
 *     handler.handle<UserRegisteredEvent>(
 *         EventType.User.Registered,
 *         this.onUserRegistered.bind(this)
 *     );
 *
 *     // Similarly for other event types:
 *     handler.handle<DataReceivedEvent>(
 *         EventType.Data.Received,
 *         this.onDataReceived.bind(this)
 *     );
 * }
 *
 * // The handler functions:
 * private onUserRegistered(event: UserRegisteredEvent): boolean {
 *     Log.info(`User registered: ${event.Payload.username}`);
 *     // Return true to consume the event
 *     return true;
 * }
 *
 * private onDataReceived(event: DataReceivedEvent): boolean {
 *     // Return false to let the event propagate to other layers
 *     return false;
 * }
 * ```
 */
export class EventHandler {
    private static readonly validCategoryMask = Object.values(EventCategory).reduce<number>(
        (mask, value) => (typeof value === "number" ? mask | value : mask),
        0,
    );

    /**
     * The `Event` object to be handled.
     *
     * @private
     * @type {Event}
     * @memberof EventHandler
     */
    private event: Event;

    /**
     * Creates an instance of `EventHandler`.
     *
     * @param {Event} event The `Event` to be handled.
     * @throws {InvalidArgumentError} If `event` is null or undefined.
     * @throws {InvalidArgumentError} If `event.Category` is null, undefined, or an invalid EventCategory.
     * @throws {InvalidArgumentError} If `event.Type` is null, undefined, or an empty string.
     * @memberof EventHandler
     */
    constructor(event: Event) {
        if (!event) {
            throw new InvalidArgumentError(
                "EventHandler::constructor - 'event' must not be null or undefined.",
            );
        }

        if (
            typeof event.Category !== "number" ||
            !Number.isInteger(event.Category) ||
            event.Category < 0 ||
            event.Category !== (event.Category & EventHandler.validCategoryMask)
        ) {
            throw new InvalidArgumentError(
                "EventHandler::constructor - 'event.Category' must be a valid EventCategory.",
            );
        }

        if (!event.Type?.trim()) {
            throw new InvalidArgumentError(
                "EventHandler::constructor - 'event.Type' must be a non-empty string.",
            );
        }

        this.event = event;
    }

    /**
     * Dispatches the `Event` to a specific handler function if the Event's type matches.
     * If the handler function returns `true`, the event will be marked as consumed.
     *
     * @template T A class that extends `Event`.
     * @param {string} type The `Event` type to match against.
     * @param {(event: T) => Promise<boolean> | boolean} handler The function to call if the type matches.
     * Should return `true` to consume the event.
     * @returns {Promise<void>}
     * @throws {InvalidArgumentError} If `type` is null, undefined, or an empty string.
     * @throws {InvalidArgumentError} If `handler` is null or undefined.
     * @memberof EventHandler
     */
    public async handle<T extends Event>(
        type: string,
        handler: (event: T) => Promise<boolean> | boolean,
    ): Promise<void> {
        if (!type?.trim()) {
            throw new InvalidArgumentError(
                "EventHandler::handle - 'type' must be a non-empty string.",
            );
        }

        if (!handler) {
            throw new InvalidArgumentError(
                "EventHandler::handle - 'handler' must not be null or undefined.",
            );
        }

        // If the Event is already consumed or types don't match, do nothing.
        if (this.event.isConsumed() || this.event.Type !== type) {
            return;
        }

        // Call the handler and pass the type-casted event.
        // If the handler returns true, consume the event.
        try {
            if (await handler(this.event as T)) {
                this.event.consume();
            }
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            Log.error(
                `EventHandler::handle - Unhandled error in handler for event type '${type}': ${message}`,
            );
            throw error;
        }
    }
}
