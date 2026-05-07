import type { ResumeData } from "@/lib/schemas";

export function ResumeHtmlPreview({ data }: { data: ResumeData }) {
  const contactParts = [
    data.location,
    data.phone,
    data.email,
    ...(data.links ?? []),
  ].filter(Boolean);

  return (
    <article className="mx-auto max-w-[816px] rounded-lg border border-zinc-200 bg-white p-8 text-[11px] leading-snug text-zinc-900 shadow-sm print:border-0 print:shadow-none">
      <header className="mb-3 border-b border-zinc-300 pb-3">
        <h1 className="text-[17px] font-bold tracking-wide">{data.fullName}</h1>
        {data.headline ? (
          <p className="mt-1 text-[10px] text-zinc-700">{data.headline}</p>
        ) : null}
        {contactParts.length ? (
          <p className="mt-2 text-[10px] text-zinc-800">{contactParts.join(" | ")}</p>
        ) : null}
      </header>

      <section className="mb-3">
        <h2 className="mb-2 border-b border-zinc-300 pb-1 text-[10.5px] font-bold uppercase tracking-wider">
          Professional summary
        </h2>
        <p className="text-justify text-[11px] leading-relaxed text-zinc-900">
          {data.summary}
        </p>
      </section>

      <section className="mb-3">
        <h2 className="mb-2 border-b border-zinc-300 pb-1 text-[10.5px] font-bold uppercase tracking-wider">
          Experience
        </h2>
        <div className="space-y-3">
          {data.experience.map((job, idx) => (
            <div key={`${job.title}-${idx}`}>
              <p className="text-[10px] font-bold leading-tight">
                {job.title}
                {job.company ? ` — ${job.company}` : ""}
              </p>
              <p className="text-[9px] text-zinc-700">
                {[job.location, `${job.startDate} – ${job.endDate}`]
                  .filter(Boolean)
                  .join(" | ")}
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-4 marker:text-zinc-900">
                {job.bullets.map((b, i) => (
                  <li key={i} className="text-justify text-[10.5px] leading-snug">
                    {b}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-3">
        <h2 className="mb-2 border-b border-zinc-300 pb-1 text-[10.5px] font-bold uppercase tracking-wider">
          Education
        </h2>
        <div className="space-y-2">
          {data.education.map((edu, idx) => (
            <div key={`${edu.degree}-${idx}`}>
              <p className="text-[10px] font-bold">{edu.degree}</p>
              <p className="text-[9px] text-zinc-700">
                {[
                  edu.institution,
                  [edu.startDate, edu.endDate].filter(Boolean).join(" – "),
                ]
                  .filter(Boolean)
                  .join(" | ")}
              </p>
              {(edu.highlights ?? []).length ? (
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {(edu.highlights ?? []).map((h, i) => (
                    <li key={i} className="text-[10.5px] leading-snug">
                      {h}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="mb-3">
        <h2 className="mb-2 border-b border-zinc-300 pb-1 text-[10.5px] font-bold uppercase tracking-wider">
          Skills
        </h2>
        <div className="space-y-1">
          {data.skillCategories.map((cat, idx) => (
            <div key={`${cat.category}-${idx}`}>
              <p className="text-[9.5px] font-bold">{cat.category}</p>
              <p className="text-[9.5px] leading-snug text-zinc-900">
                {cat.items.join(", ")}
              </p>
            </div>
          ))}
        </div>
      </section>

      {data.projects?.length ? (
        <section className="mb-3">
          <h2 className="mb-2 border-b border-zinc-300 pb-1 text-[10.5px] font-bold uppercase tracking-wider">
            Projects
          </h2>
          <ul className="space-y-1">
            {data.projects.map((p, idx) => (
              <li key={idx} className="text-justify text-[10.5px] leading-snug">
                <span className="font-bold">{p.name}</span>
                {p.description ? ` — ${p.description}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.certifications?.length ? (
        <section className="mb-3">
          <h2 className="mb-2 border-b border-zinc-300 pb-1 text-[10.5px] font-bold uppercase tracking-wider">
            Certifications
          </h2>
          <ul className="list-disc space-y-1 pl-4">
            {data.certifications.map((c, idx) => (
              <li key={idx} className="text-[10.5px] leading-snug">
                {c}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.languages?.length ? (
        <section>
          <h2 className="mb-2 border-b border-zinc-300 pb-1 text-[10.5px] font-bold uppercase tracking-wider">
            Languages
          </h2>
          <p className="text-[9.5px] leading-snug">
            {data.languages
              .map((l) =>
                l.level ? `${l.language} (${l.level})` : l.language,
              )
              .join(" • ")}
          </p>
        </section>
      ) : null}
    </article>
  );
}
