import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";

import { fixtureTime, startWorkspaceFixture } from "./workspace-fixture.mjs";

let browser;
let fixture;

before(async () => {
  fixture = await startWorkspaceFixture();
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await fixture?.close();
});

async function inWorkspace(run, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 900 },
    timezoneId: "UTC",
    locale: "en-US",
    ...options,
  });
  try {
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === fixture.origin ? route.continue() : route.abort()
    );
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    await page.clock.setFixedTime(fixtureTime);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await run(page, (path) => page.goto(fixture.origin + path));
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

const openInterview = (page) => page.getByRole("button", { name: "Open interview", exact: true });
const interactionDrawer = (page) => page.getByRole("dialog", { name: "Interaction details" });
const waitForClosed = (locator) => locator.waitFor({ state: "detached" });

test("a pipeline row opens details, while its menu stays on the list", () =>
  inWorkspace(async (page, go) => {
    await go("/opportunities");
    const menu = page.getByRole("button", { name: "Details for Lumenfold" });
    await menu.focus();
    await menu.press("Enter");
    await page.getByRole("dialog", { name: "Opportunity details" }).waitFor();
    assert.equal(new URL(page.url()).pathname, "/opportunities");
    await page.keyboard.press("Escape");
    await waitForClosed(page.locator("dialog"));
    assert.equal(await menu.evaluate((element) => document.activeElement === element), true);

    const row = page.getByRole("row").filter({ has: page.getByRole("link", { name: "Pollen Quay" }) });
    await row.getByText("Active process", { exact: true }).click();
    await page.waitForURL("**/opportunities/pollen-quay");
    await page.getByRole("heading", { name: "Pollen Quay" }).waitFor();
  })
);

test("the next interview is the earliest upcoming visible interview and opens a regular drawer", () =>
  inWorkspace(async (page, go) => {
    await go("/opportunities");
    const banner = page.getByRole("region", { name: "Next interview" });
    await banner.getByText("Lumenfold", { exact: true }).waitFor();
    await banner.getByText(/Technical Interview/).waitFor();
    const search = page.getByRole("textbox", { name: "Search company or role" });
    await search.fill("Pollen");
    await banner.getByText("Pollen Quay", { exact: true }).waitFor();
    await search.fill("missing");
    await banner.waitFor({ state: "hidden" });
    await search.fill("Lumen");

    const trigger = openInterview(page);
    await trigger.tap();
    const drawer = interactionDrawer(page);
    await drawer.getByText(/Platform Engineer/).first().waitFor();
    assert.equal(new URL(page.url()).pathname, "/opportunities");
    assert.equal(await search.inputValue(), "Lumen");

    await drawer.getByRole("button", { name: "Close", exact: true }).click();
    await waitForClosed(page.locator("dialog"));
    assert.equal(await trigger.evaluate((element) => document.activeElement === element), true);
    assert.equal(await search.inputValue(), "Lumen");

    await trigger.tap();
    await drawer.getByRole("button", { name: "Fullscreen" }).click();
    await page.waitForURL("**/opportunities/lumenfold?interaction=round-one");
    await page.getByRole("dialog", { name: "Focused interview" }).waitFor();
  }, { viewport: { width: 390, height: 900 }, hasTouch: true })
);

test("Escape closes nested feedback and email dialogs while keeping the parent and restoring focus", () =>
  inWorkspace(async (page, go) => {
    await go("/opportunities");
    await openInterview(page).click();
    const drawer = interactionDrawer(page);
    const addFeedback = drawer.getByRole("button", { name: "Add Feedback" });
    await addFeedback.click();
    const feedback = page.getByRole("dialog", { name: "Add Feedback" });
    await feedback.getByRole("textbox", { name: "Feedback Content" }).fill("Synthetic notes");
    await page.keyboard.press("Escape");
    await feedback.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.querySelectorAll("dialog[open]").length === 1);
    assert.equal(await drawer.evaluate((element) => element.open), true);
    assert.equal(await addFeedback.evaluate((element) => document.activeElement === element), true);

    const attach = drawer.getByRole("button", { name: "Attach an email", exact: true });
    await attach.click();
    await page.getByRole("dialog", { name: "Attach Gmail Emails" }).waitFor();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelectorAll("dialog[open]").length === 1);
    assert.equal(await drawer.evaluate((element) => element.open), true);
    assert.equal(await attach.evaluate((element) => document.activeElement === element), true);

    await page.keyboard.press("Escape");
    await waitForClosed(page.locator("dialog"));
  })
);

test("calendar hover previews a day and keyboard selection opens its agenda", () =>
  inWorkspace(async (page, go) => {
    await go("/");
    const day = page.getByRole("button", { name: /January 8:.*Technical Interview/ });
    await day.hover();
    const preview = page.getByRole("region", { name: "Calendar day preview" });
    await preview.getByText(/Lumenfold.*Technical Interview/).waitFor();
    assert.equal(await day.getAttribute("aria-pressed"), "false");
    await page.keyboard.press("Escape");
    await page.locator('[aria-label="Calendar day preview"]').waitFor({ state: "detached" });
    await day.press("Enter");
    assert.equal(await day.getAttribute("aria-pressed"), "true");
    const agenda = page.getByRole("region", { name: "Calendar day agenda" });
    await agenda.getByRole("button", { name: /Lumenfold.*Technical Interview/ }).click();
    await interactionDrawer(page).waitFor();
  })
);

test("reduced motion dismisses the drawer without an animation", () =>
  inWorkspace(async (page, go) => {
    await go("/opportunities");
    await openInterview(page).click();
    const drawer = interactionDrawer(page);
    await drawer.waitFor();
    assert.deepEqual(await drawer.evaluate((element) => element.getAnimations().map((a) => a.animationName)), []);
    await page.keyboard.press("Escape");
    await waitForClosed(page.locator("dialog"));
  }, { reducedMotion: "reduce" })
);

test("the legacy edit URL redirects to its actual opportunity", () =>
  inWorkspace(async (page, go) => {
    await Promise.all([
      page.waitForResponse((response) =>
        new URL(response.url()).pathname === "/api/opportunities/lumenfold" && response.ok()
      ),
      page.waitForURL("**/opportunities/lumenfold?source=legacy#details"),
      go("/opportunities/lumenfold/edit?source=legacy#details"),
    ]);
    await page.getByRole("heading", { name: "Lumenfold", exact: true }).waitFor();
  })
);

test("collapsed desktop navigation retains its named destination icons", () =>
  inWorkspace(async (page, go) => {
    await go("/opportunities");
    const toggle = page.getByRole("button", { name: "Collapse sidebar" });
    await toggle.click();
    const sidebar = page.getByRole("navigation", { name: "Workspace", exact: true });
    const companies = sidebar.getByRole("link", { name: "Companies", exact: true });
    await companies.locator("svg").waitFor();
    assert.equal(await companies.innerText(), "");
    assert.equal(await page.getByRole("button", { name: "Expand sidebar" }).getAttribute("aria-expanded"), "false");
    await companies.click();
    await page.getByRole("heading", { name: "Companies", exact: true }).waitFor();
  })
);

test("every workspace route presents its own heading and entry control", () =>
  inWorkspace(async (page, go) => {
    const routes = [
      ["/", "Dashboard", "button", "New opportunity"],
      ["/opportunities", "Opportunities", "textbox", "Search company or role"],
      ["/opportunities/lumenfold", "Lumenfold", "button", "Add interaction"],
      ["/opportunities/new", "New Opportunity", "button", "LinkedIn"],
      ["/companies", "Companies", "textbox", "Search companies"],
      ["/companies/lumenfold", "Lumenfold", "button", "Delete company"],
      ["/interactions", "Interactions", "button", "Add interaction from Gmail"],
      ["/job-searcher", "Job Searcher", "button", "Search jobs"],
      ["/search", "Search", "textbox", "Search results query"],
      ["/notifications", "Notifications", "button", "Mark all as read"],
      ["/settings", "Settings", "textbox", "New domains option"],
    ];
    for (const [path, heading, role, control] of routes) {
      await go(path);
      const main = page.getByRole("main");
      const title = main.getByRole("heading", { level: 1 });
      await title.waitFor();
      assert.equal((await title.innerText()).trim(), heading, path);
      await main.getByRole(role, { name: control, exact: true }).first().waitFor();
    }
  })
);

test("the unpacked popup hydrates a styled design-system button", { timeout: 25_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), "interview-extension-test-"));
  const extension = resolve("apps/linkedin-extension");
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    });
    await context.route(/^https?:\/\//, (route) => route.abort());
    const page = await context.newPage();
    await page.goto("chrome://extensions/");
    const item = page.locator("extensions-item").filter({ hasText: "Interview Tracker LinkedIn Import" });
    await item.waitFor();
    const id = await item.evaluate((element) => element.id);
    assert.match(id, /^[a-p]{32}$/);
    await page.goto(`chrome-extension://${id}/src/popup.html`);
    const settings = page.getByRole("button", { name: "Settings", exact: true });
    await settings.waitFor();
    const appearance = await settings.evaluate((element) => ({
      button: element.matches("button.ds-button"),
      hasToken: Boolean(getComputedStyle(element).getPropertyValue("--color-background-app").trim()),
      width: getComputedStyle(element).width,
      borderRadius: parseFloat(getComputedStyle(element).borderRadius),
    }));
    assert.equal(appearance.button, true);
    assert.equal(appearance.hasToken, true);
    assert.equal(appearance.width, "44px");
    assert.ok(appearance.borderRadius > 0);
    await settings.click();
    await page.getByRole("textbox", { name: "API base URL" }).waitFor();
  } finally {
    await context?.close();
    await rm(profile, { recursive: true, force: true });
  }
});

function mockApi(page, path, handler) {
  return page.route((url) => url.origin === fixture.origin && url.pathname === path, handler);
}

const fakeContact = (slug, name) => ({ id: slug, slug, name, title: "Engineer" });

async function openContacts(page, go, contacts) {
  await mockApi(page, "/api/opportunities/lumenfold/contacts", (route) => route.fulfill({ json: contacts }));
  await go("/opportunities/lumenfold");
  await page.getByRole("button", { name: `Contacts (${contacts.length})` }).click();
}

test("manual job drafts and pending parse responses stay with their contact session", () =>
  inWorkspace(async (page, go) => {
    const a = { ...fakeContact("avery", "Avery Example"), company: "Old Works", research: {} };
    const b = { ...fakeContact("blake", "Blake Example"), company: "Old Works", research: {} };
    const timeline = { currentTimeline: [], updatedTimeline: [] };
    const responses = [];
    await mockApi(page, "/api/people/avery/parse-current-job", (route) => {
      assert.deepEqual(route.request().postDataJSON(), { jobDescriptionText: "Avery's current role" });
      if (!responses.length) {
        responses.push(route);
        return route.fulfill({ json: timeline });
      }
      responses.push(route);
    });
    await openContacts(page, go, [a, b]);

    const manual = page.getByRole("dialog", { name: "Update Current Job" });
    const description = manual.getByRole("textbox", { name: "Current Job Description *" });
    const parse = manual.getByRole("button", { name: "Parse & Review" });
    async function openManual(name) {
      await page.getByRole("button", { name: `${name} Engineer`, exact: true }).click();
      await page.getByRole("button", { name: /Manually update current job/ }).click();
      await description.waitFor();
    }
    const closeDialog = async (dialog) => {
      await page.keyboard.press("Escape");
      await waitForClosed(dialog);
    };

    await openManual("Avery Example");
    await description.fill("Avery's current role");
    await parse.click();
    const review = page.getByRole("dialog", { name: /Review/i });
    await review.waitFor();
    await closeDialog(review);
    await openManual("Blake Example");
    assert.equal(await description.inputValue(), "");
    assert.equal(await parse.isDisabled(), true);
    await closeDialog(manual);

    await openManual("Avery Example");
    await description.fill("Avery's current role");
    await parse.click();
    await manual.getByRole("button", { name: "Parsing..." }).waitFor();
    await closeDialog(manual);
    await openManual("Avery Example");
    await description.fill("New draft for the reopened session");
    await responses[1].fulfill({ json: timeline });
    await page.waitForLoadState("networkidle");
    assert.equal(await description.inputValue(), "New draft for the reopened session");
    assert.equal(await review.count(), 0);
  })
);

test("contact research never submits the previous contact’s LinkedIn URL", () =>
  inWorkspace(async (page, go) => {
    const a = fakeContact("avery", "Avery Example");
    const b = fakeContact("blake", "Blake Example");
    await openContacts(page, go, [a, b]);
    const research = page.getByRole("dialog", { name: "Research this person" });
    const url = research.getByRole("textbox", { name: "LinkedIn profile URL (optional)" });

    async function startConfirm(contact) {
      await page.getByRole("button", { name: `${contact.name} Engineer`, exact: true }).click();
      await page.getByRole("dialog", { name: contact.name, exact: true })
        .getByRole("button", { name: "Research person", exact: true }).click();
      await url.waitFor();
    }

    await startConfirm(a);
    await url.fill("https://www.linkedin.com/in/avery-example");
    await research.getByRole("checkbox", { name: "Save research for later" }).uncheck();
    await research.getByRole("button", { name: "Cancel" }).click();
    await waitForClosed(research);
    await startConfirm(b);
    assert.equal(await url.inputValue(), "");
    assert.equal(await research.getByRole("checkbox", { name: "Save research for later" }).isChecked(), true);
    await mockApi(page, "/api/people/research", (route) =>
      route.fulfill({ status: 404, json: { message: "Synthetic research error" } })
    );
    const submitted = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/people/research");
    await research.getByRole("button", { name: "Start research" }).click();
    const { name, linkedinUrl } = (await submitted).postDataJSON();
    assert.equal(name, b.name);
    assert.equal(linkedinUrl, undefined);
  })
);

test("a pending company deletion cannot dismiss another company's details", { timeout: 25_000 }, () =>
  inWorkspace(async (page, go) => {
    let releaseDelete;
    let deleted = false;
    let markDeleteStarted;
    const deleteStarted = new Promise((resolve) => { markDeleteStarted = resolve; });
    await mockApi(page, "/api/companies/Lumenfold", (route) => {
      assert.equal(route.request().method(), "DELETE");
      releaseDelete = () => {
        deleted = true;
        return route.fulfill({ status: 204 });
      };
      markDeleteStarted();
    });
    await mockApi(page, "/api/companies/list", async (route) => {
      if (!deleted) return route.fallback();
      const response = await route.fetch();
      const rows = await response.json();
      return route.fulfill({ response, json: rows.filter((row) => row.slug !== "lumenfold") });
    });
    await go("/companies");
    await page.getByRole("button", { name: "Details for Lumenfold" }).click();
    const details = page.getByRole("dialog", { name: "Company details" });
    const remove = page.getByRole("dialog", { name: "Delete company?" });
    await details.getByRole("button", { name: "Delete company" }).click();
    await remove.getByRole("button", { name: "Delete company" }).click();
    await deleteStarted;
    await page.keyboard.press("Escape");
    await waitForClosed(page.locator("dialog"));
    const otherDetails = page.getByRole("button", { name: "Details for Pollen Quay" });
    await otherDetails.focus();
    await otherDetails.press("Enter");
    await details.getByText("Pollen Quay", { exact: true }).waitFor();
    await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === "/api/companies/list" && response.ok()),
      releaseDelete(),
    ]);
    await page.locator('button[aria-label="Details for Lumenfold"]').waitFor({ state: "detached" });
    assert.equal(await details.getByText("Pollen Quay", { exact: true }).isVisible(), true);
    await page.keyboard.press("Escape");
    await waitForClosed(page.locator("dialog"));
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      "Details for Pollen Quay"
    );
  })
);

test("the focused interview URL follows the timeline after reload", () =>
  inWorkspace(async (page, go) => {
    await go("/opportunities/lumenfold?interaction=round-one&source=fixture");
    const focused = page.getByRole("dialog", { name: "Focused interview" });
    await focused.getByRole("button", { name: /Phone Call/ }).click();
    await page.waitForURL("**/opportunities/lumenfold?interaction=early-call&source=fixture");
    await page.reload();
    const selected = focused.getByRole("button", { name: /Phone Call/ });
    await selected.waitFor();
    assert.equal(await selected.getAttribute("aria-current"), "true");
    await page.keyboard.press("Escape");
    await waitForClosed(page.locator("dialog"));
    await page.waitForURL("**/opportunities/lumenfold?source=fixture");
  })
);

test("Company navigation from a focused interview keeps the previous interview in history", () =>
  inWorkspace(async (page, go) => {
    const path = "/opportunities/lumenfold?interaction=round-one&source=fixture";
    await go(path);
    const focused = page.getByRole("dialog", { name: "Focused interview" });
    await focused.getByRole("button", { name: "Company", exact: true }).click();
    await page.waitForURL("**/companies/lumenfold");
    await page.getByRole("main").getByRole("button", { name: "Delete company" }).waitFor();
    await page.goBack();
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, path);
    await focused.waitFor();
  })
);

const lumenPipelineRow = (page) =>
  page.getByRole("row").filter({ has: page.getByRole("link", { name: "Lumenfold" }) });

test("the pipeline chooses the earliest fallback appointment while interactions are unavailable", () =>
  inWorkspace(async (page, go) => {
    await mockApi(page, "/api/interactions", (route) =>
      route.fulfill({ status: 503, json: { message: "Synthetic calendar error" } })
    );
    await go("/opportunities");
    const row = lumenPipelineRow(page);
    await row.waitFor();
    assert.equal(await row.getByText("Phone Call", { exact: true }).isVisible(), true);
  })
);

test("the pipeline retries a failed interactions request and restores the banner", () =>
  inWorkspace(async (page, go) => {
    let attempts = 0;
    let fail = true;
    const errors = page.getByRole("heading", { name: "Interactions unavailable" });
    await mockApi(page, "/api/interactions", (route) => {
      attempts++;
      if (fail) {
        return route.fulfill({ status: 503, json: { message: "Synthetic calendar error" } });
      }
      return route.fallback();
    });
    await go("/opportunities");
    await errors.waitFor();
    const attemptsBeforeRetry = attempts;
    assert.ok(attemptsBeforeRetry >= 1);
    fail = false;
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await page.getByRole("region", { name: "Next interview" }).getByText("Lumenfold", { exact: true }).waitFor();
    assert.ok(attempts > attemptsBeforeRetry);
    assert.equal(await errors.count(), 0);
  })
);

test("switching Gmail opportunities isolates drafts, pending saves and saved navigation", { timeout: 25_000 }, () =>
  inWorkspace(async (page, go) => {
    const lumen = "lumenfold";
    const pollen = "pollen-quay";
    const draft = {
      type: "Technical Interview",
      status: "SCHEDULED",
      date: "2026-01-08T10:00:00Z",
      personName: "Avery Example",
    };
    const email = {
      id: "fixture-email",
      subject: "Lumenfold interview",
      date: "2026-01-07T10:00:00Z",
      from: "fixture@example.test",
      body: "Synthetic invitation",
    };
    await mockApi(page, "/api/gmail/status", (route) => route.fulfill({ json: { configured: true, connected: true } }));
    await mockApi(page, `/api/opportunities/${lumen}/gmail/search`, (route) =>
      route.fulfill({ json: { candidates: [{ ...email, relevance: { isRelevant: true } }] } })
    );
    await mockApi(page, `/api/opportunities/${lumen}/gmail/parse-email`, (route) =>
      route.fulfill({ json: { interaction: draft, email, analysis: { hasCalendar: false, dateSource: "text" } } })
    );

    let markSaveStarted;
    let releaseSave;
    const saveStarted = new Promise((resolve) => { markSaveStarted = resolve; });
    const saves = [];
    const saveRoute = (route) => {
      const owner = new URL(route.request().url()).pathname.split("/")[3];
      saves.push({ owner, draft: route.request().postDataJSON() });
      // The create API may return a flat interaction without an expanded owner.
      const respond = () => route.fulfill({ status: 201, json: { ...draft, slug: "round-one", id: "round-one" } });
      if (saves.length === 1) {
        releaseSave = respond;
        markSaveStarted();
        return;
      }
      return respond();
    };
    await mockApi(page, `/api/opportunities/${lumen}/interactions`, saveRoute);
    await mockApi(page, `/api/opportunities/${pollen}/interactions`, saveRoute);

    await go("/interactions");
    await page.getByRole("button", { name: "Add interaction from Gmail" }).click();
    const select = page.getByRole("combobox", { name: "Opportunity" });
    const searchGmail = page.getByRole("button", { name: "Search Gmail" });
    const create = page.getByRole("button", { name: "Create interaction", exact: true });
    const openSaved = page.getByRole("button", { name: "Open interaction", exact: true });

    async function createDraft() {
      await select.selectOption(lumen);
      await searchGmail.click();
      await create.waitFor();
    }
    await createDraft();
    await select.selectOption(pollen);
    await searchGmail.waitFor();
    assert.equal(await create.count(), 0);

    await createDraft();
    await create.click();
    await saveStarted;
    await select.selectOption(pollen);
    await releaseSave();
    await searchGmail.waitFor();
    assert.equal(await openSaved.count(), 0);

    await createDraft();
    await create.click();
    await openSaved.waitFor();
    await select.selectOption(pollen);
    await searchGmail.waitFor();
    assert.equal(await openSaved.count(), 0);

    await createDraft();
    await create.click();
    await openSaved.click();
    await page.waitForURL("**/opportunities/lumenfold?interaction=round-one");
    await page.getByRole("dialog", { name: "Focused interview" }).waitFor();
    assert.deepEqual(saves.map(({ owner }) => owner), [lumen, lumen, lumen]);
    assert.ok(saves.every(({ draft: sent }) => sent.personName === draft.personName));
  })
);
