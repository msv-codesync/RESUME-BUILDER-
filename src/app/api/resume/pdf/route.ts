import { NextResponse } from "next/server";
import {
  resumeDataToPdfBuffer,
  safeResumeFilename,
} from "@/lib/pdf-export";
import { resumeDataSchema } from "@/lib/schemas";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const resumePayload =
    typeof body === "object" &&
    body !== null &&
    "resume" in body
      ? (body as { resume: unknown }).resume
      : body;

  const parsed = resumeDataSchema.safeParse(resumePayload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid resume structure", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const bytes = await resumeDataToPdfBuffer(parsed.data);

  const filename = `${safeResumeFilename(parsed.data.fullName)}_resume.pdf`;

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
