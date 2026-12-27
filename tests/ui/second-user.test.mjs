/**
 * Sign-in, access denial, the Gmail return and per-user browser storage in the real Auth0 flow.
 * Auth0 and the API are both faked at the network layer; no real login or dev-mode bypass.
 */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { build, preview } from "vite";

import { fixtureResponses } from "./workspace-fixture.mjs";

const auth0 = "https://auth0.test";
const userA = "a@example.test";
const userB = "b@example.test";
const stranger = "stranger@example.test";

let browser;
let server;
let origin;
let output;

before(async () => {
  output = await mkdtemp(join(tmpdir(), "interview-second-user-test-"));
  const configFile = resolve("apps/web/vite.config.ts");
  await build({
    configFile,
    envDir: false,
    logLevel: "error",
    define: {
      "import.meta.env.VITE_DEV_MODE_BYPASS_AUTH": JSON.stringify("false"),
      "import.meta.env.VITE_AUTH0_DOMAIN": JSON.stringify("auth0.test"),
      "import.meta.env.VITE_AUTH0_CLIENT_ID": JSON.stringify("client"),
      "import.meta.env.VITE_AUTH0_AUDIENCE": JSON.stringify("https://api.test"),
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api"),
    },
    build: { outDir: output },
  });
  server = await preview({
    configFile,
    envDir: false,
    logLevel: "error",
    build: { outDir: output },
    preview: { host: "127.0.0.1", port: 0, strictPort: true, proxy: {} },
  });
  origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
  if (output) await rm(output, { recursive: true, force: true });
});

const base64url = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const redirectPage = (url) => ({
  contentType: "text/html",
  body: `<script>location.replace(${JSON.stringify(url)})</script>`,
});

/** A browser with a fake Auth0 (who signs in is `state.account`) and a fake API. */
async function inApp(run) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const state = { account: userA, nonce: "", tokenCalls: 0, completions: [], completeResult: null, denied: false };
  const responses = fixtureResponses();

  await context.route("**/*", (route) => route.abort());
  await context.route(`${origin}/**`, (route) => route.continue());
  await context.route(`${auth0}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const cors = { "access-control-allow-origin": origin, "access-control-allow-headers": "*" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === "/authorize") {
      state.nonce = url.searchParams.get("nonce");
      const back = new URL(url.searchParams.get("redirect_uri"));
      back.searchParams.set("code", "auth0-code");
      back.searchParams.set("state", url.searchParams.get("state"));
      return route.fulfill(redirectPage(back.toString()));
    }
    if (url.pathname === "/v2/logout") return route.fulfill(redirectPage(url.searchParams.get("returnTo")));
    if (url.pathname === "/oauth/token") {
      state.tokenCalls += 1;
      const now = Math.floor(Date.now() / 1000);
      const claims = { iss: `${auth0}/`, aud: "client", sub: `google|${state.account}`, email: state.account };
      const idToken = [
        base64url({ alg: "RS256", typ: "JWT", kid: "k" }),
        base64url({ ...claims, name: state.account, nonce: state.nonce, iat: now, exp: now + 3600 }),
        "signature",
      ].join(".");
      return route.fulfill({
        headers: cors,
        json: {
          access_token: `token-for-${state.account}`,
          id_token: idToken,
          refresh_token: "refresh",
          expires_in: 86400,
          token_type: "Bearer",
          scope: "openid profile email offline_access",
        },
      });
    }
    return route.abort();
  });

  await context.route(`${origin}/api/**`, async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const account = request.headers().authorization?.replace("Bearer token-for-", "");
    if (state.denied || (account !== userA && account !== userB)) {
      return route.fulfill({ status: 403, json: { message: "Access denied", code: "ACCESS_DENIED" } });
    }
    if (pathname === "/api/gmail/connect/complete") {
      state.completions.push(request.postDataJSON());
      return route.fulfill(state.completeResult ?? { json: { connected: true } });
    }
    if (pathname === "/api/telegram/query") {
      return route.fulfill({
        json: { success: true, messages: [{ role: "bot", text: `private answer for ${account}`, timestamp: new Date() }] },
      });
    }
    if (pathname === "/api/interactions") {
      // Only A has an unlinked interaction, which becomes a stored notification
      const linked = responses.get(pathname).map((item) => ({ ...item, jobOpportunityId: item.jobOpportunity.slug }));
      return route.fulfill({ json: account === userA ? linked : [] });
    }
    if (pathname === "/api/options" && request.method() === "DELETE") return route.fulfill({ status: 403, json: {} });
    return responses.has(pathname)
      ? route.fulfill({ json: responses.get(pathname) })
      : route.fulfill({ status: 404, json: { message: "Unhandled fixture request" } });
  });

  try {
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await run({ page, state, go: (path = "/") => page.goto(origin + path) });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

const signInButton = (page) => page.getByRole("button", { name: "Continue with Google" });
const signOutButton = (page) => page.getByRole("button", { name: "Sign out" }).first();
const storedKeys = (page) => page.evaluate(() => Object.keys(localStorage));
const userDataKeys = async (page) =>
  (await storedKeys(page)).filter((key) => /^(telegram-bot-messages|careerflow\.notifications)/.test(key)).sort();

async function signIn(page) {
  await signInButton(page).click();
  await signOutButton(page).waitFor();
}

test("the sign-in gate renders and any account the API accepts gets the workspace", () =>
  inApp(async ({ page, state, go }) => {
    await go("/");
    await signInButton(page).waitFor();
    state.account = userB;
    await signIn(page);
  }));

test("an account the API refuses sees the access-denied screen, not a broken workspace", () =>
  inApp(async ({ page, state, go }) => {
    state.account = stranger;
    await go("/");
    await signInButton(page).click();
    await page.getByRole("heading", { name: "This account doesn't have access" }).waitFor();
    await page.getByText(stranger).first().waitFor();
    assert.equal(await page.getByRole("button", { name: "Open workspace chat" }).count(), 0);
    await page.getByRole("button", { name: "Use a different account" }).click();
    await signInButton(page).waitFor();
  }));

test("the Gmail return completes once as the signed-in user and clears the address", () =>
  inApp(async ({ page, state, go }) => {
    await go("/");
    await signIn(page);
    const tokenCalls = state.tokenCalls;
    await go("/settings?gmailCode=google-code&gmailState=signed-state");
    await page.getByRole("dialog", { name: "Gmail connected" }).waitFor();
    assert.deepEqual(state.completions, [{ code: "google-code", state: "signed-state" }]);
    assert.equal(new URL(page.url()).search, "");
    // The Auth0 SDK did not mistake the return for its own login callback
    assert.equal(state.tokenCalls, tokenCalls);
  }));

test("Gmail errors reach the screen", () =>
  inApp(async ({ page, state, go }) => {
    await go("/");
    await signIn(page);
    state.completeResult = { status: 403, json: { message: "Started by a different account." } };
    await go("/settings?gmailCode=c&gmailState=s");
    const failed = page.getByRole("dialog", { name: "Gmail wasn't connected" });
    await failed.getByText("Started by a different account.").waitFor();
    // A refusal of this one action is not an access denial
    await signOutButton(page).waitFor({ state: "attached" });

    await go("/settings?gmailError=access_denied");
    await failed.getByText("Gmail access wasn't granted.").waitFor();
    assert.equal(new URL(page.url()).search, "");
  }));

test("a Gmail return that needs a sign-in first is completed afterwards", () =>
  inApp(async ({ page, state, go }) => {
    await go("/settings?gmailCode=google-code&gmailState=signed-state");
    await signInButton(page).click();
    await page.getByRole("dialog", { name: "Gmail connected" }).waitFor();
    assert.deepEqual(state.completions, [{ code: "google-code", state: "signed-state" }]);
  }));

async function chat(page, text, account) {
  await page.getByRole("button", { name: "Open workspace chat" }).click();
  await page.getByRole("textbox", { name: "Message" }).fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
  await page.getByText(`private answer for ${account}`).waitFor();
  await page.keyboard.press("Escape");
}

async function assertNothingOfA(page) {
  await page.getByRole("button", { name: "Open workspace chat" }).click();
  await page.getByText("Ask about your pipeline or add an opportunity.").waitFor();
  assert.equal(await page.getByText("question from a").count(), 0);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Notifications" }).first().click();
  await page.getByText("No more notifications").first().waitFor();
  assert.equal(await page.getByText("not linked to emails").count(), 0);
}

async function seedAsA(page, go) {
  await go("/");
  await page.evaluate(() => {
    localStorage.setItem("telegram-bot-messages", "[]");
    localStorage.setItem("careerflow.notifications", "[]");
  });
  await go("/");
  await signIn(page);
  // Entries from before keys were per user are dropped
  assert.equal((await storedKeys(page)).includes("telegram-bot-messages"), false);
  await chat(page, "question from a", userA);
  await page.getByRole("link", { name: "Notifications" }).first().click();
  await page.getByText("not linked to emails").first().waitFor();
  assert.deepEqual(await userDataKeys(page), [`careerflow.notifications:${userA}`, `telegram-bot-messages:${userA}`]);
}

test("sign-out removes the user's chat and notifications and keeps the theme", () =>
  inApp(async ({ page, state, go }) => {
    await seedAsA(page, go);
    await page.getByRole("button", { name: /Switch to (dark|light) theme/ }).click();
    const theme = await page.evaluate(() => document.documentElement.dataset.theme);
    await signOutButton(page).click();
    await signInButton(page).waitFor();
    assert.deepEqual(await userDataKeys(page), []);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);

    state.account = userB;
    await signIn(page);
    await assertNothingOfA(page);
  }));

test("another user on the same browser without a sign-out sees none of the first user's data", () =>
  inApp(async ({ page, state, go }) => {
    await seedAsA(page, go);
    // The session disappears without the app's sign-out running
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage)) if (key.startsWith("@@auth0")) localStorage.removeItem(key);
    });
    await page.context().clearCookies();
    state.account = userB;
    await go("/");
    await signIn(page);
    await assertNothingOfA(page);
  }));
