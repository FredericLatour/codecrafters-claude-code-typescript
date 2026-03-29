import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import OpenAI from "openai";
import { agentLoop } from "./agent-loop";
import * as toolsModule from "./tools";

const expectedTools = toolsModule.tools;

describe("agentLoop", () => {
    afterEach(() => {
        mock.restore();
    });

    it("throws when the client returns no choices", async () => {
        expect.assertions(1);

        const create = mock(async () => ({ choices: [] }));
        const client = {
            chat: {
                completions: {
                    create,
                },
            },
        } as unknown as OpenAI;

        try {
            await agentLoop(client, "hello");
        } catch (error) {
            expect(error).toEqual(new Error("no choices in response"));
        }
    });

    it("returns the assistant content when no tool call is needed", async () => {
        const requests: unknown[] = [];
        const create = mock(async (request: unknown) => {
            requests.push(structuredClone(request));

            return {
                choices: [
                    {
                        message: {
                            content: "final answer",
                        },
                    },
                ],
            };
        });
        const client = {
            chat: {
                completions: {
                    create,
                },
            },
        } as unknown as OpenAI;

        const result = await agentLoop(client, "hello");

        expect(result).toBe("final answer");
        expect(create).toHaveBeenCalledTimes(1);
        expect(requests[0]).toEqual({
            model: "anthropic/claude-haiku-4.5",
            messages: [{ role: "user", content: "hello" }],
            tools: expectedTools,
        });
    });

    it("adds tool results to the context and continues until the assistant responds", async () => {
        const requests: unknown[] = [];
        const create = mock(async (request: unknown) => {
            requests.push(structuredClone(request));

            if (requests.length === 1) {
                return {
                    choices: [
                        {
                            message: {
                                content: null,
                                tool_calls: [
                                    {
                                        id: "call_123",
                                        type: "function",
                                        function: {
                                            name: "Read",
                                            arguments: JSON.stringify({ file_path: "./README.md" }),
                                        },
                                    },
                                ],
                            },
                        },
                    ],
                };
            }

            return {
                choices: [
                    {
                        message: {
                            content: "done",
                        },
                    },
                ],
            };
        });
        const client = {
            chat: {
                completions: {
                    create,
                },
            },
        } as unknown as OpenAI;
        const executeToolSpy = spyOn(toolsModule, "executeTool").mockResolvedValue("tool output");

        const result = await agentLoop(client, "read the file");

        expect(result).toBe("done");
        expect(executeToolSpy).toHaveBeenCalledTimes(1);
        expect(executeToolSpy).toHaveBeenCalledWith({
            id: "call_123",
            type: "function",
            function: {
                name: "Read",
                arguments: JSON.stringify({ file_path: "./README.md" }),
            },
        });
        expect(create).toHaveBeenCalledTimes(2);
        expect(requests[1]).toEqual({
            model: "anthropic/claude-haiku-4.5",
            messages: [
                { role: "user", content: "read the file" },
                {
                    content: null,
                    tool_calls: [
                        {
                            id: "call_123",
                            type: "function",
                            function: {
                                name: "Read",
                                arguments: JSON.stringify({ file_path: "./README.md" }),
                            },
                        },
                    ],
                },
                { role: "tool", tool_call_id: "call_123", content: "tool output" },
            ],
            tools: expectedTools,
        });
    });
});
