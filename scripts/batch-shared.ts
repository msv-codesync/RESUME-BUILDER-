import fs from "node:fs/promises";
import path from "node:path";

import { parseCoverLetterWithAi, parseResumeWithAi } from "../src/lib/ai-parse";
import { parseCoverLetterHeuristic } from "../src/lib/heuristic-cover-letter";
import { parseResumeHeuristic } from "../src/lib/heuristic-resume";
import {
  coverLetterDataToPdfBuffer,
  resumeDataToPdfBuffer,
} from "../src/lib/pdf-export";

export type JobNorm = Record<string, string>;

export function folderCell(row: JobNorm) {
  return (
    row.folder ||
    row.folder_path ||
    row.path ||
    row.subfolder ||
    row.company_folder ||
    ""
  );
}

export function slugPart(value: string | undefined, max = 72) {
  if (!value) return "";
  const cleaned = value.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_");
  return cleaned.slice(0, max);
}

export async function pickReadableFile(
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

export function resumePdfName(row: JobNorm, resumeTxtPath: string) {
  if (row.resume_pdf) return row.resume_pdf;
  const company = slugPart(row.company);
  const role = slugPart(row.role || row.job_title);
  if (company && role) return `${role}_${company}_resume.pdf`;
  const base = path.basename(resumeTxtPath, path.extname(resumeTxtPath));
  return `${base}.pdf`;
}

export function coverPdfName(row: JobNorm, coverTxtPath: string) {
  if (row.cover_pdf) return row.cover_pdf;
  const company = slugPart(row.company);
  const role = slugPart(row.role || row.job_title);
  if (company && role) return `${role}_${company}_cover_letter.pdf`;
  const base = path.basename(coverTxtPath, path.extname(coverTxtPath));
  return `${base}.pdf`;
}

export type FolderProcessResult =
  | {
      status: "processed";
      resumePdf?: string;
      coverPdf?: string;
      hadResume: boolean;
      hadCover: boolean;
    }
  | {
      status: "no_text_files";
    };

export async function processApplicationFolder(options: {
  folderAbs: string;
  norm: JobNorm;
  useAi: boolean;
  dryRun: boolean;
  resumeFallbacks?: string[];
  coverFallbacks?: string[];
}): Promise<FolderProcessResult> {
  const {
    folderAbs,
    norm,
    useAi,
    dryRun,
    resumeFallbacks = ["cv.txt", "resume_cv.txt"],
    coverFallbacks = ["cover.txt", "letter.txt"],
  } = options;

  const resumePreferred =
    norm.resume_txt || norm.resume_file || norm.resume || "resume.txt";
  const coverPreferred =
    norm.cover_txt ||
    norm.cover_file ||
    norm.cover_letter_txt ||
    norm.cover_letter ||
    "cover_letter.txt";

  const resumePath = await pickReadableFile(
    folderAbs,
    resumePreferred,
    resumeFallbacks,
  );
  const coverPath = await pickReadableFile(
    folderAbs,
    coverPreferred,
    coverFallbacks,
  );

  if (!resumePath && !coverPath) {
    return { status: "no_text_files" };
  }

  const hadResume = Boolean(resumePath);
  const hadCover = Boolean(coverPath);

  let applicantHint = norm.applicant_name || norm.name || "";

  let resumePdf: string | undefined;
  let coverPdf: string | undefined;

  if (resumePath) {
    const rawResume = await fs.readFile(resumePath, "utf8");
    const resumeData = useAi
      ? await parseResumeWithAi(rawResume)
      : parseResumeHeuristic(rawResume);
    applicantHint = applicantHint || resumeData.fullName;
    const pdfName = resumePdfName(norm, resumePath);
    const pdfAbs = path.join(folderAbs, pdfName);
    const pdfBytes = await resumeDataToPdfBuffer(resumeData);

    if (!dryRun) {
      await fs.writeFile(pdfAbs, pdfBytes);
    }
    resumePdf = pdfAbs;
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

    if (!dryRun) {
      await fs.writeFile(pdfAbs, pdfBytes);
    }
    coverPdf = pdfAbs;
  }

  return {
    status: "processed",
    resumePdf,
    coverPdf,
    hadResume,
    hadCover,
  };
}

export function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export async function appendProgressLine(filePath: string, payload: unknown) {
  await fs.appendFile(filePath, `${JSON.stringify(payload)}\n`, "utf8");
}
