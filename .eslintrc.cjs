// eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-unused-vars
const path = require("path");

module.exports = {
  env: {
    browser: true,
    es2021: true,
  },
  settings: {
    react: {
      version: "detect",
    },
    tailwindcss: {
      // абсолютный путь — плагин резолвит tailwindcss от директории конфига
      config: path.join(__dirname, "tailwind.config.js"),
    },
  },
  plugins: [
    "react",
    "@typescript-eslint",
    "unused-imports",
    "react-hooks",
    "react-refresh",
  ],
  extends: [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
    "plugin:react/recommended",
    "plugin:react-hooks/recommended",
    "plugin:prettier/recommended",
    "plugin:tailwindcss/recommended",
  ],
  overrides: [
    {
      env: {
        node: true,
      },
      files: [".eslintrc.{js,cjs}"],
      parserOptions: {
        sourceType: "script",
      },
    },
    {
      env: {
        node: true,
      },
      files: ["server/**/*.ts"],
      rules: {
        // сервер не использует Tailwind — правила плагина не применяются
        "tailwindcss/classnames-order": "off",
        "tailwindcss/enforces-shorthand": "off",
        "tailwindcss/migration-from-tailwind-2": "off",
        "tailwindcss/no-arbitrary-value": "off",
        "tailwindcss/no-contradicting-classname": "off",
        "tailwindcss/no-custom-classname": "off",
        "tailwindcss/no-unnecessary-whitespace": "off",
      },
    },
  ],
  parser: "@typescript-eslint/parser",
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
  },
  ignorePatterns: [
    "node_modules/",
    "dist/",
    "server-dist/",
    "build/",
    "prettier.config.cjs",
    "tailwind.config.js",
    "postcss.config.js",
    "scripts/",
    "**/gen/*",
  ],
  rules: {
    "prettier/prettier": "error",
    "react/react-in-jsx-scope": "off",
    "react/prop-types": 0,
    "react/no-unescaped-entities": 0,
    "@typescript-eslint/no-non-null-asserted-optional-chain": "off",
    "no-empty-pattern": "off",
    "unused-imports/no-unused-imports": "error",
    "jsx-a11y/alt-text": 0,
    "@typescript-eslint/no-explicit-any": "warn",
    "react-refresh/only-export-components": "warn",
    "tailwindcss/no-custom-classname": "warn",
  },
};
