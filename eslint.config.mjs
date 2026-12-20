import tseslint from "typescript-eslint";

export default [
  { ignores: ["scratch/**", ".next/**"] },
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", caughtErrors: "none" }],
      "@typescript-eslint/no-require-imports": "warn",
      "no-empty": ["error", { allowEmptyCatch: true }],
      "prefer-const": "warn",
      "no-control-regex": "warn",
      "no-useless-escape": "warn"
    }
  }
];
