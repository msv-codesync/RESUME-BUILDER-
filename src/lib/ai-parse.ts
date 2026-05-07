import OpenAI from "openai";
import {
  coverLetterDataSchema,
  resumeDataSchema,
  type CoverLetterData,
  type ResumeData,
} from "./schemas";
import { parseResumeHeuristic } from "./heuristic-resume";
import { parseCoverLetterHeuristic } from "./heuristic-cover-letter";

const RESUME_SYSTEM = `You are an expert resume editor for ATS (Applicant Tracking Systems) and human recruiters.

Goals:
- Preserve every factual claim from the source (employers, titles, dates, degrees, tools, metrics). Never invent employers, degrees, dates, or numbers.
- Improve clarity: strong past-tense verbs for prior roles, present tense for current role, concise bullets, measurable outcomes only when already stated or clearly implied.
- Keyword retention: keep domain terms (tools, standards, methods) so ATS matching stays strong.
- Structure output as JSON matching the provided schema exactly.
- Use consistent date formatting like "Jan 2024 – Present" when you normalize (respect user intent).
- Summary: 3–5 sentences max, plain text, no first-person pronouns.
- Skills: group into sensible categories; dedupe; keep wording ATS-plain (no decorative symbols).
- Bullets: max ~28 words each unless source is longer; no emoji or icons.`;

const COVER_SYSTEM = `You transform rough cover-letter notes or drafts into a polished, ready-to-send letter.

Rules:
- Preserve factual claims; do not invent employers, degrees, or accomplishments.
- Professional tone, crisp paragraphs (3–5 body paragraphs typical unless user draft dictates otherwise).
- No gimmicks, no emoji, no hashtag-style keywords block.
- JSON output matching schema exactly.
- If greeting/closing missing, use "Dear Hiring Manager," and "Sincerely,".
- Today's reference date if needed: use the date provided in user message context.`;

export async function parseResumeWithAi(rawText: string): Promise<ResumeData> {
  const baseline = parseResumeHeuristic(rawText);
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return baseline;
  }

  const client = new OpenAI({ apiKey });
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

  try {
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.25,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: RESUME_SYSTEM },
        {
          role: "user",
          content: `Return ONLY valid JSON for this resume schema (fields: fullName, headline optional, location, phone, email, links array, summary string, experience array of {title, company, location optional, startDate, endDate, bullets string[]}, education array of {degree, institution, location optional, startDate optional, endDate optional, highlights optional string[]}, skillCategories array of {category, items string[]}, projects optional array of {name, description}, certifications optional string[], languages optional array of {language, level optional}).

Use this deterministic baseline as ground truth for facts (fix structure if needed, improve wording):
${JSON.stringify(baseline)}

Raw pasted text:
${rawText}`,
        },
      ],
    });

    const text = completion.choices[0]?.message?.content;
    if (!text) return baseline;

    const json = JSON.parse(text) as unknown;
    const parsed = resumeDataSchema.safeParse(json);
    if (parsed.success) return parsed.data;
  } catch {
    /* heuristic fallback */
  }

  return baseline;
}

export async function parseCoverLetterWithAi(
  rawText: string,
  context?: { applicantName?: string; jobTitle?: string; company?: string },
): Promise<CoverLetterData> {
  const baseline = parseCoverLetterHeuristic(rawText, context?.applicantName);
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return baseline;
  }

  const client = new OpenAI({ apiKey });
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

  try {
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.35,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: COVER_SYSTEM },
        {
          role: "user",
          content: `Reference date for letter: ${baseline.date}

Applicant name (signature): ${context?.applicantName ?? baseline.signatureName}

Target role: ${context?.jobTitle ?? "Not specified"}
Target company: ${context?.company ?? "Not specified"}

Return ONLY JSON with: recipientLine optional string, date string, greeting string, paragraphs string[] (body only), closing string, signatureName string.

Baseline from rough text:
${JSON.stringify(baseline)}

Rough pasted text:
${rawText}`,
        },
      ],
    });

    const text = completion.choices[0]?.message?.content;
    if (!text) return baseline;

    const json = JSON.parse(text) as unknown;
    const parsed = coverLetterDataSchema.safeParse(json);
    if (parsed.success) return parsed.data;
  } catch {
    /* fallback */
  }

  return baseline;
}
