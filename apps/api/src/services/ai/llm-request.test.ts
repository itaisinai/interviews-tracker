import assert from "node:assert/strict";
import test from "node:test";

import { llmModel, requestLlm, usesBedrock } from "./llm-request.js";

test("Bedrock signs both request formats and never forwards the OpenAI key", async (t) => {
  // This test file runs in an isolated node:test process.
  delete process.env.BEDROCK_PROFILE;
  delete process.env.AWS_PROFILE;
  process.env.BEDROCK_MODEL = "us.openai.gpt-5.4";
  Object.assign(process.env, {
    AI_PROVIDER: "bedrock",
    BEDROCK_REGION: "us-east-1",
    AWS_ACCESS_KEY_ID: "example-access-key",
    AWS_SECRET_ACCESS_KEY: "example-signing-secret",
    OPENAI_API_KEY: "openai-only",
    OPENAI_MODEL: "openai-only-model",
  });
  for (const endpoint of ["chat/completions", "responses"] as const) {
    const mock = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      assert.equal(url, `https://bedrock-runtime.us-east-1.amazonaws.com/openai/v1/${endpoint}`);
      const headers = new Headers(init.headers);
      assert.match(headers.get("authorization") ?? "", /^AWS4-HMAC-SHA256 .*us-east-1\/bedrock\/aws4_request/);
      assert.equal(JSON.parse(String(init.body)).model, "us.openai.gpt-5.4");
      assert.ok(!JSON.stringify(init).includes("openai-only"));
      return Response.json({});
    });
    await requestLlm(endpoint, { model: llmModel() });
    assert.equal(mock.mock.callCount(), 1);
    mock.mock.restore();
  }
});

test("default Claude model returns validated JSON to both tracker consumers", async (t) => {
  delete process.env.BEDROCK_MODEL;
  const model = llmModel();
  assert.equal(model, "us.anthropic.claude-sonnet-4-5-20250929-v1:0");
  const schema = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://bedrock-runtime.us-east-1.amazonaws.com/model/" + encodeURIComponent(model) + "/invoke");
    const body = JSON.parse(String(init.body));
    assert.equal(body.system, "instructions");
    assert.equal(body.messages[0].content[0].text, "hello");
    assert.deepEqual(body.tools[0].input_schema, schema);
    return Response.json({
      stop_reason: "tool_use",
      content: [{ type: "tool_use", id: "example", name: body.tool_choice.name, input: { ok: true } }],
    });
  });
  const messages = [
    { role: "system", content: "instructions" },
    { role: "user", content: "hello" },
  ];
  const chat = await requestLlm("chat/completions", {
    model,
    messages,
    response_format: { type: "json_schema", json_schema: { name: "test", schema } },
  });
  assert.deepEqual(JSON.parse((await chat.json()).choices[0].message.content), { ok: true });
  const research = await requestLlm("responses", {
    model,
    input: messages.map((m) => ({ ...m, content: [{ type: "input_text", text: m.content }] })),
    text: { format: { name: "test", schema } },
  });
  assert.deepEqual(JSON.parse((await research.json()).output[0].content[0].text), { ok: true });
});

test("Telegram tool results retain their IDs and are grouped into one Claude user message", async () => {
  const { claudeRequest, claudeResponse } = await import("./claude-messages.js");
  const calls = ["one", "two"].map((id) => ({ type: "tool_use", id, name: "search", input: { id } }));
  const response = claudeResponse({ stop_reason: "tool_use", content: calls }, "chat/completions");
  const assistant = response.choices![0].message;
  const { body } = claudeRequest({
    messages: [
      { role: "user", content: "search" },
      assistant,
      ...calls.map(({ id }) => ({ role: "tool", tool_call_id: id, content: "result" })),
    ],
    tools: [{ function: { name: "search", parameters: { type: "object" } } }],
    tool_choice: "none",
  });
  assert.deepEqual(body.messages[1].content, calls);
  assert.deepEqual(
    body.messages[2].content.map((block) => block.tool_use_id),
    ["one", "two"]
  );
  assert.deepEqual(body.tool_choice, { type: "none" });
});

test("production always routes through Bedrock regardless of provider configuration", () => {
  const previousEnvironment = process.env.NODE_ENV;
  const previousProvider = process.env.AI_PROVIDER;
  try {
    process.env.NODE_ENV = "production";
    for (const value of [undefined, "openai", "bedrok", "bedrock"]) {
      if (value === undefined) delete process.env.AI_PROVIDER;
      else process.env.AI_PROVIDER = value;
      assert.equal(usesBedrock(), true);
    }
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
    if (previousProvider === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previousProvider;
  }
});
