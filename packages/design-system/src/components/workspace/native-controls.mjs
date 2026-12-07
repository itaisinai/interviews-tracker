export function mountDesignSystemControls(root) {
  const tags = { input: "input", badge: "span", status: "div" };
  for (const template of root.querySelectorAll("template[data-ds-control]")) {
    const control = template.dataset.dsControl;
    const element = root.createElement(tags[control]);
    for (const { name, value } of template.attributes) {
      element.setAttribute(name, value);
    }
    if (control === "status") element.setAttribute("role", "status");
    if (control !== "input") element.append(template.content.cloneNode(true));
    template.replaceWith(element);
  }
}

export function updateDesignSystemTone(element, text, tone) {
  element.textContent = text;
  element.dataset.tone = tone;
}

export function createDesignSystemFieldRow(root, { label, value, missingText }) {
  const row = root.createElement("div");
  row.className = "field-row";
  row.dataset.missing = String(!value);

  const status = root.createElement("span");
  status.className = "status";
  status.setAttribute("aria-hidden", "true");
  status.textContent = value ? "✓" : "–";

  const caption = root.createElement("span");
  caption.className = "label";
  caption.textContent = label ?? "";

  const text = root.createElement("span");
  text.className = "value";
  text.dir = "auto";
  text.textContent = value || missingText;

  row.append(status, caption, text);
  return row;
}
