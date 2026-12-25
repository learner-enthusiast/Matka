import type { Family } from "../family.ts";
import { api } from "./api.ts";
import { delivery } from "./delivery.ts";
import { protocol } from "./protocol.ts";
import { state } from "./state.ts";
import { storage } from "./storage.ts";
import { webFamily } from "./web.ts";

export const families: readonly Family[] = [
  ...[protocol, state, storage, api, delivery, webFamily],
];
