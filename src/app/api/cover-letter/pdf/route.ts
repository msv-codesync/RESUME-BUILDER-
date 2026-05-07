import { NextResponse } from "next/server";
import { coverLetterDataToPdfBuffer } from "@/lib/pdf-export";
import { coverLetterDataSchema } from "@/lib/schemas";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const letterPayload =
    typeof body === "object" &&
    body !== null &&
    "letter" in body
      ? (body as { letter: unknown }).letter
      : body;

  const parsed = coverLetterDataSchema.safeParse(letterPayload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid cover letter structure", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const bytes = await coverLetterDataToPdfBuffer(parsed.data);

  const safe =
    parsed.data.signatureName.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_") ||
    "cover_letter";

  const filename = `${safe}_cover_letter.pdf`;

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
