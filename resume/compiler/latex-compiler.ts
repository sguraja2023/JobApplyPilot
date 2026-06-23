import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";

import PDFDocument from "pdfkit";

type CompileResult = {
  status: "compiled" | "fallback-pdf" | "failed";
  pdfPath?: string;
  logPath: string;
  tool?: string;
  message?: string;
};

function execFileAsync(command: string, args: string[], timeout = 60_000) {
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    execFile(command, args, { timeout }, (error, stdout, stderr) => {
      if (error) {
        reject(Object.assign(error, { stdout, stderr }));
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

async function fileExists(filePath: string) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function bundledLatexScriptPath() {
  const explicit = process.env.BUNDLED_LATEX_COMPILE_SCRIPT;
  const candidates = [
    explicit,
    path.join(
      process.env.HOME ?? "",
      ".codex",
      "plugins",
      "cache",
      "openai-bundled",
      "latex",
      "0.2.2",
      "scripts",
      "compile_latex.py"
    )
  ].filter((candidate): candidate is string => Boolean(candidate));

  for (const candidate of candidates) {
    if (await fileExists(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

async function tryBundledLatexCompiler(texPath: string, pdfPath: string, logPath: string): Promise<CompileResult | undefined> {
  const scriptPath = await bundledLatexScriptPath();
  if (!scriptPath) {
    return undefined;
  }

  try {
    const result = await execFileAsync(
      "python3",
      [scriptPath, texPath, "--output-directory", path.dirname(pdfPath), "--json"],
      180_000
    );
    const parsed = JSON.parse(result.stdout || "{}") as { pdfPath?: string; compiler?: string; log?: string };
    const compiledPath = parsed.pdfPath || path.join(path.dirname(pdfPath), `${path.basename(texPath, ".tex")}.pdf`);

    if (!(await fileExists(compiledPath))) {
      await fs.writeFile(logPath, result.stdout || result.stderr || "Bundled LaTeX compiler did not produce a PDF.", "utf8");
      return undefined;
    }

    if (compiledPath !== pdfPath) {
      await fs.rename(compiledPath, pdfPath).catch(async () => {
        await fs.copyFile(compiledPath, pdfPath);
      });
    }

    await fs.writeFile(logPath, result.stdout || parsed.log || "Compiled with bundled LaTeX helper.", "utf8");
    return { status: "compiled", pdfPath, logPath, tool: parsed.compiler ?? "bundled-latex" };
  } catch (error) {
    const failed = error as Error & { stdout?: string; stderr?: string };
    await fs.writeFile(logPath, `${failed.message}\n${failed.stdout ?? ""}\n${failed.stderr ?? ""}`, "utf8");
    return undefined;
  }
}

async function findLatexTool() {
  for (const command of ["latexmk", "pdflatex", "tectonic"]) {
    try {
      await execFileAsync("which", [command], 5_000);
      return command;
    } catch {
      // Try the next compiler.
    }
  }
  return undefined;
}

async function writeFallbackPdf(texPath: string, pdfPath: string, message: string) {
  const tex = await fs.readFile(texPath, "utf8");
  await fs.mkdir(path.dirname(pdfPath), { recursive: true });

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48 });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", async () => {
      try {
        await fs.writeFile(pdfPath, Buffer.concat(chunks));
        resolve();
      } catch (error) {
        reject(error);
      }
    });

    doc.fontSize(16).text("JobApplyPilot Review PDF", { underline: true });
    doc.moveDown();
    doc.fontSize(10).text(message);
    doc.moveDown();
    doc.font("Courier").fontSize(8).text(tex.slice(0, 18_000));
    doc.end();
  });
}

export async function compileLatexToPdf(texPath: string, pdfPath: string): Promise<CompileResult> {
  const outputDir = path.dirname(pdfPath);
  const logPath = path.join(outputDir, `${path.basename(texPath, ".tex")}.compile.log`);
  await fs.mkdir(outputDir, { recursive: true });

  const tool = await findLatexTool();
  if (!tool) {
    const bundledResult = await tryBundledLatexCompiler(texPath, pdfPath, logPath);
    if (bundledResult) {
      return bundledResult;
    }

    const message =
      "No LaTeX compiler was found. Install latexmk, pdflatex, or tectonic for real compilation.";
    await writeFallbackPdf(texPath, pdfPath, message);
    await fs.writeFile(logPath, message, "utf8");
    return { status: "fallback-pdf", pdfPath, logPath, message };
  }

  const argsByTool: Record<string, string[]> = {
    latexmk: ["-pdf", "-interaction=nonstopmode", "-halt-on-error", "-outdir=" + outputDir, texPath],
    pdflatex: ["-interaction=nonstopmode", "-halt-on-error", "-output-directory", outputDir, texPath],
    tectonic: ["--outdir", outputDir, texPath]
  };

  try {
    const result = await execFileAsync(tool, argsByTool[tool], 90_000);
    const compiledPath = path.join(outputDir, `${path.basename(texPath, ".tex")}.pdf`);

    if (compiledPath !== pdfPath) {
      await fs.rename(compiledPath, pdfPath).catch(async () => {
        await fs.copyFile(compiledPath, pdfPath);
      });
    }

    await fs.writeFile(logPath, `${result.stdout}\n${result.stderr}`, "utf8");
    return { status: "compiled", pdfPath, logPath, tool };
  } catch (error) {
    const failed = error as Error & { stdout?: string; stderr?: string };
    const message = `${failed.message}\n${failed.stdout ?? ""}\n${failed.stderr ?? ""}`;
    await fs.writeFile(logPath, message, "utf8");
    const bundledResult = await tryBundledLatexCompiler(texPath, pdfPath, logPath);
    if (bundledResult) {
      return bundledResult;
    }

    await writeFallbackPdf(texPath, pdfPath, "LaTeX compilation failed. Review the source below.");
    return { status: "failed", pdfPath, logPath, tool, message };
  }
}
