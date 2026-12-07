import { readdir, readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";

const stylesheet = /\.(css|scss|sass|less|styl)$/i;
const extensionStyles = resolve("apps/linkedin-extension/src/design-system.css");
const popup = resolve("apps/linkedin-extension/src/popup.html");
const rawControl = /^(a|button|input|select|textarea|dialog|details|summary|style)$/;
const nativeButtonVariants = new Set(["primary", "secondary", "ghost"]);
const errors = [];
const htmlPaths = new Set([resolve("apps/web/index.html"), popup]);

for (const folder of ["apps/web/src", "apps/web/public", "apps/linkedin-extension/src"]) {
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = resolve(entry.parentPath ?? entry.path, entry.name);
    if (/\.(?:html|htm)$/i.test(path)) htmlPaths.add(path);
    if (stylesheet.test(path) && path !== extensionStyles) {
      errors.push(`${relative(".", path)} contains app-owned CSS. Move it into the design system.`);
    }
  }
}

for (const path of htmlPaths) {
  const html = await readFile(path, "utf8");
  const filename = relative(".", path);
  let popupStylesheets = 0;
  for (const [, scriptAttributes, tag, attributes] of html.matchAll(
    /<!--[\s\S]*?-->|<script(?=[\s/>])((?:"[^"]*"|'[^']*'|[^'">])*)>[\s\S]*?<\/script\s*>|<([a-z][\w-]*)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^'">])*)>/gi,
  )) {
    if (!tag && scriptAttributes === undefined) continue;
    const name = tag?.toLowerCase() ?? "script";
    const props = new Map();
    for (const [, key, quoted, singleQuoted, unquoted] of (attributes ?? scriptAttributes).matchAll(
      /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>\x60=]+)))?/g,
    )) {
      props.set(key.toLowerCase(), quoted ?? singleQuoted ?? unquoted ?? "");
    }
    if (props.has("class") || props.has("style") || props.get("role")?.toLowerCase() === "button" || rawControl.test(name)) {
      errors.push(`${filename} contains local styling or a raw interactive element. Use a design-system component.`);
    }
    if (name === "link" && props.get("rel")?.toLowerCase().split(/\s+/).includes("stylesheet")) {
      if (path === popup && props.get("href") === "./design-system.css") {
        popupStylesheets += 1;
      } else {
        errors.push(`${filename} loads a stylesheet outside the design system.`);
      }
    }
    if (path === popup && name === "template" && props.has("data-ds-button") && props.has("data-variant")) {
      const variant = props.get("data-variant");
      if (!nativeButtonVariants.has(variant)) {
        errors.push(`${filename} uses unknown design-system button variant "${variant}".`);
      }
    }
  }
  if (path === popup && popupStylesheets !== 1) {
    errors.push(`${filename} must load ./design-system.css exactly once.`);
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
}
