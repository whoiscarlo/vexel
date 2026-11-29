import tseslint from "typescript-eslint";

// Checks the house style rules a linter can see. Arrow functions only: a
// `function` declaration is an error (see ~/.claude/rules/typescript/arrow-functions.md).
export default tseslint.config(...tseslint.configs.recommended, {
  files: ["src/**/*.{ts,tsx}"],
  rules: {
    "func-style": ["error", "expression"],
    "@typescript-eslint/no-explicit-any": "error",
    "no-console": "error",
    "id-length": ["error", { min: 2, exceptions: ["_"] }],
  },
});
