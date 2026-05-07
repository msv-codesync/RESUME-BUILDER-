/**
 * Walk each job folder under applications/ one at a time (sequential): read resume/cover .txt,
 * emit compressed PDFs into the same folder, optional pause and NDJSON progress for tracking.
 *
 * Usage:
 *   npx tsx scripts/batch-walk-applications.ts --nah-root "/path/to/nah"
 *   npx tsx scripts/batch-walk-applications.ts --nah-root "/path/to/nah" --delay-ms 1000 --progress-log ./walk-progress.ndjson
 *   npx tsx scripts/batch-walk-applications.ts --applications-dir "/path/to/nah/applications" --no-ai
 */

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";

import {
  appendProgressLine,
  processApplicationFolder,
  sleep,
  type JobNorm,
} from "./batch-shared";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");

process.chdir(projectRoot);
dotenv.config({ path: path.join(projectRoot, ".env.local") });
dotenv.config({ path: path.join(projectRoot, ".env") });

function printUsage() {
  console.log(
    [
      "Usage:",
      "  npx tsx scripts/batch-walk-applications.ts --nah-root PATH_TO_FOLDER_CONTAINING_APPLICATIONS",
      "      (--applications-dir ABSOLUTE_OR_RELATIVE_PATH) (--delay-ms MS) (--progress-log FILE.ndjson)",
      "      (--resume-file Resume_ATS.txt) (--cover-file Cover_letter.txt)",
      "      (--dry-run) (--no-ai)",
      "",
      "Default scan: PATH/applications/",
      "Or pass --applications-dir pointing directly at the applications directory.",
    ].join("\n"),
  );
}

function parseCli(argv: string[]) {
  const opts: {
    nahRoot?: string;
    applicationsDir?: string;
    delayMs?: number;
    progressLog?: string;
    resumeFile?: string;
    coverFile?: string;
    dryRun?: boolean;
    noAi?: boolean;
    help?: boolean;
  } = {};

  for (let i = 2; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--dry-run") {
      opts.dryRun = true;
      continue;
    }
    if (token === "--no-ai") {
      opts.noAi = true;
      continue;
    }
    if (token === "--help" || token === "-h") {
      opts.help = true;
      continue;
    }
    if (!token.startsWith("--")) continue;
    const flag = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      console.error("Missing value for --" + flag);
      opts.help = true;
      break;
    }
    i++;
    if (flag === "nah-root") opts.nahRoot = next;
    else if (flag === "applications-dir") opts.applicationsDir = next;
    else if (flag === "delay-ms") opts.delayMs = Math.max(0, Number(next) || 0);
    else if (flag === "progress-log")
      opts.progressLog = path.resolve(process.cwd(), next);
    else if (flag === "resume-file") opts.resumeFile = next;
    else if (flag === "cover-file") opts.coverFile = next;
    else {
      console.error("Unknown flag --" + flag);
      opts.help = true;
      break;
    }
  }

  return opts;
}

async function main() {
  const opts = parseCli(process.argv);
  if (opts.help) {
    printUsage();
    process.exit(0);
  }

  let appsAbs: string;
  if (opts.applicationsDir) {
    appsAbs = path.resolve(process.cwd(), opts.applicationsDir);
  } else if (opts.nahRoot) {
    appsAbs = path.resolve(process.cwd(), opts.nahRoot, "applications");
  } else {
    printUsage();
    process.exit(1);
    return;
  }

  const resumeTxt = opts.resumeFile ?? "Resume_ATS.txt";
  const coverTxt = opts.coverFile ?? "Cover_letter.txt";
  const delayMs = opts.delayMs ?? 0;
  const useAi = !opts.noAi;

  const entries = await fs.readdir(appsAbs, { withFileTypes: true });
  const dirs = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const total = dirs.length;

  console.log(
    "\nWalking " +
      String(total) +
      " folders sequentially under:\n  " +
      appsAbs +
      "\n  resume: " +
      resumeTxt +
      "\n  cover: " +
      coverTxt +
      "\n",
  );

  let processed = 0;
  const failures: Array<{ folder: string; reason: string }> = [];

  for (let i = 0; i < dirs.length; i++) {
    const name = dirs[i];
    const folderAbs = path.join(appsAbs, name);

    console.log("\n" + "=".repeat(74));
    console.log(" Job " + String(i + 1) + "/" + String(total));
    console.log(" Folder: " + folderAbs);
    console.log("=".repeat(74) + "\n");

    const metaPath = path.join(folderAbs, "meta.json");
    let norm: JobNorm = {
      resume_txt: resumeTxt,
      cover_txt: coverTxt,
    };

    try {
      const rawMeta = await fs.readFile(metaPath, "utf8");
      const meta = JSON.parse(rawMeta) as {
        company?: string;
        role_title?: string;
      };
      norm = {
        ...norm,
        company: meta.company ?? "",
        role: meta.role_title ?? "",
      };
    } catch {
      /* optional meta */
    }

    const result = await processApplicationFolder({
      folderAbs,
      norm,
      useAi,
      dryRun: Boolean(opts.dryRun),
    });

    if (result.status === "no_text_files") {
      failures.push({
        folder: name,
        reason: "No resume/cover text matched",
      });
      console.error("  [FAIL] No matching .txt files in folder.");
      continue;
    }

    const verb = opts.dryRun ? "Would write" : "Wrote";

    if (result.hadResume && result.resumePdf) {
      console.log("  - " + verb + " resume PDF -> " + result.resumePdf);
    } else {
      console.log("  - Skipped resume (file not found)");
    }

    if (result.hadCover && result.coverPdf) {
      console.log("  - " + verb + " cover PDF -> " + result.coverPdf);
    } else {
      console.log("  - Skipped cover letter (file not found)");
    }

    processed++;

    if (opts.progressLog) {
      await appendProgressLine(opts.progressLog, {
        ts: new Date().toISOString(),
        nth: i + 1,
        total,
        folder: folderAbs,
        slug: name,
        resumePdf: result.resumePdf ?? null,
        coverPdf: result.coverPdf ?? null,
        dryRun: Boolean(opts.dryRun),
      });
    }

    if (delayMs > 0 && i + 1 < total) {
      console.log("  ... pausing " + String(delayMs) + "ms before next folder ...");
      await sleep(delayMs);
    }
  }

  console.log("\n" + "=".repeat(74));
  console.log("Summary");
  console.log("  Folders processed (had >= 1 txt): " + String(processed));
  console.log("  Folders skipped / failed: " + String(failures.length));
  if (failures.length) {
    for (const f of failures) {
      console.log("    " + f.folder + ": " + f.reason);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
