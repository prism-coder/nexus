import { vi } from "vitest";

import {
    Application,
    type ApplicationSpecification,
    Log,
    ServiceLocator,
    EventBus,
    Service,
    Layer,
    type Event,
    InvalidArgumentError,
} from "../../src";

const mockContainerInstance = {
    register: vi.fn(),
    initialize: vi.fn(),
    shutdown: vi.fn(() => Promise.resolve()),
    get: vi.fn(),
};

const mockLayerStackInstance = {
    pushLayer: vi.fn(),
    pushOverlay: vi.fn(),
    onEvent: vi.fn(),
    onUpdate: vi.fn(),
    shutdown: vi.fn(),
};

vi.mock("../../src/core/Log", () => ({
    Log: {
        initialize: vi.fn(),
        info: vi.fn(),
        warning: vi.fn(),
        error: vi.fn(),
        fatal: vi.fn(),
        setAppName: vi.fn(),
        getSpecification: vi.fn(() => ({ name: "MockLog" })),
    },
}));

vi.mock("../../src/core/ServiceContainer", () => ({
    // Vitest must be able to construct these mocks because Application calls `new`.
    // biome-ignore lint/complexity/useArrowFunction: These implementations are constructors.
    ServiceContainer: vi.fn(function () {
        return mockContainerInstance;
    }),
}));

vi.mock("../../src/core/LayerStack", () => ({
    // biome-ignore lint/complexity/useArrowFunction: These implementations are constructors.
    LayerStack: vi.fn(function () {
        return mockLayerStackInstance;
    }),
}));

vi.mock("../../src/core/ServiceLocator");
vi.mock("../../src/core/EventBus");

const mockProcessExit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);

describe("Application", () => {
    let spec: ApplicationSpecification;
    let app: Application;

    beforeAll(() => {
        vi.useFakeTimers();
    });

    beforeEach(() => {
        vi.clearAllMocks();

        spec = { name: "TestApp", runLoop: true };
        app = new Application(spec);
    });

    afterEach(async () => {
        if (Reflect.get(app, "running") === true) {
            app.close();
        }

        vi.runOnlyPendingTimers();
        await Promise.resolve();
    });

    afterAll(() => {
        vi.useRealTimers();
        mockProcessExit.mockRestore();
    });

    it("should create a new instance", () => {
        expect(app).toBeInstanceOf(Application);
        const app2 = new Application({ name: "App2" });
        expect(app2).not.toBe(app);
    });

    it("should initialize all core components on create", () => {
        expect(Log.initialize).toHaveBeenCalledWith(expect.objectContaining({ name: "TestApp" }));
        expect(ServiceLocator.initialize).toHaveBeenCalledWith(mockContainerInstance);
        expect(EventBus.initialize).toHaveBeenCalledWith(expect.any(Function));
    });

    it("should register and initialize services", async () => {
        class MockService extends Service {
            onInitialize = vi.fn();
            onShutdown = vi.fn();
        }
        const mockService = new MockService();

        app.registerService(MockService, mockService);
        await app.initializeServices();

        expect(mockContainerInstance.register).toHaveBeenCalledWith(MockService, mockService);
        expect(mockContainerInstance.initialize).toHaveBeenCalledTimes(1);
    });

    it("should push layers to the layer stack", () => {
        class MockLayer extends Layer {
            onAttach = vi.fn();
            onDetach = vi.fn();
            onUpdate = vi.fn();
            onEvent = vi.fn();
        }

        const mockLayer = new MockLayer();
        const mockOverlay = new MockLayer();

        app.pushLayer(mockLayer);
        app.pushOverlay(mockOverlay);

        expect(mockLayerStackInstance.pushLayer).toHaveBeenCalledWith(mockLayer);
        expect(mockLayerStackInstance.pushOverlay).toHaveBeenCalledWith(mockOverlay);
    });

    it("should emit events to the layer stack", () => {
        const mockEvent = {} as Event;
        app.emitEvent(mockEvent);
        expect(mockLayerStackInstance.onEvent).toHaveBeenCalledWith(mockEvent);
    });

    it("should run the tick loop when runLoop is true", () => {
        app.run();

        expect(mockLayerStackInstance.onUpdate).toHaveBeenCalledTimes(1);
        vi.runOnlyPendingTimers();
        expect(mockLayerStackInstance.onUpdate).toHaveBeenCalledTimes(2);
    });

    it("should NOT run the tick loop when runLoop is false", () => {
        const apiSpec: ApplicationSpecification = {
            name: "API",
            runLoop: false,
        };

        const apiApp = new Application(apiSpec);

        apiApp.run();

        expect(mockLayerStackInstance.onUpdate).not.toHaveBeenCalled();
        vi.runOnlyPendingTimers();
        expect(mockLayerStackInstance.onUpdate).not.toHaveBeenCalled();

        apiApp.close();
    });

    it("should run the tick loop and update layers", () => {
        app.run();

        expect(mockLayerStackInstance.onUpdate).toHaveBeenCalledTimes(1);
        expect(mockLayerStackInstance.onUpdate).toHaveBeenCalledWith(expect.any(Number));

        vi.runOnlyPendingTimers();
        expect(mockLayerStackInstance.onUpdate).toHaveBeenCalledTimes(2);

        vi.runOnlyPendingTimers();
        expect(mockLayerStackInstance.onUpdate).toHaveBeenCalledTimes(3);
    });

    it("should stop the loop and shut down on close()", async () => {
        app.run();
        vi.runOnlyPendingTimers();

        expect(mockLayerStackInstance.onUpdate).toHaveBeenCalledTimes(2);

        app.close();

        vi.runOnlyPendingTimers();
        await Promise.resolve();

        expect(mockLayerStackInstance.onUpdate).toHaveBeenCalledTimes(2);
        expect(mockContainerInstance.shutdown).toHaveBeenCalledTimes(1);
        expect(mockLayerStackInstance.shutdown).toHaveBeenCalledTimes(1);
        expect(mockProcessExit).toHaveBeenCalledWith(0);
    });

    it("should return specification", () => {
        expect(app.getSpecification()).toBe(spec);
    });

    it("should return service container", () => {
        expect(app.getServiceContainer()).toBe(mockContainerInstance);
    });

    it("should handle shutdown failure from layerstack", async () => {
        mockLayerStackInstance.shutdown.mockImplementation(() => {
            throw new Error("Test shutdown Failure");
        });

        app.run();
        app.close();

        vi.runOnlyPendingTimers();
        await Promise.resolve();

        expect(mockProcessExit).toHaveBeenCalledWith(0);
    });

    it("should throw InvalidArgumentError if name is empty", () => {
        expect(() => {
            new Application({ name: "" });
        }).toThrow(InvalidArgumentError);
    });

    it("should throw InvalidArgumentError if name is whitespace", () => {
        expect(() => {
            new Application({ name: "   " });
        }).toThrow(InvalidArgumentError);
    });

    it("should log a warning and not double-shutdown when close() is called twice", async () => {
        const warnSpy = vi.spyOn(Log, "warning");

        app.run();
        app.close();
        app.close();

        vi.runOnlyPendingTimers();
        await Promise.resolve();

        expect(warnSpy).toHaveBeenCalledWith(
            expect.stringContaining("close() was called more than once"),
        );
        expect(mockContainerInstance.shutdown).toHaveBeenCalledTimes(1);

        warnSpy.mockRestore();
    });

    it("should catch an onUpdate error in tick(), log it, and call close()", async () => {
        const errorSpy = vi.spyOn(Log, "error");
        mockLayerStackInstance.onUpdate.mockImplementationOnce(() => {
            throw new Error("tick error");
        });

        app.run();

        vi.runOnlyPendingTimers();
        await Promise.resolve();

        expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("tick error"));
        // Loop should have stopped — no further onUpdate calls after the error
        vi.runOnlyPendingTimers();
        expect(mockLayerStackInstance.onUpdate).toHaveBeenCalledTimes(1);

        errorSpy.mockRestore();
    });

    it("should catch an onEvent error in emitEvent() and log it", () => {
        const errorSpy = vi.spyOn(Log, "error");
        mockLayerStackInstance.onEvent.mockImplementationOnce(() => {
            throw new Error("emitEvent error");
        });

        const mockEvent = {} as Event;
        app.emitEvent(mockEvent);

        expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("emitEvent error"));

        errorSpy.mockRestore();
    });

    it("should continue to shut down LayerStack when serviceContainer.shutdown() throws", async () => {
        const errorSpy = vi.spyOn(Log, "error");
        mockContainerInstance.shutdown.mockRejectedValueOnce(new Error("Service shutdown failed"));

        app.run();
        app.close();

        vi.runOnlyPendingTimers();
        await Promise.resolve();

        expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("Service shutdown failed"));
        expect(mockLayerStackInstance.shutdown).toHaveBeenCalledTimes(1);

        errorSpy.mockRestore();
    });
});
