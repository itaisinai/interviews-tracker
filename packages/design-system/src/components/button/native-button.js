// Same button variants for native browser surfaces that have no React runtime.
const presentationAttributes = new Set(["data-ds-button", "data-variant", "data-size"]);

export function mountDesignSystemButtons(root) {
  root.querySelectorAll("template[data-ds-button]").forEach((template) => {
    const button = root.createElement("button");
    button.type = "button";
    button.className = "ds-button";
    button.dataset.variant = template.dataset.variant ?? "secondary";
    if (template.dataset.size === "icon") button.dataset.size = "icon";

    for (const { name, value } of template.attributes) {
      if (!presentationAttributes.has(name)) button.setAttribute(name, value);
    }

    button.append(template.content.cloneNode(true));
    template.replaceWith(button);
  });
}
