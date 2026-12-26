import { vi, type MockInstance } from "vitest";

import {
    ServiceContainer,
    Service,
    Log,
    InvalidArgumentError,
    ServiceAlreadyRegisteredError,
    ServiceNotFoundError,
    ServiceShutdownError,
} from "../../src";

class MockService extends Service {
    onInitialize = vi.fn(() => Promise.resolve());
    onShutdown = vi.fn(() => Promise.resolve());
    DoWork = () => "work_done";
}

vi.spyOn(Log, "info").mockImplementation(() => {});
let errorSpy: MockInstance;

describe("ServiceContainer", () => {
    let container: ServiceContainer;
    let service: MockService;

    beforeEach(() => {
        errorSpy = vi.spyOn(Log, "error").mockImplementation(() => {});
        container = new ServiceContainer();
        service = new MockService();
        container.register(MockService, service);
    });

    afterEach(() => {
        errorSpy.mockRestore();
    });

    it("should register and retrieve a service", () => {
        const retrieved = container.get(MockService);
        expect(retrieved).toBe(service);
        expect(retrieved.DoWork()).toBe("work_done");
    });

    it("should call onInitialize on all services", async () => {
        await container.initialize();
        expect(service.onInitialize).toHaveBeenCalledTimes(1);
    });

    it("should call onShutdown on all services", async () => {
        await container.shutdown();
        expect(service.onShutdown).toHaveBeenCalledTimes(1);
    });

    it("should throw InvalidArgumentError when registering a null instance", () => {
        expect(() => {
            container.register(MockService, null as unknown as MockService);
        }).toThrow(InvalidArgumentError);
    });

    it("should throw ServiceAlreadyRegisteredError when registering a duplicate service", () => {
        const service2 = new MockService();

        expect(() => {
            container.register(MockService, service2);
        }).toThrow(ServiceAlreadyRegisteredError);

        expect(container.get(MockService)).toBe(service);
    });

    it("should throw InvalidArgumentError when get is called with null identifier", () => {
        expect(() => {
            container.get(null as unknown as typeof MockService);
        }).toThrow(InvalidArgumentError);
    });

    it("should throw ServiceNotFoundError when get is called for an unregistered service", () => {
        class UnregisteredService extends Service {
            onInitialize = vi.fn();
            onShutdown = vi.fn();
        }

        expect(() => {
            container.get(UnregisteredService);
        }).toThrow(ServiceNotFoundError);
    });

    it("should catch and re-throw error if a service fails to initialize", async () => {
        class FailingService extends Service {
            onInitialize = vi.fn(async () => {
                throw new Error("DB connection failed");
            });
            onShutdown = vi.fn();
        }

        container.register(FailingService, new FailingService());

        await expect(container.initialize()).rejects.toThrow("DB connection failed");

        expect(service.onInitialize).toHaveBeenCalledTimes(1);
        expect(errorSpy).toHaveBeenCalledWith(
            `ServiceContainer::initialize - Failed to initialize service 'FailingService': DB connection failed`,
        );
    });

    it("should attempt to shut down all services even if one fails, then throw a ServiceShutdownError", async () => {
        class FailingShutdownService extends Service {
            onInitialize = vi.fn(() => Promise.resolve());
            onShutdown = vi.fn(async () => {
                throw new Error("shutdown failed");
            });
        }

        const failingService = new FailingShutdownService();
        container.register(FailingShutdownService, failingService);

        await expect(container.shutdown()).rejects.toThrow(ServiceShutdownError);

        // Both services must have been attempted
        expect(service.onShutdown).toHaveBeenCalledTimes(1);
        expect(failingService.onShutdown).toHaveBeenCalledTimes(1);
        expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("shutdown failed"));
    });
});
