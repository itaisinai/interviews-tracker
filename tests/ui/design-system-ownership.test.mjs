import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const appRoot = "apps/web/src";
const nativeControls = new Set(["button", "input", "textarea", "select"]);

function inspectMarkup(path, source) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const violations = [];

  function mark(node, reason) {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
    violations.push(`${path}:${line + 1} ${reason}`);
  }

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(file);
      if (nativeControls.has(tag) || tag === "style") mark(node, tag);

      for (const attr of node.attributes.properties) {
        if (!ts.isJsxAttribute(attr)) continue;
        const name = attr.name.getText(file);
        if (name === "className" || name === "style") mark(attr, name);
        const value = attr.initializer;
        const role = value && ts.isJsxExpression(value) ? value.expression : value;
        if (name === "role" && role && ts.isStringLiteral(role) && role.text === "button") {
          mark(attr, "role=button");
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(file);
  return violations;
}

test("the ownership check detects local control markup and styling", () => {
  assert.deepEqual(
    inspectMarkup(
      "example.tsx",
      '<section style={{ color: "red" }}><button className="local" /><span role={"button"} /><Button variant="ghost" /></section>',
    ),
    [
      "example.tsx:1 style",
      "example.tsx:1 button",
      "example.tsx:1 className",
      "example.tsx:1 role=button",
    ],
  );
});

test("live web screens delegate controls and styling to the design system", () => {
  const violations = readdirSync(appRoot, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !/\.(stories|test)\./.test(entry.name))
    .flatMap((entry) => {
      const path = join(entry.parentPath, entry.name);
      if (entry.name.endsWith(".css")) return [path];
      if (!entry.name.endsWith(".tsx")) return [];
      return inspectMarkup(path, readFileSync(path, "utf8"));
    });

  assert.equal(violations.join("\n"), "");
});
