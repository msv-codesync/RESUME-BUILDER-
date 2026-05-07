/**
 * Batch-export compressed resume & cover-letter PDFs from an Excel manifest.
 *
 * Expected spreadsheet columns (headers are matched case-insensitively):
 * - folder | folder_path | path | subfolder | company_folder → folder under --base (or absolute path)
 * - company → optional, used for output naming when combined with role
 * - role | job_title → optional, passed to cover-letter AI context + output naming
 * - applicant_name → optional signature hint before resume is parsed
 * - resume_txt | resume_file → optional filename (default: resume.txt)
 * - cover_txt | cover_file | cover_letter_txt → optional filename (default: cover_letter.txt)
 * - resume_pdf | cover_pdf → optional explicit output filenames inside the folder
 *
 * Output naming when resume_pdf / cover_pdf are blank:
 * - If both company and role/job_title exist → `{role}_{company}_resume.pdf` / `{role}_{company}_cover_letter.pdf`
 * - Else → same basename as the source .txt file with `.pdf`
 *
 * Usage (from project root):
 *   npx tsx scripts/batch-from-excel.ts --excel ./applications.xlsx --base "/path/to/storage"
 *   npx tsx scripts/batch-from-excel.ts --excel ./applications.xlsx --base "/path" --sheet Sheet1 --dry-run
 *   npx tsx scripts/batch-from-excel.ts --excel ./applications.xlsx --base "/path" --no-ai
 */

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import * as XLSX from "xlsx";

import { parseCoverLetterWithAi, parseResumeWithAi } from "../src/lib/ai-parse";
import { parseCoverLetterHeuristic } from "../src/lib/heuristic-cover-letter";
import { parseResumeHeuristic } from "../src/lib/heuristic-resume";
import {
  coverLetterDataToPdfBuffer,
  resumeDataToPdfBuffer,
} from "../src/lib/pdf-export";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");

process.chdir(projectRoot);
dotenv.config({ path: path.join(projectRoot, ".env.local") });
dotenv.config({ path: path.join(projectRoot, ".env") });

type Norm = Record<string, string>;

function printUsage() {
  console.log(`Usage:
  npx tsx scripts/batch-from-excel.ts --excel <file.xlsx> [--base <rootDir>] [--sheet <name>] [--dry-run] [--no-ai]

Notes:
  - Paths in Excel can be absolute or relative to --base (defaults to current working directory after chdir to repo root).
  - Loads OPENAI_API_KEY from .env.local when present unless --no-ai is passed.
`);
}

function normalizeRow(row: Record<string, unknown>): Norm {
  const out: Norm = {};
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

function parseCli(argv: string[]) {
  const opts: {
    excel?: string;
    base?: string;
    sheet?: string;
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
      console.error(`Missing value for --${flag}`);
      opts.help = true;
      break;
    }
    i++;
    if (flag === "excel") opts.excel = next;
    else if (flag === "base") opts.base = next;
    else if (flag === "sheet") opts.sheet = next;
  }

  return opts;
}

function folderCell(row: Norm) {
  return (
    row.folder ||
    row.folder_path ||
    row.path ||
    row.subfolder ||
    row.company_folder ||
    ""
  );
}

function slugPart(value: string | undefined, max = 72) {
  if (!value) return "";
  const cleaned = value.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_");
  return cleaned.slice(0, max);
}

function resolveFolder(baseAbs: string, cell: string) {
  const trimmed = cell.trim();
  if (!trimmed) return "";
  if (path.isAbsolute(trimmed)) return path.normalize(trimmed);
  return path.resolve(baseAbs, trimmed);
}

async function pickReadableFile(
  folderAbs: string,
  preferredName: string,
  fallbacks: string[],
) {
  const candidates = [preferredName, ...fallbacks];
  for (const name of candidates) {
    const target = path.join(folderAbs, name);
    try {
      await fs.access(target);
      return target;
    } catch {
      continue;
    }
  }
  return null;
}

function resumePdfName(row: Norm, resumeTxtPath: string) {
  if (row.resume_pdf) return row.resume_pdf;
  const company = slugPart(row.company);
  const role = slugPart(row.role || row.job_title);
  if (company && role) return `${role}_${company}_resume.pdf`;
  const base = path.basename(resumeTxtPath, path.extname(resumeTxtPath));
  return `${base}.pdf`;
}

function coverPdfName(row: Norm, coverTxtPath: string) {
  if (row.cover_pdf) return row.cover_pdf;
  const company = slugPart(row.company);
  const role = slugPart(row.role || row.job_title);
  if (company && role) return `${role}_${company}_cover_letter.pdf`;
  const base = path.basename(coverTxtPath, path.extname(coverTxtPath));
  return `${base}.pdf`;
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

  let processed = 0;
  let skipped = 0;
  const failures: Array<{ row: number; reason: string }> = [];

  const useAi = !opts.noAi;

  for (let idx = 0; idx < rows.length; idx++) {
    const rowNumber = idx + 2; // header row assumed row 1 in spreadsheet UI
    const norm = normalizeRow(rows[idx] ?? {});
    const folderRaw = folderCell(norm);

    if (!folderRaw) {
      skipped++;
      continue;
    }

    const folderAbs = resolveFolder(baseAbs, folderRaw);

    try {
      await fs.access(folderAbs);
    } catch {
      failures.push({
        row: rowNumber,
        reason: `Folder missing or unreadable: ${folderAbs}`,
      });
      continue;
    }

    const resumePreferred =
      norm.resume_txt || norm.resume_file || norm.resume || "resume.txt";
    const coverPreferred =
      norm.cover_txt ||
      norm.cover_file ||
      norm.cover_letter_txt ||
      norm.cover_letter ||
      "cover_letter.txt";

    const resumePath = await pickReadableFile(folderAbs, resumePreferred, [
      "cv.txt",
      "resume_cv.txt",
    ]);
    const coverPath = await pickReadableFile(folderAbs, coverPreferred, [
      "cover.txt",
      "letter.txt",
    ]);

    if (!resumePath && !coverPath) {
      failures.push({
        row: rowNumber,
        reason: `No resume/cover text found in ${folderAbs}`,
      });
      continue;
    }

    let applicantHint = norm.applicant_name || norm.name || "";
    let resumeData = null;

    console.log(`Row ${rowNumber}: ${folderAbs}`);

    if (resumePath) {
      const rawResume = await fs.readFile(resumePath, "utf8");
      resumeData = useAi
        ? await parseResumeWithAi(rawResume)
        : parseResumeHeuristic(rawResume);
      applicantHint = applicantHint || resumeData.fullName;
      const pdfName = resumePdfName(norm, resumePath);
      const pdfAbs = path.join(folderAbs, pdfName);
      const pdfBytes = await resumeDataToPdfBuffer(resumeData);

      if (opts.dryRun) {
        console.log(`  • Would write resume PDF → ${pdfAbs}`);
      } else {
        await fs.writeFile(pdfAbs, pdfBytes);
        console.log(`  • Wrote resume PDF → ${pdfAbs}`);
      }
    } else {
      console.log("  • Skipped resume (file not found)");
    }

    if (coverPath) {
      const rawCover = await fs.readFile(coverPath, "utf8");
      const letterData = useAi
        ? await parseCoverLetterWithAi(rawCover, {
            applicantName: applicantHint || undefined,
            jobTitle: norm.role || norm.job_title,
            company: norm.company,
          })
        : parseCoverLetterHeuristic(rawCover, applicantHint || undefined);

      const pdfName = coverPdfName(norm, coverPath);
      const pdfAbs = path.join(folderAbs, pdfName);
      const pdfBytes = await coverLetterDataToPdfBuffer(letterData);

      if (opts.dryRun) {
        console.log(`  • Would write cover PDF → ${pdfAbs}`);
      } else {
        await fs.writeFile(pdfAbs, pdfBytes);
        console.log(`  • Wrote cover PDF → ${pdfAbs}`);
      }
    } else {
      console.log("  • Skipped cover letter (file not found)");
    }

    processed++;
  }

  console.log("\nSummary");
  console.log(`  Rows processed: ${processed}`);
  console.log(`  Rows skipped (blank folder cell): ${skipped}`);
  console.log(`  Rows failed: ${failures.length}`);
  if (failures.length) {
    for (const failure of failures) {
      console.log(`    Row ${failure.row}: ${failure.reason}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
