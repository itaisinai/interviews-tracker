/**
 * Shared helpers for per-user isolation tests. Not part of the build output
 * (only imported by *.test.ts files).
 */
import express, { type Router } from "express";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";

import { errorHandler } from "../lib/http.js";

const realFetch = globalThis.fetch;

/** Call a router over local HTTP as a given authenticated user. */
export async function callAs(
  router: Router,
  email: string,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; body: any }> {
  const app = express();
  app.use(express.json());
  app.use((request, _response, next) => {
    request.auth = { email };
    next();
  });
  app.use(router);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const response = await realFetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

/** Replace outbound fetch. The handler returns a JSON body, or undefined to fail the call as unexpected. */
export function stubOutboundFetch(handler: (url: string, body: any) => unknown = () => undefined) {
  const calls: Array<{ url: string; body: any }> = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ url, body });
    const result = handler(url, body);
    if (result === undefined) assert.fail(`Unexpected outbound fetch: ${url}`);
    return Response.json(result);
  }) as typeof fetch;
  return calls;
}

/**
 * Point Prisma at the isolation database before first access.
 * Returns false when ISOLATION_TEST_DATABASE_URL is unset (tests skip).
 */
export function useIsolationDatabase() {
  const url = process.env.ISOLATION_TEST_DATABASE_URL;
  if (!url) {
    // Never let a DB test fall through to whatever the root .env points at.
    process.env.DATABASE_URL = "postgresql://x:x@127.0.0.1:1/x";
    return false;
  }
  const { hostname, pathname, searchParams } = new URL(url);
  if (!["localhost", "127.0.0.1"].includes(hostname) || !/^\/[^/]+_test$/.test(pathname) || searchParams.has("host")) {
    throw new Error("ISOLATION_TEST_DATABASE_URL must be a local database whose name ends in _test");
  }
  process.env.DATABASE_URL = url;
  return true;
}
