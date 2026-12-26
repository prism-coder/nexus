import { vi, type MockInstance } from "vitest";

import { Log, LogLevel, type LogSpecification } from "../../src/core/Log";

describe("Log", () => {
    let consoleLogSpy: MockInstance;
    let consoleTraceSpy: MockInstance;
    let consoleDebugSpy: MockInstance;
    let consoleInfoSpy: MockInstance;
    let consoleWarnSpy: MockInstance;
    let consoleErrorSpy: MockInstance;

    beforeEach(() => {
        consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});
        consoleTraceSpy = vi.spyOn(console, "trace").mockImplementation(() => {});
        consoleDebugSpy = vi.spyOn(console, "debug").mockImplementation(() => {});
        consoleInfoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
        consoleWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
        consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

        Log.setLevel(LogLevel.Trace);
    });

    afterEach(() => {
        consoleLogSpy.mockRestore();
        consoleTraceSpy.mockRestore();
        consoleDebugSpy.mockRestore();
        consoleInfoSpy.mockRestore();
        consoleWarnSpy.mockRestore();
        consoleErrorSpy.mockRestore();
    });

    it("should initialize and set app name", () => {
        const spec: LogSpecification = { Name: "MyApp" };
        Log.initialize(spec);

        expect(Log.getSpecification()).toEqual(spec);
        expect(consoleInfoSpy).toHaveBeenCalledTimes(2);

        Log.setAppName("OtherApp");
        expect(Log.getSpecification().Name).toBe("OtherApp");
    });

    it("should write logs based on level", () => {
        Log.trace("trace msg");
        expect(consoleTraceSpy).toHaveBeenCalledWith(expect.stringContaining("TRACE"));
        Log.debug("debug msg");
        expect(consoleDebugSpy).toHaveBeenCalledWith(expect.stringContaining("DEBUG"));
        Log.info("info msg");
        expect(consoleInfoSpy).toHaveBeenCalledWith(expect.stringContaining("INFO"));
        Log.warning("warn msg");
        expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining("WARN"));
        Log.error("error msg");
        expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining("ERROR"));
        Log.fatal("fatal msg");
        expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining("FATAL"));
    });

    it("should not log messages below the current level", () => {
        Log.setLevel(LogLevel.Warning);

        Log.trace("trace msg");
        Log.debug("debug msg");
        Log.info("info msg");
        Log.warning("warn msg");
        Log.error("error msg");

        expect(consoleTraceSpy).not.toHaveBeenCalled();
        expect(consoleDebugSpy).not.toHaveBeenCalled();
        expect(consoleInfoSpy).not.toHaveBeenCalled();
        expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
        expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    });

    it("should handle unknown log level string", () => {
        const write = Reflect.get(Log, "write") as (level: number, message: string) => void;
        write.call(Log, 99, "unknown msg");

        expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining("UNKNOWN"));
    });

    it("should cover branch for console.trace in write", () => {
        Log.setLevel(LogLevel.Trace);
        Log.trace("test trace");
        expect(consoleTraceSpy).toHaveBeenCalled();
    });
});
