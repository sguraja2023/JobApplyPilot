import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@backend/db/prisma";
import { toJobDto } from "@backend/workflows/job-dto";
import { importJobsFromText } from "@backend/workflows/import-jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const importSchema = z.object({
  input: z.string().min(1)
});

export async function GET() {
  const jobs = await prisma.job.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      jobDescription: true,
      generatedDocuments: {
        orderBy: { createdAt: "desc" }
      },
      applicationRuns: {
        orderBy: { startedAt: "desc" },
        take: 1
      }
    }
  });

  return NextResponse.json({ jobs: jobs.map(toJobDto) });
}

export async function POST(request: Request) {
  const body = importSchema.parse(await request.json());
  const jobs = await importJobsFromText(body.input);

  const hydrated = await prisma.job.findMany({
    where: { id: { in: jobs.map((job) => job.id) } },
    include: {
      jobDescription: true,
      generatedDocuments: true,
      applicationRuns: {
        orderBy: { startedAt: "desc" },
        take: 1
      }
    }
  });

  return NextResponse.json({ jobs: hydrated.map(toJobDto) }, { status: 201 });
}
