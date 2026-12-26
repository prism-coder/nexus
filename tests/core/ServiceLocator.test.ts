import { vi } from "vitest";

import {
    ServiceLocator,
    ServiceContainer,
    Service,
    Log,
    InvalidArgumentError,
    NotInitializedError,
    AlreadyInitializedError,
    ServiceNotFoundError,
} from "../../src";

class MockService extends Service {
    onInitialize = vi.fn(async () => {});
    onShutdown = vi.fn(async () => {});
    DoWork = () => "work_done";
}

class UnregisteredService extends Service {
    onInitialize = vi.fn(async () => {});
    onShutdown = vi.fn(async () => {});
}

vi.spyOn(Log, "info").mockImplementation(() => {});
vi.spyOn(Log, "warning").mockImplementation(() => {});

describe("ServiceLocator", () => {
    let container: ServiceContainer;
    let service: MockService;

    beforeEach(() => {
        Object.defineProperty(ServiceLocator, "container", { value: null });

        container = new ServiceContainer();
        service = new MockService();

        container.register(MockService, service);
    });

    it("should throw InvalidArgumentError if initialize is called with null", () => {
        expect(() => {
            ServiceLocator.initialize(null as unknown as ServiceContainer);
        }).toThrow(InvalidArgumentError);
    });

    it("should throw AlreadyInitializedError if initialize is called more than once", () => {
        ServiceLocator.initialize(container);

        expect(() => {
            ServiceLocator.initialize(container);
        }).toThrow(AlreadyInitializedError);
    });

    it("should throw NotInitializedError if get is called before ServiceLocator is initialized", () => {
        expect(() => {
            ServiceLocator.get(MockService);
        }).toThrow(NotInitializedError);
    });

    it("should throw ServiceNotFoundError if get is called for an unregistered service", () => {
        ServiceLocator.initialize(container);

        expect(() => {
            ServiceLocator.get(UnregisteredService);
        }).toThrow(ServiceNotFoundError);
    });

    it("should throw NotInitializedError if get is called before Service is initialized", async () => {
        ServiceLocator.initialize(container);

        expect(() => {
            ServiceLocator.get(MockService);
        }).toThrow(NotInitializedError);
    });

    it("should get a service after *both* Locator and Service are initialized", async () => {
        await container.initialize();

        ServiceLocator.initialize(container);

        const retrieved = ServiceLocator.get(MockService);
        expect(retrieved).toBe(service);
        expect(retrieved.DoWork()).toBe("work_done");
    });
});
