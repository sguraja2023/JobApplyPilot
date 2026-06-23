import fs from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { resolveGeneratedPath } from "@backend/storage/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

const contentTypes: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".tex": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".log": "text/plain; charset=utf-8"
};

export async function GET(_request: Request, context: RouteContext) {
  const params = await context.params;
  const filePath = resolveGeneratedPath(params.path);
  const file = await fs.readFile(filePath);
  const contentType = contentTypes[path.extname(filePath).toLowerCase()] ?? "application/octet-stream";

  return new NextResponse(file, {
    headers: {
      "content-type": contentType,
      "cache-control": "no-store"
    }
  });
}
