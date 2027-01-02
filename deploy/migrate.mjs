// Applies new migrations from /migrations. deploy.sh runs it in the new server
// image. It keeps the same record as `pnpm db:migrate`.
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(
  realpathSync("/app/node_modules/@matka/db") + "/package.json",
);
const { Client } = require("pg");
const { drizzle } = require("drizzle-orm/node-postgres");
const { migrate } = require("drizzle-orm/node-postgres/migrator");

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 15_000,
});
await client.connect();
try {
  await migrate(drizzle(client), { migrationsFolder: "/migrations" });
  const { rows } = await client.query(
    "SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations",
  );
  console.log(`Migrations applied in total: ${String(rows[0].count)}`);
} finally {
  await client.end();
}
