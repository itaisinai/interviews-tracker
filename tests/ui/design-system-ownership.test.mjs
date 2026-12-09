import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { ESLint } from "eslint";

const eslint = new ESLint();
const appFile = "apps/web/src/guard-example.tsx";

const lintCases = [
  {
    name: "raw router links even when their imports are renamed or qualified",
    source: `
import * as Router from "react-router-dom";
import { Link as RouteLink } from "react-router-dom";
const Alias = RouteLink;
<><RouteLink to="/" /><Router.NavLink to="/" /><Alias to="/" /></>;
`,
    messages: ["routerLink", "routerLink", "routerLink"],
  },
  {
    name: "named React createElement calls and style props in React element props",
    source: `
import { createElement, createElement as make } from "react";
make("button", null);
createElement("a", { href: "/" });
make(Button, { style: { color: "red" } });
`,
    messages: ["nativeElement", "nativeElement", "styling"],
    extension: true,
  },
  {
    name: "inline and locally reused JSX spread styling",
    source: `
const className = "local";
const base = { className } as const;
const reused = { ...base, "aria-label": "Example" } satisfies object;
const alias = reused;
<><Button {...alias} /><Button {...{ ["style"]: { color: "red" } }} />
<Button {...(active && { style: {} })} /></>;
`,
    messages: ["styling", "styling", "styling"],
  },
  {
    name: "native controls, disclosure and existing direct styling checks",
    source: '<><button className="local" /><span role={"button"} /><details><summary>More</summary></details></>;',
    messages: ["restrictedSyntax", "restrictedSyntax", "restrictedSyntax", "restrictedSyntax", "restrictedSyntax"],
  },
  {
    name: "router adapters, shared disclosure, safe spreads and unrelated named bindings",
    source: `
import { createElement as make } from "react";
import { Link } from "react-router-dom";

import { Button, DisclosurePanel, TextLink } from "@interviews-tracker/design-system";
const defaults = { title: "Example", disabled: false };
const props = { ...defaults, onClick: save };
<TextLink as={Link} to="/" {...props} />;
<Button {...(pending ? { disabled: true } : props)} />;
<DisclosurePanel title="More">Details</DisclosurePanel>;
make(Button, props);
function local(Link, make, props) {
  return <Link {...props}>{make("button", null)}</Link>;
}
`,
    messages: [],
  },
  {
    name: "read-only extraction using LinkedIn-owned classes",
    source: 'const job = document.querySelector(".linkedin-owned");\njob.className.toLowerCase();',
    messages: [],
    extension: true,
  },
];

for (const { name, source, messages, extension } of lintCases) {
  test(`the configured lint guard handles ${name}`, async () => {
    const filePath = extension ? "apps/linkedin-extension/src/guard-example.js" : appFile;
    const [result] = await eslint.lintText(source, { filePath });
    assert.deepEqual(result.messages.map(({ messageId }) => messageId), messages, JSON.stringify(result.messages));
  });
}

test("test and Storybook fixtures keep local render controls", async () => {
  for (const filePath of ["apps/web/src/guard-example.stories.tsx", "apps/web/src/guard-example.test.tsx"]) {
    const [result] = await eslint.lintText('<button style={{ color: "red" }} />;', { filePath });
    assert.deepEqual(result.messages, []);
  }
});

const assetScript = resolve("scripts/check-design-system-assets.mjs");
const validPopup = '<link href="./design-system.css" rel="stylesheet"><template data-ds-button data-variant="ghost" />';

test("the installed asset guard checks all deployed HTML and the popup design-system asset", () => {
  const project = mkdtempSync(join(tmpdir(), "design-system-ownership-"));
  try {
    for (const folder of ["apps/web/src", "apps/web/public/help", "apps/linkedin-extension/src", "apps/linkedin-extension/fixtures"]) {
      mkdirSync(join(project, folder), { recursive: true });
    }
    const extra = "apps/web/public/help/extra.html";
    const popup = "apps/linkedin-extension/src/popup.html";
    const write = (path, content) => writeFileSync(join(project, path), content);
    const run = () => execFileSync(process.execPath, [assetScript], { cwd: project, encoding: "utf8", stdio: "pipe" });
    write("apps/web/index.html", "<main>Home</main>");
    write("apps/linkedin-extension/fixtures/example.html", '<button class="linkedin">Fixture</button>');
    write("apps/linkedin-extension/src/design-system.css", ".ds-button {}");
    write(extra, '<main><!-- <button class="ignored"> --><p title="class=example">Help</p></main>');
    write(popup, validPopup);
    assert.doesNotThrow(run);

    for (const [badHtml, diagnostic] of [
      ['<div class="app-style">Help</div>', /extra\.html contains local styling/],
      ["<details><summary>Help</summary></details>", /extra\.html contains local styling or a raw interactive element/],
      ['<link href="/feature.css" rel="stylesheet">', /extra\.html loads a stylesheet outside the design system/],
    ]) {
      write(extra, badHtml);
      assert.throws(run, diagnostic);
    }

    write(extra, "<main>Help</main>");
    write(popup, '<!-- <link rel="stylesheet" href="./design-system.css"> --><template data-ds-button />');
    assert.throws(run, /popup\.html must load .\/design-system\.css exactly once/);
    write(popup, validPopup.replace('data-variant="ghost"', 'data-variant="unowned"'));
    assert.throws(run, /popup\.html uses unknown design-system button variant "unowned"/);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
