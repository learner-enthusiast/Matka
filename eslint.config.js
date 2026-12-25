import ts from "typescript-eslint";
import { builtinModules } from "node:module";

// Backend layers, outermost first. See docs/backend-architecture.md.
const layer = (files, patterns, paths = []) => ({
  files,
  rules: { "no-restricted-imports": ["error", { paths, patterns }] },
});
const transport = ["hono", "hono/*", "@hono/*", "@trpc/*", "@matka/trpc/*"];
const database = ["drizzle-orm", "drizzle-orm/*", "@matka/db/*", "pg"];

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
    files: [
      "packages/{db,logger,trpc}/test/**/*.ts",
      "apps/server/test/**/*.ts",
      "scripts/agent-probe/{lab,test}/**/*.ts",
    ],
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
            "@matka/core",
            "@matka/logger",
            "@matka/services",
            "@matka/services/auth",
            "@matka/trpc/server",
            "@matka/db",
          ],
          patterns: ["node:*", "@matka/server/*"],
        },
      ],
    },
  },
  {
    files: ["apps/cli/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["@matka/*", "!@matka/protocol"] },
      ],
    },
  },
  layer(
    ["packages/{protocol,core}/src/**/*.ts"],
    ["node:*", "@matka/*", ...transport, ...database],
    [...builtinModules],
  ),
  layer(
    ["packages/logger/src/**/*.ts"],
    ["@matka/*", ...transport, ...database],
  ),
  layer(
    ["packages/db/src/**/*.ts"],
    ["@matka/*", "@clerk/*", "winston", "morgan", ...transport],
  ),
  layer(
    ["packages/services/src/**/*.ts"],
    ["@clerk/*", "winston", "morgan", ...transport, ...database],
    [{ name: "@matka/db", importNames: ["schema"], message: "Use a model." }],
  ),
  layer(
    ["packages/trpc/src/**/*.ts"],
    ["hono", "hono/*", "@hono/*", "@matka/db", "winston", ...database],
  ),
  // Only the composition files connect the server to the database.
  layer(
    ["apps/server/src/{controllers,routes,middleware,utils}/**/*.ts"],
    ["@matka/db", "@clerk/*", "winston", ...database],
  ),
];
