import { NextResponse } from "next/server";
import { z } from "zod";

import { startApplicationAutomation } from "@automation/application-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const startSchema = z
  .object({
    dryRun: z.boolean().optional()
  })
  .default({});

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = startSchema.parse(await request.json().catch(() => ({})));
  try {
    const run = await startApplicationAutomation(id, body);
    return NextResponse.json({ run });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const run = (error as { run?: unknown }).run;
    return NextResponse.json({ error: message, run }, { status: 500 });
  }
}
