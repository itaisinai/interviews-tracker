const routerPackages = new Set(["react-router", "react-router-dom"]);
const routerLinks = new Set(["Link", "NavLink"]);
const nativeElements = /^(a|button|input|select|textarea|dialog|details|summary|style)$/;
const styleProp = /^(class|className|.*ClassName|style|sx|css)$/;

function bindingDefinition(source, node) {
  for (let scope = source.getScope(node); scope; scope = scope.upper) {
    const binding = scope.set.get(node.name);
    if (binding) return binding.defs[0];
  }
}

function propertyName(node) {
  const key = node.key ?? node.property;
  return !node.computed && (key.type === "Identifier" || key.type === "JSXIdentifier") ? key.name : key.value;
}

function constantInitializer(definition) {
  if (definition?.type === "Variable" && definition.parent.kind === "const" &&
    definition.node.id.type === "Identifier") {
    return definition.node.init;
  }
}

function importBinding(source, node, visited = new Set()) {
  if (!node || visited.has(node)) return;
  visited.add(node);
  if (node.type === "Identifier" || node.type === "JSXIdentifier") {
    const binding = bindingDefinition(source, node);
    if (binding?.type !== "ImportBinding") {
      return importBinding(source, constantInitializer(binding), visited);
    }
    const specifier = binding.node;
    return {
      packageName: binding.parent.source.value,
      exportName: specifier.imported?.name ?? specifier.imported?.value,
      namespace: specifier.type === "ImportNamespaceSpecifier",
      defaultImport: specifier.type === "ImportDefaultSpecifier",
    };
  }
  if (node.type === "JSXMemberExpression" || node.type === "MemberExpression") {
    const base = importBinding(source, node.object, visited);
    if (base?.namespace || (base?.packageName === "react" && base.defaultImport)) {
      return { packageName: base.packageName, exportName: propertyName(node) };
    }
  }
}

function spreadStyling(source, node, visited = new Set()) {
  if (!node || visited.has(node)) return;
  visited.add(node);
  switch (node.type) {
    case "ObjectExpression":
      for (const prop of node.properties) {
        if (prop.type === "SpreadElement") {
          const name = spreadStyling(source, prop.argument, visited);
          if (name) return name;
        } else {
          const name = propertyName(prop);
          if (styleProp.test(name)) return name;
        }
      }
      return;
    case "Identifier":
      return spreadStyling(source, constantInitializer(bindingDefinition(source, node)), visited);
    case "ConditionalExpression":
      return spreadStyling(source, node.consequent, visited) ?? spreadStyling(source, node.alternate, visited);
    case "LogicalExpression":
      return spreadStyling(source, node.right, visited) ??
        (node.operator !== "&&" ? spreadStyling(source, node.left, visited) : undefined);
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "TSNonNullExpression":
    case "TSTypeAssertion":
      return spreadStyling(source, node.expression, visited);
  }
}

export default {
  meta: {
    schema: [],
    messages: {
      routerLink: "Render router links through a design-system link.",
      nativeElement: "Create this element through the design system.",
      styling: "Style through a design-system component, layout, or variant. Found {{name}} in supplied props.",
    },
  },
  create(context) {
    const source = context.sourceCode;

    function checkRouterLink(node, tag) {
      const binding = importBinding(source, tag);
      if (routerPackages.has(binding?.packageName) && routerLinks.has(binding.exportName)) {
        context.report({ node, messageId: "routerLink" });
      }
    }

    function checkProps(node, props) {
      const name = spreadStyling(source, props);
      if (name) context.report({ node, messageId: "styling", data: { name } });
    }

    return {
      JSXOpeningElement(node) {
        checkRouterLink(node, node.name);
      },
      JSXSpreadAttribute(node) {
        checkProps(node, node.argument);
      },
      CallExpression(node) {
        const binding = importBinding(source, node.callee);
        if (binding?.packageName !== "react" || binding.exportName !== "createElement") return;
        const [tag, props] = node.arguments;
        if (!tag) return;
        checkRouterLink(node, tag);
        if (tag.type === "Literal" && nativeElements.test(tag.value) &&
          !(node.callee.type === "MemberExpression" && !node.callee.computed)) {
          // Uncomputed member calls, including document.createElement, use the existing syntax rule.
          context.report({ node, messageId: "nativeElement" });
        }
        checkProps(node, props);
      },
    };
  },
};
