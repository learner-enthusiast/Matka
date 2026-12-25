import ts from "typescript-eslint";
import { builtinModules } from "node:module";

export default [
  {
    ignores: [
      "**/dist/**",
      "**/coverage/**",
      "**/.next/**",
      "**/.expo/**",
      "**/target/**",
      "**/src-tauri/gen/**",
      "**/next-env.d.ts",
      "**/.turbo/**",
    ],
  },
  ...ts.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: ["**/*.{ts,tsx}"],
  })),
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unsafe-type-assertion": "error",
    },
  },
  {
    files: ["packages/db/test/**/*.ts"],
    rules: {
      "@typescript-eslint/no-unsafe-type-assertion": "off",
    },
  },
  {
    files: [
      "apps/{desktop,web,mobile}/**/*.{ts,tsx}",
      "packages/{welcome,design-tokens}/src/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            ...builtinModules,
            "@matka/logger",
            "@matka/services",
            "@matka/trpc/server",
            "@matka/db",
          ],
          patterns: ["node:*", "@matka/server/*"],
        },
      ],
    },
  },
];
