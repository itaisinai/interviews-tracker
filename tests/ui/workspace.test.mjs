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

test("pipeline starts on Active, segments combine, and selecting none shows every opportunity", () =>
  inWorkspace(async (page, go) => {
    await go("/opportunities");
    const rows = page.getByRole("row").getByRole("link");
    const segment = (name) => page.getByRole("group", { name: "Pipeline" }).getByRole("button", { name, exact: true });
    await rows.first().waitFor();
    assert.equal(await segment("Active").getAttribute("aria-pressed"), "true");
    assert.equal(await page.getByRole("button", { name: "Clear filters" }).count(), 0);

    await segment("Active").click();
    await segment("Potential / research").click();
    await page.getByText("No matching opportunities").waitFor();
    await segment("Active").click();
    assert.equal(await rows.count(), 2);
    assert.equal(await segment("Potential / research").getAttribute("aria-pressed"), "true");

    await segment("Active").click();
    await segment("Potential / research").click();
    assert.equal(await rows.count(), 2);
  })
);

test("other filters stay hidden until requested, and an applied one stays visible when they close", () =>
  inWorkspace(async (page, go) => {
    await go("/opportunities");
    const status = page.getByRole("combobox", { name: "Status" });
    await page.getByRole("button", { name: "More filters" }).waitFor();
    assert.equal(await status.count(), 0);
    await page.getByRole("button", { name: "More filters" }).click();
    await status.selectOption("PHONE_SCHEDULED");
    await page.getByRole("button", { name: "Fewer filters" }).click();
    assert.equal(await status.count(), 0);
    await page.getByRole("button", { name: "Remove status filter" }).waitFor();
  })
);

test("the next visible interview opens a drawer whose Fullscreen action opens the opportunity", () =>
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
    await page.waitForURL("**/opportunities/lumenfold");
    await page.getByRole("heading", { name: "Lumenfold" }).waitFor();
    await waitForClosed(page.locator("dialog"));
  }, { viewport: { width: 390, height: 900 }, hasTouch: true })
);

test("the interaction editor offers Hiring Manager Interview as a type", () =>
  inWorkspace(async (page, go) => {
    await go("/opportunities");
    await openInterview(page).click();
    const drawer = interactionDrawer(page);
    await drawer.getByRole("button", { name: "Edit", exact: true }).click();
    const type = drawer.getByRole("combobox", { name: /^Type\b/ });
    await type.selectOption({ label: "Hiring Manager Interview" });
    assert.equal(await type.inputValue(), "Hiring Manager Interview");
  })
);

test("the interaction drawer shows the saved agenda above notes", () =>
  inWorkspace(async (page, go) => {
    const agenda = "Discuss system design.\nReview the implementation plan.";
    await mockApi(page, "/api/interactions", async (route) => {
      const response = await route.fetch();
      const interactions = await response.json();
      await route.fulfill({
        response,
        json: interactions.map((item) =>
          item.slug === "round-one" ? { ...item, agenda, notes: "Bring a diagram." } : item
        ),
      });
    });

    await go("/opportunities");
    await openInterview(page).click();
    const drawer = interactionDrawer(page);
    const agendaHeading = drawer.getByRole("heading", { name: "Agenda", exact: true });
    const notesHeading = drawer.getByRole("heading", { name: "Notes", exact: true });
    const agendaText = drawer.getByText(agenda, { exact: true });
    await agendaText.waitFor();
    assert.equal(await agendaText.textContent(), agenda);
    assert.ok((await agendaHeading.boundingBox()).y < (await notesHeading.boundingBox()).y);

    await drawer.getByRole("button", { name: "Edit", exact: true }).click();
    assert.equal(await drawer.getByRole("textbox", { name: /^Agenda\b/ }).inputValue(), agenda);
    assert.equal(await agendaHeading.count(), 0);
  })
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

test("the dashboard crosses out completed interactions and keeps ongoing ones readable", () =>
  inWorkspace(async (page, go) => {
    await mockApi(page, "/api/interactions", async (route) => {
      const response = await route.fetch();
      const interactions = await response.json();
      const completed = interactions.find((item) => item.slug === "prior-round");
      const today = { ...completed, status: "DONE", date: "2026-01-07T09:00:00.000Z" };
      const yesterday = { ...completed, id: "old-completed", slug: "old-completed", status: "DONE" };
      await route.fulfill({
        response,
        json: [...interactions.filter((item) => item.slug !== completed.slug), today, yesterday],
      });
    });
    await mockApi(page, "/api/dashboard", async (route) => {
      const response = await route.fetch();
      const dashboard = await response.json();
      const interview = dashboard.upcomingInteractions.find((item) => item.slug === "round-one");
      const call = dashboard.upcomingInteractions.find((item) => item.slug === "early-call");
      dashboard.upcomingInteractions = [
        { ...interview, date: "2026-01-07T10:00:00.000Z", endDate: "2026-01-07T11:00:00.000Z" },
        { ...call, date: "2026-01-07T11:30:00.000Z", endDate: "2026-01-07T12:30:00.000Z" },
      ];
      await route.fulfill({ response, json: dashboard });
    });

    await go("/");
    const ended = page.getByRole("button", { name: /Open interaction for .* \(ended\)/ });
    const ongoing = page.getByRole("button", { name: "Open interaction for Lumenfold", exact: true });
    await ended.nth(1).waitFor();
    assert.equal(await ended.count(), 2);
    for (const row of await ended.all()) {
      assert.equal(
        await row.locator(".line-through").evaluate((element) => getComputedStyle(element).textDecorationLine),
        "line-through"
      );
    }
    assert.equal(await ongoing.locator(".line-through").count(), 0);
    await ended.filter({ hasText: "Pollen Quay" }).click();
    await interactionDrawer(page).waitFor();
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
    const previewEvent = preview.getByRole("button", { name: /Lumenfold.*Technical Interview/ });
    await previewEvent.hover();
    assert.equal(await previewEvent.evaluate((element) => element.matches(":hover")), true);
    await previewEvent.click();
    await interactionDrawer(page).waitFor();
    await page.keyboard.press("Escape");
    await waitForClosed(page.locator("dialog"));
    await page.locator('[aria-label="Calendar day preview"]').waitFor({ state: "detached" });
    await day.press("Enter");
    assert.equal(await day.getAttribute("aria-pressed"), "true");
    const agenda = page.getByRole("region", { name: "Calendar day agenda" });
    await agenda.getByRole("button", { name: /Lumenfold.*Technical Interview/ }).click();
    await interactionDrawer(page).waitFor();
  })
);

test("calendar preview aligns borders for past and upcoming interactions", () =>
  inWorkspace(async (page, go) => {
    await mockApi(page, "/api/interactions", async (route) => {
      const response = await route.fetch();
      const interactions = await response.json();
      const sameDay = interactions.map((interaction) =>
        interaction.slug === "prior-round"
          ? { ...interaction, date: "2026-01-07T10:00:00.000Z", stage: "Technical Interview" }
          : interaction
      );
      await route.fulfill({ response, json: sameDay });
    });
    await go("/");
    await page.getByRole("button", { name: /January 7:.*Phone Call/ }).hover();
    const preview = page.getByRole("region", { name: "Calendar day preview" });
    const past = preview.getByRole("button", { name: /Meeting.*Pollen Quay/ });
    const upcoming = preview.getByRole("button", { name: /Upcoming.*Lumenfold/ });
    await past.waitFor();
    await upcoming.waitFor();

    const borders = await preview.getByRole("button").evaluateAll((buttons) =>
      buttons.map((button) => {
        const { firstElementChild: card } = button;
        const { left, width } = card.getBoundingClientRect();
        const { borderTop, borderTopLeftRadius } = getComputedStyle(card);
        return { left, width, borderTop, borderTopLeftRadius };
      })
    );
    assert.equal(borders.length, 2);
    assert.deepEqual(borders[0], borders[1]);
  })
);

test("touch opens a calendar agenda, its interview, and a non-link opportunity cell", () =>
  inWorkspace(async (page, go) => {
    await go("/");
    const day = page.getByRole("button", { name: /January 8:.*Technical Interview/ });
    await day.tap();
    assert.equal(await day.getAttribute("aria-pressed"), "true");
    assert.equal(await page.getByRole("region", { name: "Calendar day preview" }).count(), 0);
    const agenda = page.getByRole("region", { name: "Calendar day agenda" });
    await agenda.getByRole("button", { name: /Lumenfold.*Technical Interview/ }).tap();
    await interactionDrawer(page).getByText(/Platform Engineer/).first().waitFor();

    await go("/opportunities");
    const row = page.getByRole("row").filter({ has: page.getByRole("link", { name: "Pollen Quay" }) });
    await row.getByText("Active process", { exact: true }).tap();
    await page.waitForURL("**/opportunities/pollen-quay");
    await page.getByRole("heading", { name: "Pollen Quay", exact: true }).waitFor();
  }, { viewport: { width: 390, height: 900 }, hasTouch: true })
);

async function holdDialogAnimation(page, action) {
  await page.evaluate(() => {
    function pause(event) {
      if (!(event.target instanceof HTMLDialogElement) || event.pseudoElement) return;
      const animation = event.target.getAnimations().find((candidate) => candidate.animationName === event.animationName);
      if (!animation) return;
      animation.pause();
      document.removeEventListener("animationstart", pause);
    }
    document.addEventListener("animationstart", pause);
  });
  await action();
  const pending = await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("dialog[open]")).flatMap((dialog) => dialog.getAnimations())
      .find((animation) => animation.playState === "paused")
  );
  return pending;
}

async function sampleMotion(animation) {
  return animation.evaluate((effectAnimation) => {
    const { effect } = effectAnimation;
    const duration = effect.getComputedTiming().duration;
    return [0, 0.5, 1].map((fraction) => {
      effectAnimation.currentTime = duration * fraction;
      const { x, y } = effect.target.getBoundingClientRect();
      return { x, y, opacity: getComputedStyle(effect.target).opacity };
    });
  });
}

const dialogs = [
  { name: "Interaction details", trigger: "Open interview", width: 390 },
  { name: "Interaction details", trigger: "Open interview", width: 1360 },
  { name: "Opportunity details", trigger: "Details for Lumenfold", width: 1360 },
];

for (const { name, trigger: triggerName, width } of dialogs) {
  test(`${name} enters and exits horizontally at ${width}px, including a rapid reopen`, () =>
    inWorkspace(async (page, go) => {
      await go("/opportunities");
      const trigger = page.getByRole("button", { name: triggerName, exact: true });
      await trigger.focus();
      const entering = await holdDialogAnimation(page, () => trigger.press("Enter"));
      const [offscreen, halfway, onscreen] = await sampleMotion(entering);
      assert.ok(offscreen.x > halfway.x && halfway.x > onscreen.x);
      assert.deepEqual([offscreen.y, halfway.y], [onscreen.y, onscreen.y]);
      assert.deepEqual([offscreen.opacity, halfway.opacity, onscreen.opacity], ["1", "1", "1"]);
      await entering.evaluate((animation) => animation.finish());

      const exiting = await holdDialogAnimation(page, () => page.keyboard.press("Escape"));
      const [start, middle, end] = await sampleMotion(exiting);
      assert.ok(start.x < middle.x && middle.x < end.x);
      assert.deepEqual([start.x, end.x], [onscreen.x, offscreen.x]);
      assert.deepEqual([start.y, middle.y, end.y], [onscreen.y, onscreen.y, onscreen.y]);
      assert.deepEqual([start.opacity, middle.opacity, end.opacity], ["1", "1", "1"]);

      await exiting.evaluate((animation) => {
        const duration = animation.effect.getComputedTiming().duration;
        animation.currentTime = duration / 2;
      });
      // Model an open-state update before exit finishes, while the native top layer still blocks pointer input.
      await trigger.evaluate((element) => element.click());
      const dialog = page.getByRole("dialog", { name, exact: true });
      await dialog.waitFor();
      const close = dialog.getByRole("button", { name: "Close", exact: true }).first();
      assert.equal(await close.evaluate((element) => document.activeElement === element), true);
      await page.keyboard.press("Escape");
      await waitForClosed(page.locator("dialog"));
      assert.equal(await trigger.evaluate((element) => document.activeElement === element), true);
    }, { viewport: { width, height: 900 } })
  );
}

test("reduced motion enters and exits without animation, retaining focus", () =>
  inWorkspace(async (page, go) => {
    await go("/opportunities");
    const trigger = openInterview(page);
    await trigger.press("Enter");
    const drawer = interactionDrawer(page);
    await drawer.waitFor();
    assert.deepEqual(await drawer.evaluate((element) => element.getAnimations()), []);
    const startedAnimations = await page.evaluateHandle(() => {
      const animations = [];
      document.addEventListener("animationstart", (event) => {
        if (event.target instanceof HTMLDialogElement) animations.push(event.animationName);
      });
      return animations;
    });
    await page.keyboard.press("Escape");
    await waitForClosed(page.locator("dialog"));
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await startedAnimations.jsonValue(), []);
    assert.equal(await trigger.evaluate((element) => document.activeElement === element), true);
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

test("the desktop brand icon and label align with the sidebar destinations", () =>
  inWorkspace(async (page, go) => {
    await go("/");
    const brand = page.getByRole("banner").getByText("Interview Tracker", { exact: true }).filter({ visible: true });
    const sidebar = page.getByRole("navigation", { name: "Workspace", exact: true });
    const dashboard = sidebar.getByRole("link", { name: "Dashboard", exact: true });
    for (const width of [768, 1360, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const brandPosition = await brand.evaluate((label) => ({
        icon: label.parentElement.querySelector("svg").getBoundingClientRect().left,
        label: label.getBoundingClientRect().left,
      }));
      const navPosition = await dashboard.evaluate((link) => {
        const label = document.createRange();
        label.selectNode(link.lastChild);
        return {
          icon: link.querySelector("svg").getBoundingClientRect().left,
          label: label.getBoundingClientRect().left,
        };
      });
      assert.deepEqual(brandPosition, navPosition, `${width}px viewport`);
    }
  })
);

test("opportunity workspace borders and content align across viewport sizes", () =>
  inWorkspace(async (page, go) => {
    await mockApi(page, "/api/opportunities/lumenfold", async (route) => {
      const response = await route.fetch();
      const opportunity = await response.json();
      opportunity.roleTitle = "Expert Frontend Engineer " + "PlatformEngineering".repeat(9);
      opportunity.postingFields = {
        location: "Tel Aviv-Yafo, Tel Aviv District, Israel",
        workplaceType: "onsite",
        employmentType: "Full-time",
        technologies: ["TypeScript", "React", "GraphQL", "Apollo", "Tailwind CSS"],
      };
      await route.fulfill({ response, json: opportunity });
    });
    await go("/opportunities/lumenfold");
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await breadcrumb.waitFor();
    const measure = () =>
      breadcrumb.evaluate((nav) => {
        const divider = nav.closest(".border-t");
        const { left, right } = divider.getBoundingClientRect();
        const sidebar = document.querySelector("aside");
        const heading = document.querySelector("main h1");
        return {
          navLeft: nav.getBoundingClientRect().left,
          headingLeft: heading.getBoundingClientRect().left,
          dividerLeft: left,
          dividerRight: right,
          headerRight: nav.closest("header").getBoundingClientRect().right,
          sidebarBottom: sidebar.getBoundingClientRect().bottom,
          sidebarPosition: getComputedStyle(sidebar).position,
          viewportHeight: innerHeight,
          documentOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });

    for (const width of [390, 975, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const layout = await measure();
      assert.equal(layout.dividerLeft, 0, `divider start at ${width}px`);
      assert.equal(layout.dividerRight, layout.headerRight, `divider end at ${width}px`);
      assert.equal(layout.navLeft, layout.headingLeft, `content alignment at ${width}px`);
      assert.equal(layout.documentOverflow, 0, `horizontal overflow at ${width}px`);
      if (width >= 768) {
        assert.equal(layout.sidebarPosition, "sticky");
        assert.ok(Math.abs(layout.sidebarBottom - layout.viewportHeight) <= 1, `sidebar border at ${width}px`);
      }
    }
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    const collapsed = await measure();
    assert.equal(collapsed.navLeft, collapsed.headingLeft);
    assert.ok(Math.abs(collapsed.sidebarBottom - collapsed.viewportHeight) <= 1);
  }, { reducedMotion: "reduce" })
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

for (const width of [390, 1360]) {
  for (const colorScheme of ["light", "dark"]) {
    test(`all workspace routes render at ${width}px in ${colorScheme} without horizontal overflow`, () =>
      inWorkspace(async (page, go) => {
        for (const [path, heading, role, control] of routes) {
          await go(path);
          const main = page.getByRole("main");
          const title = main.getByRole("heading", { level: 1 });
          await title.waitFor();
          assert.equal((await title.innerText()).trim(), heading, path);
          await main.getByRole(role, { name: control, exact: true }).first().waitFor();

          const layout = await main.evaluate((element) => {
            const root = document.documentElement;
            const styles = getComputedStyle(root);
            return {
              theme: root.dataset.theme,
              scheme: styles.colorScheme,
              background: styles.getPropertyValue("--color-background-app").trim(),
              pageOverflow: root.scrollWidth - root.clientWidth,
              mainOverflow: element.scrollWidth - element.clientWidth,
            };
          });
          assert.equal(layout.theme, colorScheme, path);
          assert.equal(layout.scheme, colorScheme, path);
          assert.equal(layout.background, colorScheme === "dark" ? "17 25 24" : "244 242 236", path);
          assert.ok(layout.pageOverflow <= 1, `${path} page overflow: ${layout.pageOverflow}px`);
          assert.ok(layout.mainOverflow <= 1, `${path} main overflow: ${layout.mainOverflow}px`);
        }
      }, { viewport: { width, height: 900 }, colorScheme })
    );
  }
}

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

test("company logos try candidates in order and fall back to initials when they all miss", () =>
  inWorkspace(async (page, go) => {
    await mockApi(page, "/api/companies/list", async (route) => {
      const response = await route.fetch();
      const rows = await response.json();
      const template = rows[0];
      const extraRows = [
        { name: "Artlist", slug: "artlist", websiteUrl: null, domains: ["artlist.co", "artlist.io", "artlistparis.com"] },
        { name: "Port.io", slug: "port-io", websiteUrl: null, domains: [] },
        {
          name: "Retry Labs",
          slug: "retry-labs",
          websiteUrl: "https://www.missing-retry.example/",
          domains: ["missing-retry.example", "retry-labs.example"],
        },
      ].map((row) => ({ ...template, ...row, id: `company-${row.slug}` }));
      return route.fulfill({ response, json: [...rows, ...extraRows] });
    });

    const requestedHosts = [];
    const availableHosts = ["/lumenfold.com", "/artlist.io", "/port.io", "/retry-labs.example"];
    await page.route("https://img.logo.dev/**", async (route) => {
      const url = new URL(route.request().url());
      requestedHosts.push(url.pathname);
      assert.equal(url.searchParams.get("token"), "pk_fixture");
      assert.equal(url.searchParams.get("fallback"), "404");
      if (availableHosts.includes(url.pathname)) {
        await route.fulfill({
          contentType: "image/png",
          body: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lJ0AAAAASUVORK5CYII=",
            "base64",
          ),
        });
      } else {
        await route.fulfill({ status: 404 });
      }
    });

    const image = 'img[src^="https://img.logo.dev/lumenfold.com?"]';
    await go("/companies");
    const main = page.getByRole("main");
    await main.getByText("PQ", { exact: true }).waitFor();
    for (const host of availableHosts) {
      const selector = `img[src^="https://img.logo.dev${host}?"]`;
      await page.locator(selector).scrollIntoViewIfNeeded();
      await page.waitForFunction((selector) => document.querySelector(selector)?.naturalWidth > 0, selector);
    }
    assert.deepEqual(
      [...requestedHosts].sort(),
      [...availableHosts, "/missing-retry.example", "/pollenquay.com"].sort()
    );
    assert.ok(requestedHosts.indexOf("/missing-retry.example") < requestedHosts.indexOf("/retry-labs.example"));
    await main.getByRole("link", { name: "Logos provided by Logo.dev" }).waitFor();

    await main.getByRole("link", { name: "Lumenfold", exact: true }).click();
    await page.waitForURL("**/companies/lumenfold");
    await main.getByRole("heading", { level: 1, name: "Edit company name" }).waitFor();
    await page.waitForFunction((selector) => document.querySelector(selector)?.naturalWidth > 0, image);
    await main.getByRole("link", { name: "Logos provided by Logo.dev" }).waitFor();
  })
);

test("a company timeline links to its opportunity, where the full interaction row opens details", () =>
  inWorkspace(async (page, go) => {
    await go("/companies/lumenfold");
    await page.getByRole("link", { name: "Open Lumenfold Platform Engineer opportunity" }).click();
    await page.waitForURL("**/opportunities/lumenfold");
    // The URL changes before the lazy opportunity page replaces the company page, which has the same buttons.
    const main = page.getByRole("main");
    await main.getByRole("heading", { name: "Interaction timeline" }).waitFor();
    const button = main.getByRole("button", { name: /Phone Call/ });
    assert.equal(await button.getAttribute("aria-haspopup"), "dialog");
    // Click the row padding outside the button box and let Playwright verify that the stretched button receives it.
    await button.click({ position: { x: -4, y: 12 } });
    const selected = interactionDrawer(page).getByRole("button", { name: /Phone Call/ });
    await selected.waitFor();
    assert.equal(await selected.getAttribute("aria-current"), "true");
  })
);

test("an opportunity renders researched contacts whose company is a related record", () =>
  inWorkspace(async (page, go) => {
    const contact = {
      slug: "avery-example",
      name: "Avery Example",
      email: null,
      title: null,
      linkedinUrl: null,
      avatarUrl: null,
      company: { slug: "lumenfold", name: "Lumenfold" },
    };
    await page.route("**/api/opportunities/lumenfold/contacts", (route) =>
      route.fulfill({
        json: [
          { ...contact, research: { experience: null } },
          {
            ...contact,
            slug: "taylor-example",
            name: "Taylor Example",
            research: {
              experience: [{ company: "Pollen Quay", positions: [{ title: "Recruiter", dates: "Jan 2025 - Present" }] }],
            },
          },
        ],
      })
    );

    await go("/opportunities/lumenfold");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Contacts (2)" }).click();
    await main.getByRole("button", { name: "Taylor Example", exact: true }).click();
    const mismatch = page.getByRole("dialog", { name: "Company Mismatch Detected" });
    await mismatch.getByText("Pollen Quay", { exact: true }).waitFor();
    await mismatch.getByRole("button", { name: "Cancel" }).click();
    await waitForClosed(mismatch);

    await main.getByRole("button", { name: "Avery Example", exact: true }).click();
    await page.getByRole("dialog", { name: "Avery Example" }).getByText("Lumenfold", { exact: true }).waitFor();
  })
);

test("a person's experience shows company logos, never LinkedIn's, with initials when none load", () =>
  inWorkspace(async (page, go) => {
    const position = { title: "Recruiter", dates: "Jan 2025 - Present" };
    await page.route("**/api/opportunities/lumenfold/contacts", (route) =>
      route.fulfill({
        json: [
          {
            slug: "avery-example",
            name: "Avery Example",
            company: "Lumenfold",
            research: {
              experience: [
                { company: "Lumenfold", companyUrl: "https://www.linkedin.com/company/lumenfold", positions: [position] },
                { company: "Unknown Works", positions: [{ title: "Sourcer", dates: "Jan 2020 - Dec 2024" }] },
              ],
            },
          },
        ],
      })
    );
    const requested = [];
    await page.route("https://img.logo.dev/**", async (route) => {
      const { pathname } = new URL(route.request().url());
      requested.push(pathname);
      if (pathname !== "/name/Lumenfold") return route.fulfill({ status: 404 });
      await route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><circle cx="40" cy="40" r="36" fill="teal"/></svg>',
      });
    });

    await go("/opportunities/lumenfold");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Contacts (1)" }).click();
    await main.getByRole("button", { name: "Avery Example", exact: true }).click();
    const profile = page.getByRole("dialog", { name: "Avery Example" });
    await profile.locator('img[src^="https://img.logo.dev/name/Lumenfold?"]').waitFor();
    await profile.getByText("U", { exact: true }).waitFor();
    await profile.getByRole("link", { name: "Logos provided by Logo.dev" }).waitFor();
    assert.ok(!requested.some((path) => path.includes("linkedin")));
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  })
);

test("a failed page chunk has a loading state, preserves navigation, and can reload", () =>
  inWorkspace(async (page) => {
    let releaseChunk;
    const waiting = new Promise((resolve) => {
      releaseChunk = resolve;
    });
    await page.route("**/assets/opportunity-detail-page-*.js", async (route) => {
      await waiting;
      await route.abort();
    }, { times: 1 });

    const main = page.getByRole("main");
    try {
      await page.goto(`${fixture.origin}/opportunities/lumenfold`, { waitUntil: "commit" });
      await main.getByRole("heading", { name: "Workspace page" }).waitFor();
    } finally {
      releaseChunk();
    }
    const fallback = main.getByRole("heading", { name: "This page couldn’t open" });
    await fallback.waitFor();

    await page.getByRole("link", { name: "Opportunities", exact: true }).click();
    await main.getByRole("textbox", { name: "Search company or role" }).waitFor();
    await page.goBack();
    await fallback.waitFor();

    await main.getByRole("button", { name: "Reload page" }).click();
    await main.getByRole("heading", { name: "Lumenfold" }).waitFor();
  })
);

test("an empty focus query still allows inline interaction selection", () =>
  inWorkspace(async (page, go) => {
    const path = "/opportunities/lumenfold?interaction=";
    await go(path);
    const timelineEntry = page.getByRole("main").getByRole("button", { name: /Phone Call/ });
    await timelineEntry.click();
    const drawer = interactionDrawer(page);
    await drawer.waitFor();
    const selected = drawer.getByRole("button", { name: /Phone Call/ });
    assert.equal(await selected.getAttribute("aria-current"), "true");
    assert.ok(page.url().endsWith(path));
    await page.keyboard.press("Escape");
    await waitForClosed(page.locator("dialog"));
    assert.equal(await timelineEntry.evaluate((element) => document.activeElement === element), true);

    await timelineEntry.click();
    const initialHistoryLength = await page.evaluate(() => history.length);
    await drawer.getByRole("button", { name: "Fullscreen" }).click();
    await waitForClosed(page.locator("dialog"));
    assert.ok(page.url().endsWith(path));
    assert.equal(await page.evaluate(() => history.length), initialHistoryLength);
    assert.equal(await timelineEntry.evaluate((element) => document.activeElement === element), true);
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

test("Company closes its own timeline drawer and preserves the company URL and focus", () =>
  inWorkspace(async (page, go) => {
    for (const path of ["/companies/lumenfold", "/companies/company-lumenfold/?source=fixture#timeline"]) {
      await go(path);
      const opener = page.getByRole("main").getByRole("button", { name: /Phone Call/ });
      await opener.press("Enter");
      const drawer = interactionDrawer(page);
      const initialHistoryLength = await page.evaluate(() => history.length);
      await drawer.getByRole("button", { name: "Company", exact: true }).click();
      await waitForClosed(page.locator("dialog"));
      assert.ok(page.url().endsWith(path));
      assert.equal(await page.evaluate(() => history.length), initialHistoryLength);
      assert.equal(await opener.evaluate((element) => document.activeElement === element), true);
    }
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

test("timeline summary, follow-up link and delete are independent actions", () =>
  inWorkspace(async (page, go) => {
    const context = page.context();
    const bookingUrl = fixture.origin + "/synthetic-booking";
    const opportunityUrl = fixture.origin + "/api/opportunities/lumenfold";
    const deletedInteractions = [];
    let includeLatestFollowUp = false;
    await context.route(bookingUrl, (route) =>
      route.fulfill({ contentType: "text/html", body: "<main><h1>Synthetic booking destination</h1></main>" })
    );
    await page.route(fixture.origin + "/api/interactions/early-call", async (route) => {
      assert.equal(route.request().method(), "DELETE");
      deletedInteractions.push(new URL(route.request().url()).pathname);
      await route.fulfill({ status: 204 });
    });
    await page.route(opportunityUrl, async (route) => {
      const response = await route.fetch();
      const opportunity = await response.json();
      const call = opportunity.interactions.find(({ slug }) => slug === "early-call");
      call.date = "2026-01-09T16:00:00.000Z";
      call.followUp = includeLatestFollowUp ? "Select an interview time: " + bookingUrl : null;
      const interview = opportunity.interactions.find(({ slug }) => slug === "round-one");
      interview.followUp = "Review the interview feedback.";
      if (deletedInteractions.length) {
        opportunity.interactions = opportunity.interactions.filter(({ slug }) => slug !== "early-call");
      }
      await route.fulfill({ response, json: opportunity });
    });

    await go("/opportunities/lumenfold");
    const main = page.getByRole("main");
    const summary = main.getByRole("button", { name: /Phone Call/ });
    const callRow = main.getByRole("listitem").filter({ has: page.getByRole("button", { name: /Phone Call/ }) });
    const drawer = interactionDrawer(page);
    const nextAction = main.getByText("Next action", { exact: true });
    await callRow.waitFor();
    assert.equal(await nextAction.count(), 0);

    includeLatestFollowUp = true;
    await page.reload();
    await nextAction.waitFor();
    assert.equal(await main.getByText("Review the interview feedback.", { exact: true }).count(), 0);

    for (const key of ["Enter", "Space"]) {
      await summary.press(key);
      const selected = drawer.getByRole("button", { name: /Phone Call/ });
      await selected.waitFor();
      assert.equal(await selected.getAttribute("aria-current"), "true");
      await page.keyboard.press("Escape");
      await waitForClosed(drawer);
    }

    const booking = callRow.getByRole("link", { name: "Select a time" });
    assert.equal(await booking.getAttribute("href"), bookingUrl);
    const [destination] = await Promise.all([
      context.waitForEvent("page", { timeout: 6000 }),
      booking.click(),
    ]);
    await destination.getByRole("heading", { name: "Synthetic booking destination" }).waitFor();
    await destination.close();
    assert.equal(await drawer.count(), 0);
    assert.deepEqual(deletedInteractions, []);

    const deleteButton = callRow.getByRole("button", { name: "Delete interaction" });
    for (const confirm of [false, true]) {
      const confirmation = page.waitForEvent("dialog", { timeout: 6000 }).then(async (dialog) => {
        const message = dialog.message();
        await (confirm ? dialog.accept() : dialog.dismiss());
        assert.equal(message, "Delete this interaction?");
      });
      await Promise.all([confirmation, confirm ? deleteButton.click() : deleteButton.press("Enter")]);
      assert.equal(await drawer.count(), 0);
      if (!confirm) {
        assert.deepEqual(deletedInteractions, []);
        await callRow.waitFor();
      }
    }

    await waitForClosed(callRow);
    assert.deepEqual(deletedInteractions, ["/api/interactions/early-call"]);
    const survivingInterview = main.getByRole("button", { name: /Technical Interview/ });
    await survivingInterview.waitFor();
    await main.getByText("Review the interview feedback.", { exact: true }).waitFor();
    await page.reload();
    await survivingInterview.waitFor();
    assert.equal(await callRow.count(), 0);
  })
);

const expiredGmail = { configured: true, connected: false, needsReconnect: true, googleEmail: "me@gmail.test" };
const healthyGmail = { ...expiredGmail, connected: true, needsReconnect: false };
const consentPage = "https://accounts.google.test/consent";

/** Run with a Gmail status that the test can change through `gmail`. */
async function withGmail(status, run, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport, timezoneId: "UTC", locale: "en-US" });
  const gmail = { status, connect: { json: { authUrl: consentPage } }, connects: [] };
  try {
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.href === consentPage) return route.fulfill({ contentType: "text/html", body: "<h1>Google</h1>" });
      if (url.origin !== fixture.origin) return route.abort();
      if (url.pathname === "/api/gmail/status") return route.fulfill({ json: gmail.status });
      if (url.pathname === "/api/gmail/connect") {
        gmail.connects.push(route.request().postDataJSON());
        return route.fulfill(gmail.connect);
      }
      if (url.pathname === "/api/gmail/connect/complete") {
        gmail.status = healthyGmail;
        return route.fulfill({ json: healthyGmail });
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    await page.clock.setFixedTime(fixtureTime);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await run({ page, gmail, go: (path) => page.goto(fixture.origin + path) });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

const reconnectGmail = (page) => page.getByRole("banner").getByRole("button", { name: "Reconnect Gmail" });

test("an expired connection shows one Reconnect action that fits every width", async () => {
  for (const width of [1280, 768, 375, 320]) {
    await withGmail(
      expiredGmail,
      async ({ page, go }) => {
        await go("/companies");
        await reconnectGmail(page).waitFor();
        assert.equal(await reconnectGmail(page).count(), 1, `${width}`);
        assert.equal(await page.getByText("Gmail is disconnected").last().isVisible(), width < 768, `${width}`);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(overflow <= 0, `${width}px overflows by ${overflow}`);
      },
      { width, height: 800 }
    );
  }
});

test("nothing shows when Gmail works, was never connected, or is not configured", async () => {
  const never = { ...healthyGmail, connected: false, googleEmail: null };
  for (const status of [healthyGmail, never, { ...expiredGmail, configured: false }]) {
    await withGmail(status, async ({ page, go }) => {
      const loaded = page.waitForResponse("**/api/gmail/status");
      await go("/companies");
      await loaded;
      await page.getByRole("heading", { name: "Companies", level: 1 }).waitFor();
      assert.equal(await reconnectGmail(page).count(), 0);
      assert.equal(await page.getByText("Gmail is disconnected").count(), 0);
    });
  }
});

test("one click goes to Google, and returning finishes on the same page", () =>
  withGmail(expiredGmail, async ({ page, gmail, go }) => {
    await go("/companies?view=all");
    await reconnectGmail(page).click();
    await page.waitForURL(consentPage);
    assert.equal(gmail.connects.length, 1);
    assert.match(gmail.connects[0].returnTo, /^\/companies\?/);

    await go("/companies?gmailCode=code&gmailState=state");
    await page.getByRole("dialog", { name: "Gmail connected" }).getByText("Close", { exact: true }).click();
    await reconnectGmail(page).waitFor({ state: "detached" });
    assert.equal(new URL(page.url()).pathname, "/companies");
  }));

test("Back from Google leaves a usable button", () =>
  withGmail(expiredGmail, async ({ page, go }) => {
    await go("/companies");
    await reconnectGmail(page).click();
    await page.waitForURL(consentPage);
    await page.goBack();
    await reconnectGmail(page).click();
    await page.waitForURL(consentPage);
  }));

test("a cancelled or failed attempt explains itself and can be retried", () =>
  withGmail(expiredGmail, async ({ page, gmail, go }) => {
    await go("/companies?gmailError=access_denied");
    await page.getByRole("dialog", { name: "Gmail wasn't connected" }).getByRole("button", { name: "Not now" }).click();
    await page.locator("dialog").waitFor({ state: "detached" });

    gmail.connect = { status: 500, json: { message: "boom" } };
    await reconnectGmail(page).click();
    const failed = page.getByRole("dialog", { name: "Couldn't open Google" });
    await failed.waitFor();
    gmail.connect = { json: { authUrl: consentPage } };
    await failed.getByRole("button", { name: "Try again" }).click();
    await page.waitForURL(consentPage);
  }));

test("unsaved text on New Opportunity is not lost without asking", () =>
  withGmail(expiredGmail, async ({ page, gmail, go }) => {
    await go("/opportunities/new");
    const text = page.getByRole("textbox", { name: "Job post or recruiter message" });
    await text.fill("A pasted job post");
    page.once("dialog", (dialog) => dialog.dismiss());
    await reconnectGmail(page).click();
    assert.equal(await text.inputValue(), "A pasted job post");
    assert.equal(gmail.connects.length, 0);

    page.once("dialog", (dialog) => dialog.accept());
    await reconnectGmail(page).click();
    await page.waitForURL(consentPage);
  }));

test("Settings can remove an expired connection", () =>
  withGmail(expiredGmail, async ({ page, go }) => {
    await go("/settings");
    await page.getByRole("button", { name: "Disconnect" }).waitFor();
  }));

test("a Gmail request that finds the connection expired brings up the action", () =>
  withGmail(healthyGmail, async ({ page, gmail, go }) => {
    await page.route("**/api/gmail/opportunity-candidates**", (route) => {
      gmail.status = expiredGmail;
      return route.fulfill({ status: 401, json: { code: "GMAIL_RECONNECT_REQUIRED", message: "Expired" } });
    });
    await go("/opportunities/new");
    await page.getByRole("button", { name: "Search Gmail" }).click();
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await reconnectGmail(page).waitFor();
  }));

test("the Gmail notice animates in and out, and not at all with reduced motion", async () => {
  const check = (width, reducedMotion) =>
    withGmail(
      healthyGmail,
      async ({ page, gmail, go }) => {
        await page.emulateMedia({ reducedMotion });
        const refetched = () => page.waitForResponse("**/api/gmail/status");
        const loaded = refetched();
        await go("/companies");
        await loaded;
        await page.evaluate(() => {
          window.noticeTransitions = 0;
          document.querySelector("header").addEventListener("transitionrun", (event) => {
            if (event.target.matches(".ds-collapsible")) window.noticeTransitions += 1;
          });
        });
        const assertAnimated = async (label) => {
          if (reducedMotion === "no-preference") {
            await page.waitForFunction(() => window.noticeTransitions > 0);
            await page.waitForTimeout(300);
          } else {
            await page.waitForTimeout(300);
            assert.equal(await page.evaluate(() => window.noticeTransitions), 0, `${width} ${label}`);
          }
          await page.evaluate(() => (window.noticeTransitions = 0));
        };
        // Returning to the tab re-checks a status that is over 30 seconds old
        const returnToTab = async (status, minutes) => {
          gmail.status = status;
          await page.clock.setFixedTime(new Date(new Date(fixtureTime).getTime() + minutes * 60_000));
          const response = refetched();
          await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
          await response;
        };

        await returnToTab(expiredGmail, 1);
        await reconnectGmail(page).waitFor();
        await assertAnimated("in");

        await returnToTab(healthyGmail, 2);
        await reconnectGmail(page).waitFor({ state: "detached" });
        await assertAnimated("out");
      },
      { width, height: 800 }
    );
  await Promise.all([
    check(1280, "no-preference"),
    check(375, "no-preference"),
    check(1280, "reduce"),
    check(375, "reduce"),
  ]);
});
