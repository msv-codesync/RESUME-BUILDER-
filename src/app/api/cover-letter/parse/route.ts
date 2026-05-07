import { NextResponse } from "next/server";
import { parseCoverLetterWithAi } from "@/lib/ai-parse";
import { parseCoverLetterHeuristic } from "@/lib/heuristic-cover-letter";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawText =
    typeof body === "object" &&
    body !== null &&
    "rawText" in body &&
    typeof (body as { rawText: unknown }).rawText === "string"
      ? (body as { rawText: string }).rawText
      : "";

  const useAi =
    typeof body === "object" &&
    body !== null &&
    "useAi" in body &&
    typeof (body as { useAi: unknown }).useAi === "boolean"
      ? (body as { useAi: boolean }).useAi
      : true;

  const applicantName =
    typeof body === "object" &&
    body !== null &&
    "applicantName" in body &&
    typeof (body as { applicantName: unknown }).applicantName === "string"
      ? (body as { applicantName: string }).applicantName
      : undefined;

  const jobTitle =
    typeof body === "object" &&
    body !== null &&
    "jobTitle" in body &&
    typeof (body as { jobTitle: unknown }).jobTitle === "string"
      ? (body as { jobTitle: string }).jobTitle
      : undefined;

  const company =
    typeof body === "object" &&
    body !== null &&
    "company" in body &&
    typeof (body as { company: unknown }).company === "string"
      ? (body as { company: string }).company
      : undefined;

  if (!rawText.trim()) {
    return NextResponse.json({ error: "rawText is required" }, { status: 400 });
  }

  const hasKey = Boolean(process.env.OPENAI_API_KEY);
  const data =
    useAi && hasKey
      ? await parseCoverLetterWithAi(rawText, {
          applicantName,
          jobTitle,
          company,
        })
      : parseCoverLetterHeuristic(rawText, applicantName);

  return NextResponse.json({
    letter: data,
    usedAi: Boolean(useAi && hasKey),
    fallbackReason: useAi && !hasKey ? "missing_openai_api_key" : undefined,
  });
}
