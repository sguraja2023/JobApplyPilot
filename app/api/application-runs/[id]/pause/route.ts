import { NextResponse } from "next/server";

import { pauseApplicationRun } from "@automation/application-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const run = await pauseApplicationRun(id);
  return NextResponse.json({ run });
}
