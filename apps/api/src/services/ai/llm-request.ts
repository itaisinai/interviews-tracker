import { Sha256 } from "@aws-crypto/sha256-js";
import { defaultProvider } from "@aws-sdk/credential-provider-node";
import { HttpRequest } from "@smithy/core/protocols";
import { SignatureV4 } from "@smithy/signature-v4";

import { claudeRequest, claudeResponse } from "./claude-messages.js";

export function usesBedrock() {
  return process.env.NODE_ENV === "production" || process.env.AI_PROVIDER === "bedrock";
}

export function llmModel(openAiDefault = "gpt-4o-mini") {
  return usesBedrock()
    ? process.env.BEDROCK_MODEL || "us.anthropic.claude-sonnet-4-5-20250929-v1:0"
    : process.env.OPENAI_MODEL || openAiDefault;
}

let signer: SignatureV4 | undefined;

export async function requestLlm(
  endpoint: "chat/completions" | "responses",
  payload: Record<string, unknown>,
  apiKey = process.env.OPENAI_API_KEY
) {
  const headers = { "content-type": "application/json" };

  if (!usesBedrock()) {
    if (!apiKey) throw new Error("OPENAI_API_KEY is required for OpenAI");
    return fetch(`https://api.openai.com/v1/${endpoint}`, {
      method: "POST",
      headers: { ...headers, Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(payload),
    });
  }

  const region = process.env.BEDROCK_REGION || "us-east-1";
  const hostname = `bedrock-runtime.${region}.amazonaws.com`;
  const model = String(payload.model);
  const claude = model.includes("anthropic.claude-") ? claudeRequest(payload) : undefined;
  const path = claude ? `/model/${encodeURIComponent(model)}/invoke` : `/openai/v1/${endpoint}`;
  const body = JSON.stringify(claude ? claude.body : payload);
  signer ??= new SignatureV4({
    region,
    service: "bedrock",
    credentials: defaultProvider({ profile: process.env.BEDROCK_PROFILE }),
    sha256: Sha256,
  });
  const signed = await signer.sign(
    new HttpRequest({ hostname, method: "POST", path, headers: { ...headers, host: hostname }, body })
  );
  const response = await fetch(`https://${hostname}${path}`, {
    method: "POST",
    headers: signed.headers,
    body,
    redirect: "error",
  });
  if (!claude || !response.ok) return response;
  return Response.json(claudeResponse(await response.json(), endpoint, claude.jsonTool));
}
