import { Event, EventCategory } from "../../src";

class MockEvent extends Event {
    name = "Mock";
    category = EventCategory.Database | EventCategory.Network;
    type = "Mock:Test";
}

describe("Event", () => {
    let event: MockEvent;

    beforeEach(() => {
        event = new MockEvent();
    });

    it("should correctly check category with bitwise logic", () => {
        expect(event.isInCategory(EventCategory.Database)).toBe(true);
        expect(event.isInCategory(EventCategory.Network)).toBe(true);
        expect(event.isInCategory(EventCategory.Database | EventCategory.Network)).toBe(true);
        expect(event.isInCategory(EventCategory.Application)).toBe(false);
        expect(event.isInCategory(EventCategory.User)).toBe(false);
    });
});
