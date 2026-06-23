import { NextResponse } from "next/server";
import { z } from "zod";

import { saveManualJobDescription } from "@backend/workflows/extract-jd";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const manualJdSchema = z.object({
  rawText: z.string().min(50)
});

export async function PUT(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = manualJdSchema.parse(await request.json());
  const description = await saveManualJobDescription(id, body.rawText);
  return NextResponse.json({ description });
}
