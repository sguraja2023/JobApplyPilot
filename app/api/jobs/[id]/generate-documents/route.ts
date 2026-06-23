import { NextResponse } from "next/server";

import { generateDocumentsForJob } from "@backend/workflows/generate-documents";
import { toJobDto } from "@backend/workflows/job-dto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const job = await generateDocumentsForJob(id);
  return NextResponse.json({ job: toJobDto(job) });
}
