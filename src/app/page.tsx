"use client";

import { useCallback, useMemo, useState } from "react";
import type { CoverLetterData, ResumeData } from "@/lib/schemas";
import { ResumeHtmlPreview } from "@/components/ResumeHtmlPreview";
import {
  sanitizeCoverLetterData,
  sanitizeResumeData,
} from "@/lib/sanitize-export-text";

async function downloadPdf(
  path: string,
  body: unknown,
  fallbackName: string,
) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let detail = res.statusText;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) detail = err.error;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }

  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition");
  const match = cd?.match(/filename="([^"]+)"/);
  const filename = match?.[1] ?? fallbackName;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function Home() {
  const [resumeText, setResumeText] = useState("");
  const [resumeData, setResumeData] = useState<ResumeData | null>(null);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumePdfBusy, setResumePdfBusy] = useState(false);
  const [resumeNote, setResumeNote] = useState<string | null>(null);
  const [resumeErr, setResumeErr] = useState<string | null>(null);
  const [useAiResume, setUseAiResume] = useState(true);

  const [coverText, setCoverText] = useState("");
  const [coverData, setCoverData] = useState<CoverLetterData | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverPdfBusy, setCoverPdfBusy] = useState(false);
  const [coverNote, setCoverNote] = useState<string | null>(null);
  const [coverErr, setCoverErr] = useState<string | null>(null);
  const [useAiCover, setUseAiCover] = useState(true);
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");

  const applicantName = useMemo(
    () => resumeData?.fullName?.trim() ?? "",
    [resumeData?.fullName],
  );

  const parseResume = useCallback(async () => {
    setResumeBusy(true);
    setResumeErr(null);
    setResumeNote(null);
    try {
      const res = await fetch("/api/resume/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: resumeText, useAi: useAiResume }),
      });
      const payload = (await res.json()) as {
        resume?: ResumeData;
        usedAi?: boolean;
        fallbackReason?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(payload.error ?? "Could not parse resume");
      }

      if (!payload.resume) {
        throw new Error("Malformed server response");
      }

      setResumeData(payload.resume);
      if (payload.fallbackReason === "missing_openai_api_key") {
        setResumeNote(
          "Parsed locally (deterministic). Add OPENAI_API_KEY for polish + ATS-aware rewriting.",
        );
      } else if (payload.usedAi) {
        setResumeNote("Structured with AI using your facts as ground truth.");
      } else {
        setResumeNote("Parsed locally without AI (checkbox disabled).");
      }
    } catch (e) {
      setResumeErr(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setResumeBusy(false);
    }
  }, [resumeText, useAiResume]);

  const parseCover = useCallback(async () => {
    setCoverBusy(true);
    setCoverErr(null);
    setCoverNote(null);
    try {
      const res = await fetch("/api/cover-letter/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: coverText,
          useAi: useAiCover,
          applicantName: applicantName || undefined,
          jobTitle: jobTitle || undefined,
          company: company || undefined,
        }),
      });
      const payload = (await res.json()) as {
        letter?: CoverLetterData;
        usedAi?: boolean;
        fallbackReason?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(payload.error ?? "Could not parse cover letter");
      }

      if (!payload.letter) {
        throw new Error("Malformed server response");
      }

      setCoverData(payload.letter);
      if (payload.fallbackReason === "missing_openai_api_key") {
        setCoverNote(
          "Formatted locally from your draft. Add OPENAI_API_KEY for full prose refinement.",
        );
      } else if (payload.usedAi) {
        setCoverNote("Draft refined with AI — verify every claim before sending.");
      } else {
        setCoverNote("Formatted locally without AI (checkbox disabled).");
      }
    } catch (e) {
      setCoverErr(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setCoverBusy(false);
    }
  }, [applicantName, company, coverText, jobTitle, useAiCover]);

  const handleResumePdf = useCallback(async () => {
    if (!resumeData) return;
    setResumePdfBusy(true);
    setResumeErr(null);
    try {
      await downloadPdf(
        "/api/resume/pdf",
        { resume: resumeData },
        `${resumeData.fullName.replace(/\s+/g, "_")}_resume.pdf`,
      );
    } catch (e) {
      setResumeErr(e instanceof Error ? e.message : "PDF failed");
    } finally {
      setResumePdfBusy(false);
    }
  }, [resumeData]);

  const handleCoverPdf = useCallback(async () => {
    if (!coverData) return;
    setCoverPdfBusy(true);
    setCoverErr(null);
    try {
      await downloadPdf(
        "/api/cover-letter/pdf",
        { letter: coverData },
        `${(coverData.signatureName || "cover").replace(/\s+/g, "_")}_cover_letter.pdf`,
      );
    } catch (e) {
      setCoverErr(e instanceof Error ? e.message : "PDF failed");
    } finally {
      setCoverPdfBusy(false);
    }
  }, [coverData]);

  return (
    <div className="min-h-full bg-zinc-50">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-10 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Hirer-first layout · ATS-safe typography · Compressed PDF export
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
            Resume & cover letter studio
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-zinc-600">
            Paste messy text. We structure it into recruiter-friendly sections with plain
            headings, keyword-preserving bullets, and Helvetica PDF output sized for email
            uploads. AI runs server-side only when you configure a key — nothing secret ships
            to the browser.
          </p>
        </header>

        <section className="mb-16 space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-zinc-950">Resume</h2>
              <p className="text-sm text-zinc-600">
                Paste plain text (sections like PROFILE / EXPERIENCE help accuracy).
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={useAiResume}
                onChange={(e) => setUseAiResume(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
              />
              Use AI refinement when API key is configured
            </label>
          </div>

          <textarea
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
            rows={14}
            placeholder="Paste full resume text..."
            className="w-full resize-y rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-3 text-sm text-zinc-900 outline-none ring-zinc-900/10 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void parseResume()}
              disabled={resumeBusy || !resumeText.trim()}
              className="inline-flex items-center justify-center rounded-full bg-zinc-950 px-5 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-300"
            >
              {resumeBusy ? "Structuring…" : "Generate structured resume"}
            </button>
            <button
              type="button"
              onClick={() =>
                resumeData && setResumeData(sanitizeResumeData(resumeData))
              }
              disabled={!resumeData}
              className="inline-flex items-center justify-center rounded-full border border-zinc-300 bg-white px-5 py-2 text-sm font-semibold text-zinc-900 transition hover:border-zinc-400 disabled:cursor-not-allowed disabled:text-zinc-400"
            >
              Strip detector bait
            </button>
            <button
              type="button"
              onClick={() => void handleResumePdf()}
              disabled={resumePdfBusy || !resumeData}
              className="inline-flex items-center justify-center rounded-full border border-zinc-300 bg-white px-5 py-2 text-sm font-semibold text-zinc-900 transition hover:border-zinc-400 disabled:cursor-not-allowed disabled:text-zinc-400"
            >
              {resumePdfBusy ? "Building PDF…" : "Download compressed PDF"}
            </button>
          </div>

          {resumeNote ? (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 ring-1 ring-emerald-100">
              {resumeNote}
            </p>
          ) : null}
          {resumeErr ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900 ring-1 ring-red-100">
              {resumeErr}
            </p>
          ) : null}

          {resumeData ? (
            <div className="space-y-4">
              <label className="block text-sm font-medium text-zinc-800">
                Summary (editable before PDF export)
                <textarea
                  value={resumeData.summary}
                  onChange={(e) =>
                    setResumeData({ ...resumeData, summary: e.target.value })
                  }
                  rows={5}
                  className="mt-2 w-full resize-y rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/10"
                />
              </label>

              <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Live preview (matches PDF intent)
                </p>
                <ResumeHtmlPreview data={resumeData} />
              </div>
            </div>
          ) : null}
        </section>

        <section className="space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-zinc-950">Cover letter</h2>
              <p className="text-sm text-zinc-600">
                Paste rough notes or a draft. Optional targeting fields sharpen context for AI.
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={useAiCover}
                onChange={(e) => setUseAiCover(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
              />
              Use AI refinement when API key is configured
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-zinc-800">
              Target role
              <input
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. Robotics Engineer"
                className="mt-2 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/10"
              />
            </label>
            <label className="block text-sm font-medium text-zinc-800">
              Target company
              <input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Bosch Engineering"
                className="mt-2 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/10"
              />
            </label>
          </div>

          <textarea
            value={coverText}
            onChange={(e) => setCoverText(e.target.value)}
            rows={12}
            placeholder="Paste notes or draft paragraphs..."
            className="w-full resize-y rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-3 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/10"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void parseCover()}
              disabled={coverBusy || !coverText.trim()}
              className="inline-flex items-center justify-center rounded-full bg-zinc-950 px-5 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-300"
            >
              {coverBusy ? "Refining…" : "Generate letter"}
            </button>
            <button
              type="button"
              onClick={() =>
                coverData && setCoverData(sanitizeCoverLetterData(coverData))
              }
              disabled={!coverData}
              className="inline-flex items-center justify-center rounded-full border border-zinc-300 bg-white px-5 py-2 text-sm font-semibold text-zinc-900 transition hover:border-zinc-400 disabled:cursor-not-allowed disabled:text-zinc-400"
            >
              Strip detector bait
            </button>
            <button
              type="button"
              onClick={() => void handleCoverPdf()}
              disabled={coverPdfBusy || !coverData}
              className="inline-flex items-center justify-center rounded-full border border-zinc-300 bg-white px-5 py-2 text-sm font-semibold text-zinc-900 transition hover:border-zinc-400 disabled:cursor-not-allowed disabled:text-zinc-400"
            >
              {coverPdfBusy ? "Building PDF…" : "Download cover letter PDF"}
            </button>
          </div>

          {applicantName ? (
            <p className="text-xs text-zinc-500">
              Signature pulls from parsed resume name:{" "}
              <span className="font-medium text-zinc-800">{applicantName}</span>
            </p>
          ) : (
            <p className="text-xs text-amber-700">
              Parse your resume first or manually ensure your draft signature matches how you want
              to sign — AI/local formatter uses that text when provided.
            </p>
          )}

          {coverNote ? (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 ring-1 ring-emerald-100">
              {coverNote}
            </p>
          ) : null}
          {coverErr ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900 ring-1 ring-red-100">
              {coverErr}
            </p>
          ) : null}

          {coverData ? (
            <div className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Edit before PDF — exports match these fields exactly
              </p>

              <label className="block text-sm font-medium text-zinc-800">
                Recipient line (optional)
                <textarea
                  value={coverData.recipientLine ?? ""}
                  onChange={(e) =>
                    setCoverData({
                      ...coverData,
                      recipientLine:
                        e.target.value.length === 0
                          ? undefined
                          : e.target.value,
                    })
                  }
                  rows={2}
                  placeholder="e.g. Hiring team · Company · City"
                  className="mt-2 w-full resize-y rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/10"
                />
              </label>

              <label className="block text-sm font-medium text-zinc-800">
                Greeting
                <textarea
                  value={coverData.greeting}
                  onChange={(e) =>
                    setCoverData({ ...coverData, greeting: e.target.value })
                  }
                  rows={2}
                  className="mt-2 w-full resize-y rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/10"
                />
              </label>

              {coverData.paragraphs.map((p, i) => (
                <label
                  key={i}
                  className="block text-sm font-medium text-zinc-800"
                >
                  Body paragraph {i + 1}
                  <textarea
                    value={p}
                    onChange={(e) => {
                      const next = [...coverData.paragraphs];
                      next[i] = e.target.value;
                      setCoverData({ ...coverData, paragraphs: next });
                    }}
                    rows={5}
                    className="mt-2 w-full resize-y rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/10"
                  />
                </label>
              ))}

              <label className="block text-sm font-medium text-zinc-800">
                Closing line
                <input
                  value={coverData.closing}
                  onChange={(e) =>
                    setCoverData({ ...coverData, closing: e.target.value })
                  }
                  className="mt-2 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/10"
                />
              </label>

              <label className="block text-sm font-medium text-zinc-800">
                Signature name
                <input
                  value={coverData.signatureName}
                  onChange={(e) =>
                    setCoverData({
                      ...coverData,
                      signatureName: e.target.value,
                    })
                  }
                  className="mt-2 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/10"
                />
              </label>

              <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Live preview
                </p>
                <article className="mx-auto max-w-[816px] rounded-lg border border-zinc-200 bg-white p-10 text-[11px] leading-relaxed text-zinc-900 shadow-sm">
                  <p className="mb-6">{coverData.date}</p>
                  {coverData.recipientLine ? (
                    <p className="mb-6 whitespace-pre-line">
                      {coverData.recipientLine}
                    </p>
                  ) : null}
                  <p className="mb-4">{coverData.greeting}</p>
                  {coverData.paragraphs.map((para, idx) => (
                    <p key={idx} className="mb-4 text-justify">
                      {para}
                    </p>
                  ))}
                  <div className="mt-8 space-y-8">
                    <p>{coverData.closing}</p>
                    <p className="font-semibold">{coverData.signatureName}</p>
                  </div>
                </article>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
