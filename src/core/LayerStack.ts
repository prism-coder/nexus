import type { Event } from "./Event";
import type { Layer } from "./Layer";
import { Log } from "./Log";
import { DuplicateLayerError, InvalidArgumentError, LayerNotFoundError } from "./Errors";

/**
 * Manages the stack of layers for the `Application`.
 * This class handles the attachment, detachment and propagation
 * of updates and events through the layers.
 *
 * This class is managed internally by the `Application`.
 *
 * @export
 * @class LayerStack
 * @internal
 */
export class LayerStack {
    /**
     * The array holding all active layers.
     *
     * @private
     * @type {Layer[]}
     * @memberof LayerStack
     */
    private layers: Layer[] = [];

    /**
     * The index where overlays start.
     * Layers are pushed normally up to this index.
     * Overlays are pushed after this index.
     *
     * @private
     * @type {number}
     * @memberof LayerStack
     */
    private layerInsertIndex: number = 0;

    /**
     * Destroys the `LayerStack` and detaches all layers.
     *
     * @returns {void}
     * @memberof LayerStack
     */
    public shutdown(): void {
        Log.info("LayerStack::shutdown - Detaching all layers");

        for (const layer of this.layers) {
            layer.onDetach();
        }

        this.layers = [];
        this.layerInsertIndex = 0;
    }

    /**
     * Pushes a regular `Layer` onto the stack.
     * Regular layers are inserted before overlays.
     *
     * @param {Layer} layer The `Layer` to push.
     * @throws {InvalidArgumentError} If `layer` is null or undefined.
     * @throws {DuplicateLayerError} If the `Layer` is already in the stack.
     * @memberof LayerStack
     */
    public pushLayer(layer: Layer): void {
        if (!layer) {
            throw new InvalidArgumentError(
                "LayerStack::pushLayer - 'layer' must not be null or undefined.",
            );
        }

        if (this.layers.indexOf(layer) !== -1) {
            throw new DuplicateLayerError(
                `LayerStack::pushLayer - Layer '${layer.constructor.name}' is already in the stack.`,
            );
        }

        Log.info(`LayerStack::pushLayer - Pushing layer: ${layer.constructor.name}`);

        // Insert layer at the dedicated insert index.
        this.layers.splice(this.layerInsertIndex, 0, layer);
        this.layerInsertIndex++; // Increment index to keep overlays at the end.

        layer.onAttach();
    }

    /**
     * Pushes an Overlay onto the stack.
     * Overlays are always "on top" of regular layers.
     *
     * @param {Layer} overlay The overlay to push.
     * @throws {InvalidArgumentError} If `overlay` is null or undefined.
     * @throws {DuplicateLayerError} If the `Overlay` is already in the stack.
     * @memberof LayerStack
     */
    public pushOverlay(overlay: Layer): void {
        if (!overlay) {
            throw new InvalidArgumentError(
                "LayerStack::pushOverlay - 'overlay' must not be null or undefined.",
            );
        }

        if (this.layers.indexOf(overlay) !== -1) {
            throw new DuplicateLayerError(
                `LayerStack::pushOverlay - Overlay '${overlay.constructor.name}' is already in the stack.`,
            );
        }

        Log.info(`LayerStack::pushOverlay - Pushing overlay: ${overlay.constructor.name}`);

        // Overlays are just pushed to the end.
        this.layers.push(overlay);

        overlay.onAttach();
    }

    /**
     * Pops a regular `Layer` from the stack.
     *
     * @param {Layer} layer The `Layer` to pop.
     * @throws {InvalidArgumentError} If `layer` is null or undefined.
     * @throws {LayerNotFoundError} If the `Layer` is not found in the stack or is an overlay.
     * @memberof LayerStack
     */
    public popLayer(layer: Layer): void {
        if (!layer) {
            throw new InvalidArgumentError(
                "LayerStack::popLayer - 'layer' must not be null or undefined.",
            );
        }

        const index = this.layers.indexOf(layer);

        // Ensure layer exists and is a regular layer (before the overlay index).
        if (index > -1 && index < this.layerInsertIndex) {
            Log.info(`LayerStack::popLayer - Popping layer: ${layer.constructor.name}`);

            layer.onDetach();

            this.layers.splice(index, 1);
            this.layerInsertIndex--; // Decrement the insert index.
        } else {
            throw new LayerNotFoundError(
                `LayerStack::popLayer - Layer '${layer.constructor.name}' was not found in the stack.`,
            );
        }
    }

    /**
     * Pops an Overlay from the stack.
     *
     * @param {Layer} overlay The overlay to pop.
     * @throws {InvalidArgumentError} If `overlay` is null or undefined.
     * @throws {LayerNotFoundError} If the `Overlay` is not found in the stack.
     * @memberof LayerStack
     */
    public popOverlay(overlay: Layer): void {
        if (!overlay) {
            throw new InvalidArgumentError(
                "LayerStack::popOverlay - 'overlay' must not be null or undefined.",
            );
        }

        const index = this.layers.indexOf(overlay);

        // Ensure layer exists and is an overlay (at or after the overlay index).
        if (index > -1 && index >= this.layerInsertIndex) {
            Log.info(`LayerStack::popOverlay - Popping overlay: ${overlay.constructor.name}`);

            overlay.onDetach();

            this.layers.splice(index, 1);
        } else {
            throw new LayerNotFoundError(
                `LayerStack::popOverlay - Overlay '${overlay.constructor.name}' was not found in the stack.`,
            );
        }
    }

    /**
     * Returns the array of layers.
     *
     * @returns {Layer[]} The array of layers.
     * @memberof LayerStack
     */
    public getLayers(): Layer[] {
        return this.layers;
    }

    /**
     * Propagates an update tick to all layers (bottom-to-top).
     *
     * @param {number} ts The `Application`'s timestep.
     * @memberof LayerStack
     */
    public onUpdate(ts: number): void {
        for (const layer of this.layers) {
            try {
                layer.onUpdate(ts);
            } catch (error: unknown) {
                const message = error instanceof Error ? error.message : String(error);
                Log.error(
                    `LayerStack::onUpdate - Unhandled error in layer '${layer.constructor.name}': ${message}`,
                );
            }
        }
    }

    /**
     * Propagates an `Event` to all layers (top-to-bottom).
     * Propagation stops if the `Event` is consumed.
     *
     * @param {Event} event The `Event` to propagate.
     * @memberof LayerStack
     */
    public onEvent(event: Event): void {
        for (let i = this.layers.length - 1; i >= 0; i--) {
            if (event.isConsumed()) {
                break;
            }

            try {
                this.layers[i].onEvent(event);
            } catch (error: unknown) {
                const message = error instanceof Error ? error.message : String(error);
                Log.error(
                    `LayerStack::onEvent - Unhandled error in layer '${this.layers[i].constructor.name}': ${message}`,
                );
            }
        }
    }
}
