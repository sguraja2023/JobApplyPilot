import fs from "node:fs/promises";
import path from "node:path";

import slugify from "slugify";

export const projectRoot = process.cwd();
export const generatedRoot = path.join(projectRoot, "generated");

export async function ensureGeneratedDirectories() {
  await fs.mkdir(path.join(generatedRoot, "documents"), { recursive: true });
  await fs.mkdir(path.join(generatedRoot, "screenshots"), { recursive: true });
  await fs.mkdir(path.join(generatedRoot, "logs"), { recursive: true });
}

export function safeFileToken(value: string | null | undefined, fallback: string) {
  const cleaned = slugify(value || fallback, {
    lower: false,
    strict: true,
    replacement: "_",
    trim: true
  });

  return cleaned || fallback;
}

export function buildDocumentBasename(companyName: string, targetRole: string | null | undefined) {
  const company = safeFileToken(companyName, "Company");
  const role = safeFileToken(targetRole, "Target_Role");
  return `Santosh_Mrunal_Rao_Guraja_${company}_${role}`;
}

export function toGeneratedRelative(filePath: string) {
  const relative = path.relative(generatedRoot, filePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("File is outside the generated directory");
  }
  return relative.split(path.sep).join("/");
}

export function toGeneratedFileUrl(filePath: string) {
  return `/api/files/${toGeneratedRelative(filePath)
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

export function resolveGeneratedPath(parts: string[]) {
  const candidate = path.join(generatedRoot, ...parts);
  const relative = path.relative(generatedRoot, candidate);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Refusing to read outside generated directory");
  }
  return candidate;
}
