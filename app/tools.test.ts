import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import { executeTool, readTool, toolHandlers, writeTool } from "./tools";

describe("readTool", () => {
    afterEach(() => {
        mock.restore();
    });

    it("returns file contents when the file can be read", async () => {
        const text = mock(async () => "file contents");
        const fileMock = mock(() => ({ text }));
        const bunFileSpy = spyOn(Bun, "file").mockImplementation(fileMock as unknown as typeof Bun.file);

        const result = await readTool({ file_path: "./README.md" });

        expect(result).toBe("file contents");
        expect(bunFileSpy).toHaveBeenCalledWith("./README.md");
        expect(fileMock).toHaveBeenCalledTimes(1);
        expect(text).toHaveBeenCalledTimes(1);
    });

    it("returns an error string when reading throws", async () => {
        const text = mock(async () => {
            throw new Error("boom");
        });
        spyOn(Bun, "file").mockImplementation(((() => ({ text })) as unknown) as typeof Bun.file);

        const result = await readTool({ file_path: "./missing.txt" });

        expect(result).toBe("Error reading file: Error: boom");
    });
});

describe("writeTool", () => {
    afterEach(() => {
        mock.restore();
    });

    it("returns a success message when writing succeeds", async () => {
        const bunWriteSpy = spyOn(Bun, "write").mockResolvedValue(12);

        const result = await writeTool({ file_path: "./output.txt", content: "hello world!" });

        expect(result).toBe("Successfully wrote 12 bytes to ./output.txt");
        expect(bunWriteSpy).toHaveBeenCalledWith("./output.txt", "hello world!");
    });

    it("returns an error string when writing throws", async () => {
        spyOn(Bun, "write").mockRejectedValue(new Error("disk full"));

        const result = await writeTool({ file_path: "./output.txt", content: "hello world!" });

        expect(result).toBe("Error writing file: Error: disk full");
    });
});

describe("executeTool", () => {
    afterEach(() => {
        mock.restore();
    });

    it("delegates valid Read calls to the Read handler", async () => {
        const readSpy = spyOn(toolHandlers, "Read").mockResolvedValue("mocked contents");

        const result = await executeTool({
            id: "call_123",
            type: "function",
            function: {
                name: "Read",
                arguments: JSON.stringify({ file_path: "./app/main.ts" }),
            },
        });

        expect(result).toBe("mocked contents");
        expect(readSpy).toHaveBeenCalledWith({ file_path: "./app/main.ts" });
    });

    it("delegates valid Write calls to the Write handler", async () => {
        const writeSpy = spyOn(toolHandlers, "Write").mockResolvedValue("mocked write result");

        const result = await executeTool({
            id: "call_456",
            type: "function",
            function: {
                name: "Write",
                arguments: JSON.stringify({ file_path: "./output.txt", content: "hello world!" }),
            },
        } as never);

        expect(result).toBe("mocked write result");
        expect(writeSpy).toHaveBeenCalledWith({ file_path: "./output.txt", content: "hello world!" });
    });

    it("throws when function arguments are invalid JSON", async () => {
        expect.assertions(1);

        try {
            await executeTool({
                id: "call_123",
                type: "function",
                function: {
                    name: "Read",
                    arguments: "{invalid json}",
                },
            });
        } catch (error) {
            expect(error).toBeInstanceOf(Error);
        }
    });

    it("throws when the function name is not supported", async () => {
        expect.assertions(1);

        try {
            await executeTool({
                id: "call_123",
                type: "function",
                function: {
                    name: "Write",
                    arguments: JSON.stringify({ file_path: "./app/main.ts" }),
                },
            } as never);
        } catch (error) {
            expect(error).toBeInstanceOf(Error);
        }
    });

    it("throws when file_path is missing", async () => {
        expect.assertions(1);

        try {
            await executeTool({
                id: "call_123",
                type: "function",
                function: {
                    name: "Read",
                    arguments: JSON.stringify({}),
                },
            } as never);
        } catch (error) {
            expect(error).toBeInstanceOf(Error);
        }
    });

    it("throws when content is missing for Write", async () => {
        expect.assertions(1);

        try {
            await executeTool({
                id: "call_456",
                type: "function",
                function: {
                    name: "Write",
                    arguments: JSON.stringify({ file_path: "./output.txt" }),
                },
            } as never);
        } catch (error) {
            expect(error).toBeInstanceOf(Error);
        }
    });
});
