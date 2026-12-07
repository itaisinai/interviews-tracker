// Exercise both API formats using synthetic input, without loading the application or its database.
import assert from "node:assert/strict";

import { llmModel, requestLlm, usesBedrock } from "../apps/api/src/services/ai/llm-request.js";

assert(usesBedrock(), "Run yarn bedrock:check to select Bedrock");
const model = llmModel();
const schema = {
  type: "object",
  properties: { ok: { type: "boolean" } },
  required: ["ok"],
  additionalProperties: false,
};
const format = { name: "connection_test", strict: true, schema };
const prompt = "Return an object with ok set to true.";

for (const endpoint of ["chat/completions", "responses"] as const) {
  const payload =
    endpoint === "responses"
      ? { input: prompt, text: { format: { type: "json_schema", ...format } } }
      : {
          messages: [{ role: "user", content: prompt }],
          response_format: { type: "json_schema", json_schema: format },
        };
  const response = await requestLlm(endpoint, { model, ...payload });
  if (!response.ok) {
    throw new Error(`Bedrock ${endpoint} returned ${response.status}: ${await response.text()}`);
  }
  const data = await response.json();
  const output =
    endpoint === "responses"
      ? data.output
          ?.flatMap((item: { content?: { type: string; text: string }[] }) => item.content ?? [])
          .find((item: { type: string }) => item.type === "output_text")?.text
      : data.choices?.[0]?.message?.content;
  assert.deepEqual(JSON.parse(output), { ok: true });
  console.log(`OK: ${endpoint} (${model})`);
}
