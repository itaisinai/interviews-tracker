import { z } from "zod";

const fn = z.object({ name: z.string(), arguments: z.string() });
const message = z.object({
  role: z.enum(["system", "assistant", "user", "tool"]),
  content: z.union([z.string(), z.array(z.object({ type: z.literal("input_text"), text: z.string() }))]).nullish(),
  tool_calls: z.array(z.object({ id: z.string(), function: fn })).optional(),
  tool_call_id: z.string().optional(),
});
const schemaFormat = z.object({ name: z.string(), schema: z.record(z.unknown()) });
const request = z.object({
  input: z.union([z.string(), z.array(message)]).optional(),
  messages: z.array(message).optional(),
  text: z.object({ format: schemaFormat }).optional(),
  response_format: z
    .object({ type: z.enum(["json_object", "json_schema"]), json_schema: schemaFormat.optional() })
    .optional(),
  tools: z
    .array(
      z.object({
        function: z.object({ name: z.string(), description: z.string().optional(), parameters: z.record(z.unknown()) }),
      })
    )
    .default([]),
  tool_choice: z.enum(["none", "auto"]).optional(),
});

export function claudeRequest(payload: Record<string, unknown>) {
  const data = request.parse(payload);
  const input = typeof data.input === "string" ? [{ role: "user" as const, content: data.input }] : data.input;
  const system: string[] = [];
  const messages: { role: "assistant" | "user"; content: Record<string, unknown>[] }[] = [];
  for (const item of data.messages ?? input ?? []) {
    const text = typeof item.content === "string" ? item.content : item.content?.map((block) => block.text).join("\n");
    if (item.role === "system") {
      if (text) system.push(text);
      continue;
    }
    const role = item.role === "assistant" ? "assistant" : "user";
    const content: Record<string, unknown>[] = [];
    if (item.role === "tool") {
      content.push({ type: "tool_result", tool_use_id: item.tool_call_id, content: text ?? "" });
    } else {
      if (text) content.push({ type: "text", text });
      for (const call of item.tool_calls ?? []) {
        content.push({
          type: "tool_use",
          id: call.id,
          name: call.function.name,
          input: JSON.parse(call.function.arguments),
        });
      }
    }
    const last = messages.at(-1);
    if (last?.role === role) last.content.push(...content);
    else messages.push({ role, content });
  }
  const tools = data.tools.map(({ function: f }) => ({
    name: f.name,
    description: f.description,
    input_schema: f.parameters,
  }));
  const format = data.text?.format ?? data.response_format?.json_schema;
  const jsonTool = format || data.response_format?.type === "json_object" ? "return_structured_result" : undefined;
  if (jsonTool)
    tools.push({
      name: jsonTool,
      description: "Return the requested JSON object.",
      input_schema: format?.schema ?? { type: "object" },
    });
  return {
    jsonTool,
    body: {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 8192,
      system: system.join("\n\n"),
      messages,
      ...(tools.length && {
        tools,
        tool_choice: jsonTool ? { type: "tool", name: jsonTool } : { type: data.tool_choice ?? "auto" },
      }),
    },
  };
}

const reply = z.object({
  stop_reason: z.string(),
  content: z.array(
    z.discriminatedUnion("type", [
      z.object({ type: z.literal("text"), text: z.string() }),
      z.object({ type: z.literal("tool_use"), id: z.string(), name: z.string(), input: z.record(z.unknown()) }),
    ])
  ),
});

export function claudeResponse(raw: unknown, endpoint: "chat/completions" | "responses", jsonTool?: string) {
  const { content, stop_reason } = reply.parse(raw);
  const calls = content.filter((block) => block.type === "tool_use");
  const result = calls.find((call) => call.name === jsonTool);
  if (jsonTool && (!result || stop_reason !== "tool_use"))
    throw new Error(`Claude did not return complete structured output (${stop_reason})`);
  const text = result
    ? JSON.stringify(result.input)
    : content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");
  if (endpoint === "responses") return { output: [{ type: "message", content: [{ type: "output_text", text }] }] };
  const tool_calls = calls
    .filter((call) => call.name !== jsonTool)
    .map((call) => ({
      id: call.id,
      type: "function",
      function: { name: call.name, arguments: JSON.stringify(call.input) },
    }));
  return { choices: [{ message: { role: "assistant", content: text, tool_calls } }] };
}
