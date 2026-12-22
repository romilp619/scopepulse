/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";
import type * as actions from "../actions.js";
import type * as findings from "../findings.js";
import type * as http from "../http.js";
import type * as scans from "../scans.js";
import type * as seed from "../seed.js";
import type * as targets from "../targets.js";

declare const fullApi: ApiFromModules<{
  actions: typeof actions;
  findings: typeof findings;
  http: typeof http;
  scans: typeof scans;
  seed: typeof seed;
  targets: typeof targets;
}>;

export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;
