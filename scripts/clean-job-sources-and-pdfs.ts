/**
 * For each job folder under applications/: scrub Cover_letter.txt and Resume_ATS.txt for detector bait,
 * save changes, then regenerate compressed PDFs (deterministic parse, same filenames).
 *
 *   npx tsx scripts/clean-job-sources-and-pdfs.ts --nah-root "/path/to/nah"
 *   npx tsx scripts/clean-job-sources-and-pdfs.ts --applications-dir "/path/to/applications" --dry-run
 */

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";

import {
  sanitizeMultilineRaw,
  scrubInlineArtifacts,
} from "../src/lib/sanitize-export-text";
import { processApplicationFolder, type JobNorm } from "./batch-shared";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");

process.chdir(projectRoot);
dotenv.config({ path: path.join(projectRoot, ".env.local") });
dotenv.config({ path: path.join(projectRoot, ".env") });

function scrubFileBody(raw: string): string {
  return scrubInlineArtifacts(sanitizeMultilineRaw(raw));
}

function parseCli() {
  let nahRoot = "";
  let applicationsDir = "";
  let dryRun = false;

  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (a === "--nah-root" && process.argv[i + 1]) {
      nahRoot = process.argv[++i];
      continue;
    }
    if (a === "--applications-dir" && process.argv[i + 1]) {
      applicationsDir = process.argv[++i];
      continue;
    }
  }

  return { nahRoot, applicationsDir, dryRun };
}

async function main() {
  const { nahRoot, applicationsDir, dryRun } = parseCli();

  const appsAbs = applicationsDir
    ? path.resolve(process.cwd(), applicationsDir)
    : nahRoot
      ? path.resolve(process.cwd(), nahRoot, "applications")
      : "";

  if (!appsAbs) {
    console.error("Pass --nah-root DIR or --applications-dir DIR");
    process.exit(1);
  }

  const entries = await fs.readdir(appsAbs, { withFileTypes: true });
  const dirs = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  let txtPatched = 0;
  let pdfFolders = 0;

  for (const name of dirs) {
    const folderAbs = path.join(appsAbs, name);

    for (const fname of ["Cover_letter.txt", "Resume_ATS.txt"]) {
      const fp = path.join(folderAbs, fname);
      try {
        const raw = await fs.readFile(fp, "utf8");
        const cleaned = scrubFileBody(raw);
        if (cleaned !== raw) {
          txtPatched++;
          console.log((dryRun ? "[dry-run] would rewrite " : "Rewrote ") + fp);
          if (!dryRun) await fs.writeFile(fp, cleaned, "utf8");
        }
      } catch {
        /* skip missing */
      }
    }

    const metaPath = path.join(folderAbs, "meta.json");
    let norm: JobNorm = {
      resume_txt: "Resume_ATS.txt",
      cover_txt: "Cover_letter.txt",
    };
    try {
      const meta = JSON.parse(await fs.readFile(metaPath, "utf8")) as {
        company?: string;
        role_title?: string;
      };
      norm = {
        ...norm,
        company: meta.company ?? "",
        role: meta.role_title ?? "",
      };
    } catch {
      /* optional */
    }

    const result = await processApplicationFolder({
      folderAbs,
      norm,
      useAi: false,
      dryRun,
    });

    if (result.status === "processed") {
      pdfFolders++;
    }
  }

  console.log("\nSummary");
  console.log("  Application folders: " + String(dirs.length));
  console.log("  .txt files cleaned: " + String(txtPatched));
  console.log("  Folders with PDF refresh: " + String(pdfFolders));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
