import { readdir, readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";

const stylesheet = /\.(css|scss|sass|less|styl)$/i;
const extensionStyles = resolve("apps/linkedin-extension/src/design-system.css");
const rawControl = /<(a|button|input|select|textarea|dialog|style)(?=[\s/>])/i;
const styleAttribute = /\s(?:class|style)\s*=/i;
const stylesheetLink = /<link\b(?=[^>]*\brel\s*=\s*(?:"stylesheet"|'stylesheet'|stylesheet\b))[^>]*>/gi;
const extensionStyleLink = /\bhref\s*=\s*["']\.\/design-system\.css["']/i;
const errors = [];

for (const folder of ["apps/web/src", "apps/web/public", "apps/linkedin-extension/src"]) {
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = resolve(entry.parentPath ?? entry.path, entry.name);
    if (stylesheet.test(path) && path !== extensionStyles) {
      errors.push(`${relative(".", path)} contains app-owned CSS. Move it into the design system.`);
    }
  }
}

const popup = "apps/linkedin-extension/src/popup.html";
for (const path of ["apps/web/index.html", popup]) {
  const html = await readFile(path, "utf8");
  if (styleAttribute.test(html) || rawControl.test(html)) {
    errors.push(`${path} contains local styling or a raw interactive element. Use a design-system component.`);
  }
  for (const [link] of html.matchAll(stylesheetLink)) {
    if (path !== popup || !extensionStyleLink.test(link)) {
      errors.push(`${path} loads a stylesheet outside the design system.`);
    }
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
}
