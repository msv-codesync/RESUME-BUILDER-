import type { CoverLetterData } from "./schemas";
import { sanitizeCoverLetterData } from "./sanitize-export-text";

export function parseCoverLetterHeuristic(
  raw: string,
  applicantNameFallback?: string,
): CoverLetterData {
  const paras = raw
    .replace(/\r\n/g, "\n")
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const date = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  let recipientLine: string | undefined;
  let greeting = "Dear Hiring Manager,";
  let body = [...paras];

  const first = body[0];
  if (first && /^dear\s+/i.test(first)) {
    greeting = first;
    body = body.slice(1);
  }

  if (body[0] && !/^dear\s+/i.test(paras[0] ?? "") && paras[0]?.includes("\n")) {
    /* multi-line header block */
  }

  if (
    body[0] &&
    (body[0].includes("Hiring Team") ||
      body[0].includes("Recruiting") ||
      /^.+Team$/i.test(body[0]))
  ) {
    recipientLine = body[0];
    body = body.slice(1);
  }

  let closing = "Sincerely,";
  let signatureName = applicantNameFallback ?? "";

  const closingIdx = body.findIndex((p) =>
    /^(sincerely|best regards|kind regards|warm regards|respectfully),?\s*$/i.test(p),
  );

  if (closingIdx >= 0) {
    closing = body[closingIdx];
    const sigMaybe = body[closingIdx + 1];
    if (sigMaybe && !/\./.test(sigMaybe) && sigMaybe.length < 80) {
      signatureName = sigMaybe;
      body = body.slice(0, closingIdx);
    } else {
      body = body.slice(0, closingIdx);
    }
  }

  return sanitizeCoverLetterData({
    recipientLine,
    date,
    greeting,
    paragraphs: body.length ? body : [raw.trim()],
    closing,
    signatureName: signatureName || applicantNameFallback || "",
  });
}
