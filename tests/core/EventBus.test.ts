import { vi, type MockInstance } from "vitest";

import {
    EventBus,
    type Event,
    Log,
    NotInitializedError,
    InvalidArgumentError,
    AlreadyInitializedError,
} from "../../src";

describe("EventBus", () => {
    const mockEmitFn = vi.fn();
    const mockEvent = {} as Event;

    let infoSpy: MockInstance;

    beforeEach(() => {
        Object.defineProperty(EventBus, "emitFunction", { value: null });
        mockEmitFn.mockClear();

        infoSpy = vi.spyOn(Log, "info").mockImplementation(() => {});
    });

    afterEach(() => {
        infoSpy.mockRestore();
    });

    it("should throw NotInitializedError if emit is called before initialize", () => {
        expect(() => {
            EventBus.emit(mockEvent);
        }).toThrow(NotInitializedError);
    });

    it("should throw InvalidArgumentError if initialize is called with null", () => {
        expect(() => {
            EventBus.initialize(null as unknown as typeof mockEmitFn);
        }).toThrow(InvalidArgumentError);
    });

    it("should throw AlreadyInitializedError if initialize is called more than once", () => {
        EventBus.initialize(mockEmitFn);

        expect(() => {
            EventBus.initialize(mockEmitFn);
        }).toThrow(AlreadyInitializedError);
    });

    it("should call the emitFunction after being initialized", () => {
        EventBus.initialize(mockEmitFn);
        EventBus.emit(mockEvent);

        expect(mockEmitFn).toHaveBeenCalledTimes(1);
        expect(mockEmitFn).toHaveBeenCalledWith(mockEvent);
    });
});
