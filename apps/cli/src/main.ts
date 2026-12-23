#!/usr/bin/env node
import metadata from "../package.json" with { type: "json" };
import { run } from "./run.ts";
const result = run(process.argv.slice(2), metadata.version);
process.exitCode = result.code;
if (result.code) console.error(result.message);
else console.log(result.message);
