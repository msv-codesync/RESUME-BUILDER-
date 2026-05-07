import React from "react";
import { pdf } from "@react-pdf/renderer";
import { PDFDocument } from "pdf-lib";
import { ResumePdfDocument } from "@/components/pdf/ResumePdfDocument";
import { CoverLetterPdfDocument } from "@/components/pdf/CoverLetterPdfDocument";
import {
  coverLetterDataSchema,
  resumeDataSchema,
  type CoverLetterData,
  type ResumeData,
} from "@/lib/schemas";
import {
  sanitizeCoverLetterData,
  sanitizeResumeData,
} from "@/lib/sanitize-export-text";

export function safeResumeFilename(fullName: string) {
  const cleaned = fullName.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_");
  return cleaned || "resume";
}

export async function resumeDataToPdfBuffer(data: ResumeData): Promise<Buffer> {
  const parsed = resumeDataSchema.parse(sanitizeResumeData(data));
  const rendered = pdf(
    React.createElement(ResumePdfDocument, {
      data: parsed,
    }) as never,
  );
  const blob = await rendered.toBlob();
  const arrayBuffer = await blob.arrayBuffer();
  const loaded = await PDFDocument.load(arrayBuffer);
  const bytes = await loaded.save({ useObjectStreams: true });
  return Buffer.from(bytes);
}

export async function coverLetterDataToPdfBuffer(
  data: CoverLetterData,
): Promise<Buffer> {
  const parsed = coverLetterDataSchema.parse(sanitizeCoverLetterData(data));
  const rendered = pdf(
    React.createElement(CoverLetterPdfDocument, {
      data: parsed,
    }) as never,
  );
  const blob = await rendered.toBlob();
  const arrayBuffer = await blob.arrayBuffer();
  const loaded = await PDFDocument.load(arrayBuffer);
  const bytes = await loaded.save({ useObjectStreams: true });
  return Buffer.from(bytes);
}
