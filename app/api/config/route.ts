import { connection } from "next/server";
import { publicRuntimeConfig } from "@/lib/env";
import { currentRunMode, partnerStatuses } from "@/lib/partners";

export async function GET() {
  await connection();
  return Response.json({
    ...publicRuntimeConfig(),
    mode: currentRunMode(),
    partners: partnerStatuses(),
  });
}
