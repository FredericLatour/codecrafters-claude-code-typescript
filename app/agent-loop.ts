import OpenAI from "openai";
import { executeTool, tools } from "./tools";

export async function agentLoop(client: OpenAI, prompt: string) {
    const context: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];

    context.push({ role: "user", content: prompt });
    let output = undefined

    while (!output) {
        const response = await client.chat.completions.create({
            model: "anthropic/claude-haiku-4.5",
            messages: context,
            tools
        });

        if (!response.choices || response.choices.length === 0) {
            throw new Error("no choices in response");
        }

        const message = response.choices[0].message;
        context.push(message);
        console.error(message, { depth: null, colors: true });
        const tool_calls = message.tool_calls;

        if (tool_calls && tool_calls.length > 0) {
            for (const tool_call of tool_calls) {
                const tool_output = await executeTool(tool_call);
                context.push({ role: "tool", tool_call_id: tool_call.id, content: tool_output });
                console.error({ role: "tool", tool_call_id: tool_call.id, content: tool_output }, { depth: null, colors: true });
            }
        } else {
            output = message.content;
        }
    }

    return output;
}
