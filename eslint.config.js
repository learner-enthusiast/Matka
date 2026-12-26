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
      "packages/{adapters,client,db,logger,queue,trpc}/test/**/*.ts",
      "packages/client/src/testing.ts",
      "apps/{cli,server,worker}/test/**/*.{ts,tsx}",
      "apps/web/**/*.test.tsx",
      "apps/mobile/test/**/*.{ts,tsx}",
      "scripts/agent-probe/{lab,test}/**/*.ts",
      "scripts/gate/**/*.ts",
    ],
    rules: {
      "@typescript-eslint/no-unsafe-type-assertion": "off",
    },
  },
  {
    files: [
      "apps/{desktop,web,mobile}/**/*.{ts,tsx}",
      "packages/{welcome,design-tokens,client}/src/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            ...builtinModules,
            "@matka/adapters",
            "@matka/core",
            "@matka/core/tracking",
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
        {
          paths: [
            { name: "@matka/core", message: "Use @matka/core/tracking." },
          ],
          patterns: [
            "@matka/*",
            ...["!@matka/protocol", "!@matka/adapters", "!@matka/core"],
          ],
        },
      ],
    },
  },
  layer(
    ["packages/protocol/src/**/*.ts"],
    ["node:*", "@matka/*", ...transport, ...database],
    [...builtinModules],
  ),
  layer(
    ["packages/{core,adapters}/src/**/*.ts"],
    [
      ...["node:*", "@matka/*", "!@matka/protocol"],
      ...[...transport, ...database],
    ],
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
  // Carries batches. It neither stores nor judges them.
  layer(
    ["packages/queue/src/**/*.ts"],
    [
      "@matka/*",
      "!@matka/protocol",
      "@clerk/*",
      "winston",
      ...transport,
      ...database,
    ],
  ),
  layer(
    ["apps/worker/src/**/*.ts"],
    [
      "@matka/server/*",
      "@clerk/*",
      "winston",
      "bullmq",
      "ioredis",
      ...transport,
      ...database,
    ],
  ),
  // Tools translate. Rules and data belong to the services.
  layer(
    ["packages/mcp/src/**/*.ts"],
    ["@matka/db", "@matka/logger", "@clerk/*", "hono", "hono/*", ...database],
  ),
  // Only the composition files connect the server to the database.
  layer(
    ["apps/server/src/{controllers,routes,middleware,utils}/**/*.ts"],
    ["@matka/db", "@clerk/*", "winston", ...database],
  ),
];
