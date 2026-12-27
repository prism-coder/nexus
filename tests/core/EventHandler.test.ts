import { vi } from "vitest";

import { Event, EventCategory, EventHandler, InvalidArgumentError, Log } from "../../src";

const EventType = {
    Test: {
        A: "Test:A",
        B: "Test:B",
    },
};

class TestEventA extends Event {
    name = "TestA";
    category = EventCategory.Custom;
    type = EventType.Test.A;
}

class TestEventB extends Event {
    name = "TestB";
    category = EventCategory.Application;
    type = EventType.Test.B;
}

describe("EventHandler", () => {
    let eventA: TestEventA;
    let eventB: TestEventB;

    beforeEach(() => {
        eventA = new TestEventA();
        eventB = new TestEventB();
    });

    it("should throw InvalidArgumentError if constructed with a null event", () => {
        expect(() => {
            new EventHandler(null as unknown as Event);
        }).toThrow(InvalidArgumentError);
    });

    it("should throw InvalidArgumentError if constructed with an event that has a null category", () => {
        const badEvent = { category: null, type: "Test:A" } as unknown as Event;
        expect(() => new EventHandler(badEvent)).toThrow(InvalidArgumentError);
    });

    it("should throw InvalidArgumentError if constructed with an event that has an invalid category value", () => {
        const badEvent = { category: 999, type: "Test:A" } as unknown as Event;
        expect(() => new EventHandler(badEvent)).toThrow(InvalidArgumentError);
    });

    it("should accept the zero-valued None category", () => {
        const noneEvent = {
            category: EventCategory.None,
            type: "Test:None",
        } as unknown as Event;

        expect(() => new EventHandler(noneEvent)).not.toThrow();
    });

    it("should accept combined category flags", () => {
        const combinedEvent = {
            category: EventCategory.Database | EventCategory.Network,
            type: "Test:Combined",
        } as unknown as Event;

        expect(() => new EventHandler(combinedEvent)).not.toThrow();
    });

    it("should throw InvalidArgumentError if constructed with an event that has a null type", () => {
        const badEvent = { category: EventCategory.Custom, type: null } as unknown as Event;
        expect(() => new EventHandler(badEvent)).toThrow(InvalidArgumentError);
    });

    it("should throw InvalidArgumentError if constructed with an event that has a whitespace-only type", () => {
        const badEvent = { category: EventCategory.Custom, type: "   " } as unknown as Event;
        expect(() => new EventHandler(badEvent)).toThrow(InvalidArgumentError);
    });

    it("should throw InvalidArgumentError if handle receives a null/undefined type", async () => {
        const handler = new EventHandler(eventA);
        await expect(handler.handle(null as unknown as string, vi.fn())).rejects.toThrow(
            InvalidArgumentError,
        );
    });

    it("should throw InvalidArgumentError if handle receives an empty type string", async () => {
        const handler = new EventHandler(eventA);
        await expect(handler.handle("   ", vi.fn())).rejects.toThrow(InvalidArgumentError);
    });

    it("should throw InvalidArgumentError if handle receives a null handler", async () => {
        const handler = new EventHandler(eventA);
        await expect(
            handler.handle(EventType.Test.A, null as unknown as () => boolean),
        ).rejects.toThrow(InvalidArgumentError);
    });

    it("should call the handler for the correct event type", async () => {
        const handler = new EventHandler(eventA);
        const mockCallback = vi.fn(() => false);

        await handler.handle(EventType.Test.A, mockCallback);

        expect(mockCallback).toHaveBeenCalledTimes(1);
        expect(mockCallback).toHaveBeenCalledWith(eventA);
    });

    it("should NOT call the handler for the wrong event type", async () => {
        const handler = new EventHandler(eventB);
        const mockCallback = vi.fn(() => false);

        await handler.handle(EventType.Test.A, mockCallback);

        expect(mockCallback).not.toHaveBeenCalled();
    });

    it("should consume the event if the handler returns true", async () => {
        const handler = new EventHandler(eventA);

        const mockCallback = vi.fn(() => true);

        await handler.handle(EventType.Test.A, mockCallback);

        expect(await mockCallback).toHaveBeenCalledTimes(1);
        expect(eventA.isConsumed()).toBe(true);
    });

    it("should NOT consume the event if the handler returns false", async () => {
        const handler = new EventHandler(eventA);
        const mockCallback = vi.fn(() => false);

        await handler.handle(EventType.Test.A, mockCallback);

        expect(await mockCallback).toHaveBeenCalledTimes(1);
        expect(eventA.isConsumed()).toBe(false);
    });

    it("should NOT call the handler if the event is already consumed", async () => {
        eventA.consume();

        const handler = new EventHandler(eventA);
        const mockCallback = vi.fn(() => false);

        await handler.handle(EventType.Test.A, mockCallback);

        expect(mockCallback).not.toHaveBeenCalled();
    });

    it("should log the error and re-throw if the handler callback throws", async () => {
        const errorSpy = vi.spyOn(Log, "error").mockImplementation(() => {});
        const handler = new EventHandler(eventA);
        const handlerError = new Error("handler failure");
        const mockCallback = vi.fn(() => {
            throw handlerError;
        });

        await expect(handler.handle(EventType.Test.A, mockCallback)).rejects.toThrow(
            "handler failure",
        );
        expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("handler failure"));

        errorSpy.mockRestore();
    });
});
