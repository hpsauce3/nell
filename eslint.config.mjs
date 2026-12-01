// Shared lint config for Node packages/services. apps/web and apps/mobile use their own.
import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "apps/web/**", "apps/mobile/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
