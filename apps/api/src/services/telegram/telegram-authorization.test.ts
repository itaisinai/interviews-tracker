import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";

import { prisma } from "../../lib/prisma.js";
import { stubOutboundFetch } from "../../test-support/isolation.js";

import { handleTelegramUpdate } from "./telegram-service.js";

process.env.DATABASE_URL = "postgresql://x:x@127.0.0.1:1/x";
process.env.NODE_ENV = "test";
process.env.AI_PROVIDER = "openai";
process.env.OPENAI_API_KEY = "test-key";
process.env.TELEGRAM_BOT_TOKEN = "bot-token";
process.env.TELEGRAM_BACKEND_WEBHOOK_URL = "http://backend.test/hook";
process.env.OPPORTUNITY_WEBHOOK_SECRET = "secret";

const prismaCalls: string[] = [];
prisma.$use(async (params) => {
  prismaCalls.push(`${params.model}.${params.action}`);
  return [];
});

let classifierFails = false;
const calls = stubOutboundFetch((url) => {
  if (url.startsWith("https://api.telegram.org/")) return { result: { message_id: 1 } };
  if (url === "http://backend.test/hook") return { opportunity: {} };
  if (url.startsWith("https://api.openai.com/")) {
    const content = classifierFails
      ? "not json"
      : JSON.stringify({ intent: "CREATE_OPPORTUNITY", confidence: 1, reasoning: "test" });
    return { choices: [{ message: { content } }] };
  }
  return undefined;
});

const backendCalls = () => calls.filter((call) => call.url === "http://backend.test/hook").length;
const send = (text: string, userId: number, chatId: number) =>
  handleTelegramUpdate({ message: { message_id: 1, chat: { id: chatId }, from: { id: userId }, text } });

beforeEach(() => {
  calls.length = 0;
  prismaCalls.length = 0;
  classifierFails = false;
  process.env.TELEGRAM_ALLOWED_USER_IDS = "111";
  process.env.TELEGRAM_ALLOWED_CHAT_IDS = "222";
});

const messages = ["Engineer at Acme", "What is my next interview?", "/help", "/start", "/nope"];

test("unlisted users are denied before any LLM, backend, database or Telegram call", async () => {
  for (const failing of [false, true]) {
    classifierFails = failing;
    for (const text of messages) await send(text, 999, 888);
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(prismaCalls, []);
});

test("an unconfigured allowlist denies everyone", async () => {
  process.env.TELEGRAM_ALLOWED_USER_IDS = "";
  process.env.TELEGRAM_ALLOWED_CHAT_IDS = "";
  for (const text of messages) await send(text, 111, 222);
  assert.deepEqual(calls, []);
});

test("a listed user and a listed chat each forward once", async () => {
  for (const [userId, chatId] of [
    [111, 888],
    [999, 222],
  ]) {
    for (const failing of [false, true]) {
      calls.length = 0;
      classifierFails = failing;
      await send("Engineer at Acme", userId!, chatId!);
      assert.equal(backendCalls(), 1);
    }
  }
});
