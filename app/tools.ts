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
    }]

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

const toolCallSchema = z.object({
    id: z.string(),
    type: z.string(),
    function: ReadCallSchema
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

export const toolHandlers = {
    Read: readTool,
};

export const executeTool = async (toolCall: OpenAI.Chat.Completions.ChatCompletionMessageToolCall) => {
    const parseResult = toolCallSchema.parse(toolCall);
    return toolHandlers[parseResult.function.name](parseResult.function.arguments);
}
