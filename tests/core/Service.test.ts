import { vi } from "vitest";

import { Service } from "../../src/core/Service";

class TestService extends Service {
    onInitialize = vi.fn(async () => {});
    onShutdown = vi.fn(async () => {});
}

describe("Service", () => {
    let service: TestService;

    beforeEach(() => {
        service = new TestService();
    });

    it("should be uninitialized by default", () => {
        expect(service.isInitialized()).toBe(false);
    });

    it("should set initialized flag to true after initialize", async () => {
        await service.initialize();

        expect(service.onInitialize).toHaveBeenCalledTimes(1);
        expect(service.isInitialized()).toBe(true);
    });

    it("should set initialized flag to false after shutdown", async () => {
        await service.initialize();
        expect(service.isInitialized()).toBe(true);

        await service.shutdown();

        expect(service.onShutdown).toHaveBeenCalledTimes(1);
        expect(service.isInitialized()).toBe(false);
    });
});
