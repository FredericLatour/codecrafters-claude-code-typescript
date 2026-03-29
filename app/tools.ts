import OpenAI from "openai";
import { z } from "zod"

export const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
    {
        type: "function",
        function: {
            name: "Read",
            description: "Read and return the contents of a file",
            parameters: {
                type: "object",
                properties: {
                    file_path: {
                        type: "string",
                        description: "The path to the file to read"
                    }
                },
                required: ["file_path"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "Write",
            description: "Write content to a file",
            parameters: {
                type: "object",
                required: ["file_path", "content"],
                properties: {
                    file_path: {
                        type: "string",
                        description: "The path of the file to write to"
                    },
                    content: {
                        type: "string",
                        description: "The content to write to the file"
                    }
                }
            }
        }
    }
]

const ReadCallSchema = z.object({

    name: z.literal("Read"),
    arguments: z
        .string()
        .transform((str, ctx) => {
            try {
                return JSON.parse(str);
            } catch {
                ctx.addIssue({
                    code: "custom",
                    message: "Invalid JSON",
                });
                return z.NEVER;
            }
        })
        .pipe(
            z.object({
                file_path: z.string(),
            })
        ),
});

const WriteCallSchema = z.object({

    name: z.literal("Write"),
    arguments: z
        .string()
        .transform((str, ctx) => {
            try {
                return JSON.parse(str);
            } catch {
                ctx.addIssue({
                    code: "custom",
                    message: "Invalid JSON",
                });
                return z.NEVER;
            }
        })
        .pipe(
            z.object({
                file_path: z.string(),
                content: z.string(),
            })
        ),
});


const toolCallSchema = z.object({
    id: z.string(),
    type: z.string(),
    function: z.discriminatedUnion("name", [
        ReadCallSchema,
        WriteCallSchema,
    ]),

})


export const readTool = async (args: { file_path: string }) => {
    const { file_path } = args;
    try {
        const fileContents = await Bun.file(file_path).text();
        return fileContents;
    } catch (error) {
        return `Error reading file: ${error}`;
    }
}

export const writeTool = async (args: { file_path: string, content: string }) => {
    const { file_path, content } = args;
    try {
        const res = await Bun.write(file_path, content);
        return `Successfully wrote ${res} bytes to ${file_path}`;
    } catch (error) {
        return `Error writing file: ${error}`;
    }
}

export const toolHandlers = {
    Read: readTool,
    Write: writeTool,

};

export const executeTool = async (toolCall: OpenAI.Chat.Completions.ChatCompletionMessageToolCall) => {
    const parseResult = toolCallSchema.parse(toolCall);

    switch (parseResult.function.name) {
        case "Read":
            return toolHandlers.Read(parseResult.function.arguments);
        case "Write":
            return toolHandlers.Write(parseResult.function.arguments);
    }
}
