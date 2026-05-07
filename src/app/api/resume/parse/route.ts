import { NextResponse } from "next/server";
import { parseResumeWithAi } from "@/lib/ai-parse";
import { parseResumeHeuristic } from "@/lib/heuristic-resume";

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

  if (!rawText.trim()) {
    return NextResponse.json({ error: "rawText is required" }, { status: 400 });
  }

  const hasKey = Boolean(process.env.OPENAI_API_KEY);
  const data =
    useAi && hasKey
      ? await parseResumeWithAi(rawText)
      : parseResumeHeuristic(rawText);

  return NextResponse.json({
    resume: data,
    usedAi: Boolean(useAi && hasKey),
    fallbackReason: useAi && !hasKey ? "missing_openai_api_key" : undefined,
  });
}
