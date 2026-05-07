/**
 * Batch-export compressed resume & cover-letter PDFs from an Excel manifest.
 * Processes **one folder at a time** (sequential) so you can follow progress in the terminal
 * or via `--progress-log` while Finder previews update folder-by-folder.
 *
 * Expected spreadsheet columns (headers matched case-insensitively):
 * - folder | folder_path | path | subfolder | company_folder → under --base (or absolute)
 * - company, role | job_title, applicant_name | name
 * - resume_txt | resume_file (default resume.txt)
 * - cover_txt | cover_file | cover_letter_txt (default cover_letter.txt)
 * - resume_pdf | cover_pdf → explicit output names
 *
 * Usage:
 *   npx tsx scripts/batch-from-excel.ts --excel ./applications.xlsx --base "/path/to/storage"
 *   npx tsx scripts/batch-from-excel.ts --excel ./applications.xlsx --base "/path" --delay-ms 750 --progress-log ./progress.ndjson
 */

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import * as XLSX from "xlsx";

import {
  appendProgressLine,
  folderCell,
  processApplicationFolder,
  sleep,
  type JobNorm,
} from "./batch-shared";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");

process.chdir(projectRoot);
dotenv.config({ path: path.join(projectRoot, ".env.local") });
dotenv.config({ path: path.join(projectRoot, ".env") });

function normalizeRow(row: Record<string, unknown>): JobNorm {
  const out: JobNorm = {};
  for (const [rawKey, rawVal] of Object.entries(row)) {
    const key = rawKey
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/[^a-z0-9_]/g, "");
    if (!key) continue;
    if (rawVal === null || rawVal === undefined) continue;
    const val = String(rawVal).trim();
    if (!val) continue;
    out[key] = val;
  }
  return out;
}

function printUsage() {
  console.log(
    [
      "Usage:",
      "  npx tsx scripts/batch-from-excel.ts --excel MANIFEST.xlsx (--base ROOT_DIR) (--sheet SHEET_NAME)",
      "      (--dry-run) (--no-ai) (--delay-ms MS) (--progress-log PROGRESS.ndjson)",
      "",
      "Sequential mode:",
      "  - Each spreadsheet row's folder is handled completely before the next begins.",
      "  - Optional delay pauses between folders so you can watch Finder updates.",
      "  - Progress log appends one JSON object per finished folder (tail -f friendly).",
    ].join("\n"),
  );
}

function parseCli(argv: string[]) {
  const opts: {
    excel?: string;
    base?: string;
    sheet?: string;
    dryRun?: boolean;
    noAi?: boolean;
    help?: boolean;
    delayMs?: number;
    progressLog?: string;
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
    if (flag === "excel") opts.excel = next;
    else if (flag === "base") opts.base = next;
    else if (flag === "sheet") opts.sheet = next;
    else if (flag === "delay-ms") opts.delayMs = Math.max(0, Number(next) || 0);
    else if (flag === "progress-log")
      opts.progressLog = path.resolve(process.cwd(), next);
    else {
      console.error("Unknown flag --" + flag);
      opts.help = true;
      break;
    }
  }

  return opts;
}

function resolveFolder(baseAbs: string, cell: string) {
  const trimmed = cell.trim();
  if (!trimmed) return "";
  if (path.isAbsolute(trimmed)) return path.normalize(trimmed);
  return path.resolve(baseAbs, trimmed);
}

async function main() {
  const opts = parseCli(process.argv);
  if (opts.help || !opts.excel) {
    printUsage();
    process.exit(opts.help ? 0 : 1);
  }

  const excelPath = path.resolve(process.cwd(), opts.excel);
  const baseAbs = path.resolve(process.cwd(), opts.base ?? ".");

  await fs.access(excelPath);

  const workbook = XLSX.readFile(excelPath);
  let sheetName = workbook.SheetNames[0];
  if (opts.sheet) {
    if (workbook.SheetNames.includes(opts.sheet)) {
      sheetName = opts.sheet;
    } else {
      console.warn(
        `Sheet "${opts.sheet}" not found; falling back to "${sheetName}".`,
      );
    }
  }

  if (!sheetName) {
    throw new Error("Workbook has no sheets.");
  }

  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  });

  const totalWithFolder = rows.reduce((acc, raw) => {
    const norm = normalizeRow(raw ?? {});
    return acc + (folderCell(norm) ? 1 : 0);
  }, 0);

  let processed = 0;
  let skipped = 0;
  let nthFolder = 0;
  const failures: Array<{ row: number; reason: string }> = [];

  const useAi = !opts.noAi;
  const delayMs = opts.delayMs ?? 0;

  console.log(
    "\nStarting sequential batch: " +
      String(totalWithFolder) +
      " folders from spreadsheet (" +
      String(rows.length) +
      " rows).\n",
  );

  for (let idx = 0; idx < rows.length; idx++) {
    const rowNumber = idx + 2;
    const norm = normalizeRow(rows[idx] ?? {});
    const folderRaw = folderCell(norm);

    if (!folderRaw) {
      skipped++;
      continue;
    }

    nthFolder++;
    const folderAbs = resolveFolder(baseAbs, folderRaw);

    console.log("\n" + "=".repeat(74));
    console.log(
      " Job " +
        String(nthFolder) +
        "/" +
        String(totalWithFolder) +
        " | spreadsheet row " +
        String(rowNumber),
    );
    console.log(" Folder: " + folderAbs);
    console.log("=".repeat(74) + "\n");

    try {
      await fs.access(folderAbs);
    } catch {
      failures.push({
        row: rowNumber,
        reason: `Folder missing or unreadable: ${folderAbs}`,
      });
      console.error("  [FAIL] " + (failures[failures.length - 1]?.reason ?? ""));
      continue;
    }

    const result = await processApplicationFolder({
      folderAbs,
      norm,
      useAi,
      dryRun: Boolean(opts.dryRun),
    });

    if (result.status === "no_text_files") {
      failures.push({
        row: rowNumber,
        reason: `No resume/cover text found in ${folderAbs}`,
      });
      console.error("  [FAIL] No Resume/Cover .txt files matched in this folder.");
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
        nth: nthFolder,
        total: totalWithFolder,
        spreadsheetRow: rowNumber,
        folder: folderAbs,
        resumePdf: result.resumePdf ?? null,
        coverPdf: result.coverPdf ?? null,
        dryRun: Boolean(opts.dryRun),
      });
    }

    if (delayMs > 0 && nthFolder < totalWithFolder) {
      console.log("  ... pausing " + String(delayMs) + "ms before next folder ...");
      await sleep(delayMs);
    }
  }

  console.log("\n" + "=".repeat(74));
  console.log("Summary");
  console.log("  Folders completed this run: " + String(processed));
  console.log("  Rows skipped (blank folder cell): " + String(skipped));
  console.log("  Rows failed: " + String(failures.length));
  if (failures.length) {
    for (const failure of failures) {
      console.log("    Row " + String(failure.row) + ": " + failure.reason);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
