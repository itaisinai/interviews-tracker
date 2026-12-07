import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { expect } from "playwright/test";

const extension = resolve("apps/linkedin-extension");
const jobUrl = "https://www.linkedin.com/jobs/view/1234567890/";
const expiredToken = "synthetic-expired-token";
const workingToken = "synthetic-recovered-token";

async function startImportFixture() {
  const requests = [];
  const server = createServer(async (request, response) => {
    const headers = {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": request.headers.origin ?? "null",
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    };
    if (request.method === "OPTIONS") return response.writeHead(204, headers).end();
    if (request.method !== "POST" || request.url !== "/api/job-imports/linkedin") {
      return response.writeHead(404, headers).end();
    }

    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const authorization = request.headers.authorization;
      requests.push({ authorization, payload: JSON.parse(Buffer.concat(chunks)) });
      const authorized = authorization === `Bearer ${workingToken}`;
      const duplicate = requests.filter((item) => item.authorization === authorization).length > 1;
      response.writeHead(authorized ? 200 : 401, headers).end(JSON.stringify({ duplicate }));
    } catch {
      response.writeHead(400, headers).end();
    }
  });
  await new Promise((done, failed) => server.listen(0, "127.0.0.1", done).once("error", failed));
  return {
    requests,
    origin: `http://localhost:${server.address().port}`,
    close: () => new Promise((done) => server.close(done)),
  };
}

async function launchPopup(profile, origin, jobHtml) {
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    args: [
      "--disable-background-networking",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost",
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  try {
    await context.route(/^https?:\/\//, (route) => {
      const url = route.request().url();
      if (url === jobUrl) return route.fulfill({ contentType: "text/html", body: jobHtml });
      return new URL(url).origin === origin ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    await page.goto("chrome://extensions/");
    const item = page.locator("extensions-item").filter({ hasText: "Interview Tracker LinkedIn Import" });
    const id = await item.getAttribute("id");
    assert.match(id, /^[a-p]{32}$/);
    await page.goto(`chrome-extension://${id}/src/popup.html`);
    await expect(page.getByText("Not on a supported LinkedIn job page")).toBeVisible();
    return { context, page };
  } catch (error) {
    await context.close();
    throw error;
  }
}

async function openSettings(page) {
  const toggle = page.getByRole("button", { name: "Settings", exact: true });
  const apiBase = page.getByRole("textbox", { name: "API base URL" });
  const token = page.getByLabel("Manual auth token (optional)");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(apiBase).toBeHidden();
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(apiBase).toBeVisible();
  await expect(token).toHaveAttribute("type", "password");
  return { apiBase, token };
}

async function saveToken(page, token, value) {
  await token.fill(value);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Settings saved.");
  await expect(page.getByText("Manual token ✓")).toBeVisible();
}

test("the unpacked LinkedIn popup persists settings and recovers an import after HTTP 401", { timeout: 45000 }, async () => {
  const jobHtml = await readFile(join(extension, "fixtures/linkedin-job.html"), "utf8");
  const profile = await mkdtemp(join(tmpdir(), "interview-linkedin-test-"));
  let api;
  let session;
  try {
    api = await startImportFixture();
    session = await launchPopup(profile, api.origin, jobHtml);
    const initial = session.page;
    await expect(initial.getByRole("status")).toContainText("Open a LinkedIn /jobs/view page");
    await expect(initial.getByRole("button", { name: "Import job" })).toBeDisabled();
    await expect(initial.getByText("Not signed in", { exact: true })).toBeVisible();
    const settings = await openSettings(initial);
    await settings.apiBase.fill(api.origin);
    await saveToken(initial, settings.token, expiredToken);
    await session.context.close();

    session = await launchPopup(profile, api.origin, jobHtml);
    const { context, page } = session;
    const { apiBase, token } = await openSettings(page);
    await expect(apiBase).toHaveValue(api.origin);
    await expect(token).toHaveValue(expiredToken);
    await expect(page.getByText("Manual token ✓")).toBeVisible();

    const job = await context.newPage();
    await job.goto(jobUrl);
    await job.bringToFront();
    const status = page.getByRole("status");
    await page.getByRole("button", { name: "Refetch job data" }).click();
    await expect(status).toHaveText("Job data refreshed.");
    const detected = page.getByRole("region", { name: "Detected job" });
    for (const text of ["Senior Full Stack Engineer", "Example Company", /Tel Aviv District/, "ID: 1234567890"]) {
      await expect(detected.getByText(text)).toBeVisible();
    }
    await page.getByRole("button", { name: "Preview extracted data" }).click();
    await expect(page.locator("pre")).toContainText("Build React and Node.js products.");

    const importJob = page.getByRole("button", { name: "Import job" });
    await importJob.click();
    await expect(status).toContainText("Authentication failed.");
    await expect(importJob).toBeEnabled();
    await saveToken(page, token, workingToken);
    await importJob.click();
    await expect(status).toHaveText("Imported successfully.");
    await page.getByRole("button", { name: "Imported successfully" }).click();
    await expect(status).toHaveText("Duplicate opportunity found. No new opportunity was created.");
    await page.getByRole("button", { name: "Clear manual token" }).click();
    await expect(status).toHaveText("Manual token cleared.");
    await expect(page.getByText("Not signed in", { exact: true })).toBeVisible();
    await expect(token).toHaveValue("");

    assert.deepEqual(api.requests.map(({ authorization }) => authorization), [
      `Bearer ${expiredToken}`, `Bearer ${workingToken}`, `Bearer ${workingToken}`,
    ]);
    for (const { payload } of api.requests) {
      assert.equal(payload.linkedinJobId, "1234567890");
      assert.equal(payload.title, "Senior Full Stack Engineer");
      assert.equal(payload.companyName, "Example Company");
    }
  } finally {
    try {
      await session?.context.close();
    } finally {
      await api?.close();
      await rm(profile, { recursive: true, force: true });
    }
  }
});
