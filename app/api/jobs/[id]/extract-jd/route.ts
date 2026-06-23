import { NextResponse } from "next/server";

import { extractAndStoreJobDescription } from "@backend/workflows/extract-jd";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const description = await extractAndStoreJobDescription(id);
  return NextResponse.json({ description });
}
