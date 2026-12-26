import { vi } from "vitest";

import {
    LayerStack,
    Layer,
    Event,
    Log,
    EventCategory,
    InvalidArgumentError,
    DuplicateLayerError,
    LayerNotFoundError,
} from "../../src";

class MockLayer extends Layer {
    constructor(public name: string) {
        super();
    }

    onAttach = vi.fn();
    onDetach = vi.fn();
    onUpdate = vi.fn();
    onEvent = vi.fn();
}

const EventType = {
    None: "None",
};

class MockEvent extends Event {
    Name = "MockEvent";
    Category = EventCategory.None;
    Type = EventType.None;
}

vi.spyOn(Log, "info").mockImplementation(() => {});

describe("LayerStack", () => {
    let layerStack: LayerStack;
    let layer1: MockLayer;
    let layer2: MockLayer;
    let overlay: MockLayer;

    beforeEach(() => {
        layerStack = new LayerStack();
        layer1 = new MockLayer("Layer1");
        layer2 = new MockLayer("Layer2");
        overlay = new MockLayer("Overlay");

        layerStack.pushLayer(layer1);
        layerStack.pushLayer(layer2);
        layerStack.pushOverlay(overlay);

        layer1.onAttach.mockClear();
        layer2.onAttach.mockClear();
        overlay.onAttach.mockClear();
    });

    it("should propagate onUpdate from bottom-to-top (Layer -> Overlay)", () => {
        const updateOrder: string[] = [];
        layer1.onUpdate.mockImplementation(() => updateOrder.push("layer1"));
        layer2.onUpdate.mockImplementation(() => updateOrder.push("layer2"));
        overlay.onUpdate.mockImplementation(() => updateOrder.push("overlay"));

        layerStack.onUpdate(16);

        expect(updateOrder).toEqual(["layer1", "layer2", "overlay"]);
    });

    it("should propagate onEvent from top-to-bottom (Overlay -> Layer)", () => {
        const eventOrder: string[] = [];
        const event = new MockEvent();
        layer1.onEvent.mockImplementation(() => eventOrder.push("layer1"));
        layer2.onEvent.mockImplementation(() => eventOrder.push("layer2"));
        overlay.onEvent.mockImplementation(() => eventOrder.push("overlay"));

        layerStack.onEvent(event);

        expect(eventOrder).toEqual(["overlay", "layer2", "layer1"]);
    });

    it("should stop onEvent propagation when an event is consumed", () => {
        const event = new MockEvent();
        layer2.onEvent.mockImplementation(() => {
            event.consume();
        });

        layerStack.onEvent(event);

        expect(overlay.onEvent).toHaveBeenCalledTimes(1);
        expect(layer2.onEvent).toHaveBeenCalledTimes(1);
        expect(layer1.onEvent).not.toHaveBeenCalled();
    });

    it("should pop a layer and call onDetach", () => {
        expect(layerStack.getLayers()).toHaveLength(3);

        layerStack.popLayer(layer2);

        expect(layerStack.getLayers()).toHaveLength(2);
        expect(layerStack.getLayers()).toEqual([layer1, overlay]);
        expect(layer2.onDetach).toHaveBeenCalledTimes(1);
        expect(layer1.onDetach).not.toHaveBeenCalled();
    });

    it("should throw LayerNotFoundError when trying to pop an overlay using popLayer", () => {
        expect(() => layerStack.popLayer(overlay)).toThrow(LayerNotFoundError);
        expect(layerStack.getLayers()).toHaveLength(3);
        expect(overlay.onDetach).not.toHaveBeenCalled();
    });

    it("should pop an overlay and call onDetach", () => {
        expect(layerStack.getLayers()).toHaveLength(3);

        layerStack.popOverlay(overlay);

        expect(layerStack.getLayers()).toHaveLength(2);
        expect(layerStack.getLayers()).toEqual([layer1, layer2]);
        expect(overlay.onDetach).toHaveBeenCalledTimes(1);
    });

    it("should throw LayerNotFoundError when trying to pop a layer using popOverlay", () => {
        expect(() => layerStack.popOverlay(layer1)).toThrow(LayerNotFoundError);
        expect(layerStack.getLayers()).toHaveLength(3);
        expect(layer1.onDetach).not.toHaveBeenCalled();
    });

    it("should call onDetach on all layers during shutdown", () => {
        layerStack.shutdown();

        expect(layer1.onDetach).toHaveBeenCalledTimes(1);
        expect(layer2.onDetach).toHaveBeenCalledTimes(1);
        expect(overlay.onDetach).toHaveBeenCalledTimes(1);
        expect(layerStack.getLayers()).toHaveLength(0);
    });

    it("should throw InvalidArgumentError when pushLayer receives null", () => {
        expect(() => {
            layerStack.pushLayer(null as unknown as Layer);
        }).toThrow(InvalidArgumentError);
    });

    it("should throw InvalidArgumentError when pushOverlay receives null", () => {
        expect(() => {
            layerStack.pushOverlay(null as unknown as Layer);
        }).toThrow(InvalidArgumentError);
    });

    it("should throw InvalidArgumentError when popLayer receives null", () => {
        expect(() => {
            layerStack.popLayer(null as unknown as Layer);
        }).toThrow(InvalidArgumentError);
    });

    it("should throw InvalidArgumentError when popOverlay receives null", () => {
        expect(() => {
            layerStack.popOverlay(null as unknown as Layer);
        }).toThrow(InvalidArgumentError);
    });

    it("should throw DuplicateLayerError when pushing a layer already in the stack", () => {
        expect(() => {
            layerStack.pushLayer(layer1);
        }).toThrow(DuplicateLayerError);
    });

    it("should throw DuplicateLayerError when pushing an overlay already in the stack", () => {
        expect(() => {
            layerStack.pushOverlay(overlay);
        }).toThrow(DuplicateLayerError);
    });

    it("should throw LayerNotFoundError when popLayer is called with a layer not in the stack", () => {
        const unknownLayer = new MockLayer("unknown");
        expect(() => layerStack.popLayer(unknownLayer)).toThrow(LayerNotFoundError);
        expect(layerStack.getLayers()).toHaveLength(3);
    });

    it("should throw LayerNotFoundError when popOverlay is called with an overlay not in the stack", () => {
        const unknownOverlay = new MockLayer("unknown");
        expect(() => layerStack.popOverlay(unknownOverlay)).toThrow(LayerNotFoundError);
        expect(layerStack.getLayers()).toHaveLength(3);
    });

    it("should continue onUpdate for all layers even if one throws", () => {
        const errorSpy = vi.spyOn(Log, "error").mockImplementation(() => {});
        layer1.onUpdate.mockImplementation(() => {
            throw new Error("layer1 update error");
        });

        layerStack.onUpdate(16);

        expect(layer1.onUpdate).toHaveBeenCalledTimes(1);
        expect(layer2.onUpdate).toHaveBeenCalledTimes(1);
        expect(overlay.onUpdate).toHaveBeenCalledTimes(1);
        expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("layer1 update error"));

        errorSpy.mockRestore();
    });

    it("should continue onEvent propagation for remaining layers even if one throws", () => {
        const errorSpy = vi.spyOn(Log, "error").mockImplementation(() => {});
        const event = new MockEvent();
        overlay.onEvent.mockImplementation(() => {
            throw new Error("overlay event error");
        });

        layerStack.onEvent(event);

        expect(overlay.onEvent).toHaveBeenCalledTimes(1);
        expect(layer2.onEvent).toHaveBeenCalledTimes(1);
        expect(layer1.onEvent).toHaveBeenCalledTimes(1);
        expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("overlay event error"));

        errorSpy.mockRestore();
    });
});
