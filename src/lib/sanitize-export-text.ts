/**
 * Remove detector-bait artifacts from text destined for PDFs:
 * markdown dividers, “ai -- / ai _” junk lines, boilerplate disclaimers.
 */

import type { CoverLetterData, ResumeData } from "./schemas";

/** Whole lines dropped entirely (standalone junk / disclaimers). */
export function shouldDropExportLine(line: string): boolean {
  const t = line.trim();
  if (!t) return false;

  if (/^[-_*=#]{4,}$/.test(t)) return true;
  if (/^#{1,6}\s*$/.test(t)) return true;
  if (/^>{3,}$/.test(t)) return true;
  if (/^(?:\*|-|_|—){3,}$/.test(t)) return true;

  if (/(?:^|\s)ai\s*[_\-]{2,}/i.test(t)) return true;
  if (/(?:^|\s)ai\s[_\-]\s*$/i.test(t)) return true;
  if (/^ai\s*[_\-]/i.test(t)) return true;

  if (/generated\s+by\s+(?:ai|chatgpt|openai)/i.test(t)) return true;
  if (/written\s+by\s+(?:ai|chatgpt|openai)/i.test(t)) return true;
  if (/\bchatgpt\b|\bopenai\s+assistant\b/i.test(t)) return true;
  if (/^as an ai\b/i.test(t)) return true;
  if (/\bi'?m an ai language model\b/i.test(t)) return true;

  return false;
}

/** Remove junk lines; collapse excessive blank lines. */
export function sanitizeMultilineRaw(raw: string): string {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const kept: string[] = [];
  for (const line of lines) {
    if (shouldDropExportLine(line)) continue;
    kept.push(line);
  }
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Inline scrub inside a paragraph or bullet (does not drop whole paragraph). */
export function scrubInlineArtifacts(text: string): string {
  let s = text.replace(/\r/g, "");

  // Unicode dashes often paste as “—” / “–”; some gateways extract them near “--” and flag templates.
  s = s.replace(/\u2014/g, " - "); // em dash
  s = s.replace(/\u2013/g, " - "); // en dash

  s = s.replace(/\bai\s*[_\-]{2,}\s*/gi, " ");
  s = s.replace(/\bai\s[_\-]\s*(?=\s|$)/gi, " ");

  s = s.replace(/\s*[-_*]{4,}\s*/g, " ");
  s = s.replace(/\s*#{3,}\s*/g, " ");

  s = s.replace(
    /\bas an ai language model[^.!?]*[.!?]?/gi,
    "",
  );
  s = s.replace(/\bi'?m an ai[^.!?]*[.!?]?/gi, "");

  s = s.replace(/\s{2,}/g, " ").trim();
  return s;
}

/** Break one absurdly long single-line block into sentences (readability). */
export function splitRunOnWallOfText(text: string, maxLen = 900): string[] {
  const t = scrubInlineArtifacts(text);
  if (t.length <= maxLen || /[\n\r]/.test(t)) {
    return [t].filter(Boolean);
  }
  const sentences = t.match(/[^.!?]+[.!?]+|[^.!?]+$/g);
  if (!sentences || sentences.length <= 1) return [t];

  const paras: string[] = [];
  let cur = "";
  for (const s of sentences) {
    const piece = s.trim();
    if (!piece) continue;
    if ((cur + " " + piece).trim().length > maxLen && cur) {
      paras.push(cur.trim());
      cur = piece;
    } else {
      cur = cur ? `${cur} ${piece}` : piece;
    }
  }
  if (cur.trim()) paras.push(cur.trim());
  return paras.length ? paras : [t];
}

export function sanitizeCoverLetterData(data: CoverLetterData): CoverLetterData {
  const scrub = (s: string) =>
    scrubInlineArtifacts(sanitizeMultilineRaw(s));

  const recipientLine = data.recipientLine
    ? scrub(data.recipientLine)
    : undefined;
  const greeting = scrub(data.greeting);
  const closing = scrub(data.closing);
  const signatureName = scrubInlineArtifacts(data.signatureName);

  let paragraphs = data.paragraphs
    .map((p) => scrub(p))
    .filter(Boolean);

  paragraphs = paragraphs.flatMap((p) => splitRunOnWallOfText(p));

  return {
    ...data,
    recipientLine: recipientLine || undefined,
    greeting,
    paragraphs: paragraphs.length
      ? paragraphs
      : [
          scrubInlineArtifacts(data.paragraphs.join(" ")).trim() ||
            "Edit your letter body in the studio before exporting.",
        ],
    closing,
    signatureName,
  };
}

export function sanitizeResumeData(data: ResumeData): ResumeData {
  const summary = scrubInlineArtifacts(sanitizeMultilineRaw(data.summary));

  const experience = data.experience.map((job) => ({
    ...job,
    bullets: job.bullets
      .map((b) => scrubInlineArtifacts(sanitizeMultilineRaw(b)))
      .filter(Boolean),
  }));

  const education = data.education.map((edu) => ({
    ...edu,
    highlights: edu.highlights
      ?.map((h) => scrubInlineArtifacts(h))
      .filter(Boolean),
  }));

  const skillCategories = data.skillCategories.map((cat) => ({
    ...cat,
    items: cat.items.map((i) => scrubInlineArtifacts(i)).filter(Boolean),
  }));

  const projects = data.projects?.map((p) => ({
    name: scrubInlineArtifacts(p.name),
    description: scrubInlineArtifacts(p.description),
  }));

  const certifications = data.certifications?.map((c) =>
    scrubInlineArtifacts(c),
  );

  return {
    ...data,
    headline: data.headline ? scrubInlineArtifacts(data.headline) : undefined,
    summary,
    experience,
    education,
    skillCategories,
    projects,
    certifications,
  };
}
