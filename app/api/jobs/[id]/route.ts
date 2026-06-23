import { NextResponse } from "next/server";

import { prisma } from "@backend/db/prisma";
import { toJobDto } from "@backend/workflows/job-dto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const job = await prisma.job.findUniqueOrThrow({
    where: { id },
    include: {
      jobDescription: true,
      generatedDocuments: {
        orderBy: { createdAt: "desc" }
      },
      applicationRuns: {
        orderBy: { startedAt: "desc" },
        take: 5,
        include: {
          formQuestions: true,
          formAnswers: true
        }
      },
      auditLogs: {
        orderBy: { createdAt: "desc" },
        take: 100
      }
    }
  });

  return NextResponse.json({ job: toJobDto(job) });
}
