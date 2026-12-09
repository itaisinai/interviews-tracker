import tsParser from "@typescript-eslint/parser";
import simpleImportSort from "eslint-plugin-simple-import-sort";

import designSystemOwnership from "./scripts/design-system-lint-rule.mjs";

const noAppStyleMutation = [
  {
    selector: "AssignmentExpression > MemberExpression.left[property.name='className']",
    message: "Set a design-system variant instead of assigning a class.",
  },
  {
    selector: "MemberExpression[property.name=/^(style|classList)$/]",
    message: "Use a design-system component or variant to control presentation.",
  },
  {
    selector: "CallExpression[callee.property.name='setAttribute'][arguments.0.value=/^(class|style)$/]",
    message: "Use a design-system component or variant to control presentation.",
  },
];

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/coverage/**",
      "**/.yarn/**",
      "**/*.min.js",
      "**/storybook-static/**",
      "**/.storybook/**",
    ],
  },
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.jsx"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
      },
    },
    plugins: {
      "simple-import-sort": simpleImportSort,
    },
    rules: {
      "simple-import-sort/imports": [
        "error",
        {
          groups: [
            // Side effect imports (e.g., import "./polyfills")
            ["^\\u0000"],
            // React and React-related packages first
            ["^react$", "^react-dom$", "^react-"],
            // Other external packages (including lucide-react, etc.)
            ["^@?\\w"],
            // @interviews-tracker packages
            ["^@interviews-tracker/"],
            // Parent imports (../) - both regular and type imports
            ["^\\.\\.(?!/?$)", "^\\.\\./?$"],
            // Sibling imports (./) - both regular and type imports
            ["^\\./(?=.*/)(?!/?$)", "^\\.(?!/?$)", "^\\./?$"],
            // Style imports
            ["^.+\\.s?css$"],
          ],
        },
      ],
      "simple-import-sort/exports": "error",
      "@typescript-eslint/consistent-type-imports": "off",
    },
  },
  {
    files: ["apps/web/src/**/*.{js,jsx,mjs,ts,tsx}", "apps/linkedin-extension/src/**/*.{js,mjs}"],
    ignores: ["**/*.{stories,test,spec}.*", "apps/linkedin-extension/src/design-system.js"],
    plugins: { "design-system": { rules: { ownership: designSystemOwnership } } },
    rules: {
      "design-system/ownership": "error",
      "no-restricted-syntax": [
        "error",
        ...noAppStyleMutation,
        {
          selector: "JSXAttribute[name.name=/^(class|className|.*ClassName|style|sx|css)$/]",
          message: "Style through a design-system component, layout, or variant.",
        },
        {
          selector:
            ":matches(JSXOpeningElement, JSXSelfClosingElement)[name.name=/^(a|button|input|select|textarea|dialog|details|summary|style)$/]",
          message: "Use the design-system component for this element.",
        },
        {
          selector: "JSXAttribute[name.name='role']:matches([value.value='button'], [value.expression.value='button'])",
          message: "Use a design-system button.",
        },
        {
          selector:
            "CallExpression[callee.property.name='createElement'][arguments.0.value=/^(a|button|input|select|textarea|dialog|details|summary|style)$/]",
          message: "Create this element through the design system.",
        },
        {
          selector:
            "ImportExpression[source.value=/\\.(css|scss|sass|less|styl)$/]:not([source.value=/^@interviews-tracker\\/design-system\\//])",
          message: "Import styles from the design system.",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!@interviews-tracker/design-system/).*\\.(css|scss|sass|less|styl)(?:[?#].*)?$",
              message: "Import styles from the design system.",
            },
            {
              regex: "^(styled-components|@emotion/(react|styled|css)|@vanilla-extract/css)(/|$)",
              message: "Keep styling implementations inside the design system.",
            },
          ],
        },
      ],
    },
  },
];
