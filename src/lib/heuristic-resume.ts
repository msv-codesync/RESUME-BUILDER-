import type { ResumeData } from "./schemas";
import { resumeDataSchema } from "./schemas";
import { sanitizeResumeData } from "./sanitize-export-text";

const SECTION_ALIASES: Array<{ key: keyof ParsedSections; patterns: RegExp[] }> =
  [
    {
      key: "profile",
      patterns: [/^\s*PROFILE\s*$/i, /^\s*SUMMARY\s*$/i, /^\s*PROFESSIONAL SUMMARY\s*$/i],
    },
    {
      key: "education",
      patterns: [/^\s*EDUCATION\s*$/i],
    },
    {
      key: "experience",
      patterns: [
        /^\s*PROFESSIONAL EXPERIENCE\s*$/i,
        /^\s*WORK EXPERIENCE\s*$/i,
        /^\s*EXPERIENCE\s*$/i,
      ],
    },
    {
      key: "projects",
      patterns: [/^\s*PROJECTS\b/i, /^\s*SELECTED PROJECTS\s*$/i],
    },
    {
      key: "skills",
      patterns: [
        /^\s*TECHNICAL SKILLS\s*$/i,
        /^\s*SKILLS\s*$/i,
        /^\s*CORE COMPETENCIES\s*$/i,
      ],
    },
    {
      key: "languages",
      patterns: [/^\s*LANGUAGES\s*$/i],
    },
    {
      key: "certifications",
      patterns: [/^\s*CERTIFICATIONS\b/i],
    },
  ];

type ParsedSections = {
  headerLines: string[];
  profile: string;
  education: string;
  experience: string;
  projects: string;
  skills: string;
  languages: string;
  certifications: string;
};

function matchSectionLine(line: string): keyof ParsedSections | null {
  const trimmed = line.trim();
  for (const { key, patterns } of SECTION_ALIASES) {
    if (patterns.some((p) => p.test(trimmed))) {
      return key;
    }
  }
  return null;
}

type ContentSectionKey = Exclude<keyof ParsedSections, "headerLines">;

function splitIntoSections(raw: string): ParsedSections {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const sections: ParsedSections = {
    headerLines: [],
    profile: "",
    education: "",
    experience: "",
    projects: "",
    skills: "",
    languages: "",
    certifications: "",
  };

  let current: keyof ParsedSections | "header" = "header";
  const buf: string[] = [];

  const flush = () => {
    const text = buf.join("\n").trim();
    buf.length = 0;
    return text;
  };

  for (const line of lines) {
    const sec = matchSectionLine(line);
    if (sec) {
      if (current === "header") {
        sections.headerLines = flush()
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
      } else {
        sections[current as ContentSectionKey] = flush();
      }
      current = sec;
      continue;
    }
    buf.push(line);
  }

  const tail = flush();
  if (current === "header") {
    sections.headerLines = tail
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
  } else {
    sections[current as ContentSectionKey] = tail;
  }

  return sections;
}

function extractEmail(text: string): string | undefined {
  const m = text.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/);
  return m?.[0];
}

function extractPhone(text: string): string | undefined {
  const m = text.match(/\+?[\d\s().-]{10,}/);
  return m?.[0]?.trim();
}

function extractUrls(text: string): string[] {
  return [...text.matchAll(/https?:\/\/[^\s|]+/gi)].map((x) => x[0]);
}

function parseHeader(headerLines: string[]): Pick<
  ResumeData,
  "fullName" | "location" | "phone" | "email" | "links"
> {
  const joined = headerLines.join("\n");
  const email = extractEmail(joined);
  const phone = extractPhone(joined);
  const links = extractUrls(joined);

  let name = "";
  let location = "";

  if (headerLines.length > 0) {
    name = headerLines[0].trim();
  }

  const contactLine =
    headerLines.find((l) => l.includes("|") || l.includes("@")) ?? "";

  if (contactLine) {
    const parts = contactLine.split("|").map((p) => p.trim());
    const locCandidate = parts.find(
      (p) => !/@/.test(p) && !/https?:/.test(p) && !/^\+?[\d\s().-]{10,}$/.test(p),
    );
    if (locCandidate && locCandidate !== name) {
      location = locCandidate.replace(/^,+/, "").trim();
    }
  }

  return {
    fullName: name || "Applicant",
    location: location || undefined,
    phone: phone || undefined,
    email: email || undefined,
    links,
  };
}

function looksLikeDegreeLine(line: string): boolean {
  return /^(Bachelor|B\.Tech|Master|M\.Eng|B\.S\.|M\.S\.|Ph\.D|Associate|Diploma|MBA)/i.test(
    line.trim(),
  );
}

function parseEducationBlock(block: string): ResumeData["education"] {
  const lines = block.split(/\r?\n/).map((l) => l.trim());
  const out: ResumeData["education"] = [];
  let i = 0;

  while (i < lines.length) {
    while (i < lines.length && lines[i] === "") i++;
    if (i >= lines.length) break;

    const degree = lines[i];
    i++;

    while (i < lines.length && lines[i] === "") i++;
    if (i >= lines.length) {
      out.push({ degree, institution: "", endDate: "" });
      break;
    }

    const second = lines[i];
    i++;

    let institution = "";
    let location: string | undefined;
    let startDate: string | undefined;
    let endDate = "";

    if (second.includes("|")) {
      const parts = second.split("|").map((p) => p.trim());
      institution = parts[0];
      const datePart = parts.slice(1).join(" | ");
      const dr = datePart.match(/(.+?)\s*[–—-]\s*(.+)/);
      if (dr) {
        startDate = dr[1].trim();
        endDate = dr[2].trim();
      } else {
        endDate = datePart;
      }
    } else {
      institution = second;
    }

    const highlights: string[] = [];
    while (i < lines.length && lines[i] !== "" && !looksLikeDegreeLine(lines[i])) {
      highlights.push(lines[i]);
      i++;
    }

    out.push({
      degree,
      institution: institution || degree,
      location,
      startDate,
      endDate: endDate || undefined,
      highlights: highlights.length ? highlights : undefined,
    });
  }

  return out;
}

function splitExperienceJobs(block: string): string[] {
  const lines = block.split(/\n/);
  const chunks: string[] = [];
  let cur: string[] = [];

  const isJobHeader = (line: string) => {
    const t = line.trim();
    if (!t || /^[•\-*]/.test(t)) return false;
    return /[—–-]/.test(t) && /\|/.test(t);
  };

  for (const line of lines) {
    if (isJobHeader(line) && cur.length > 0) {
      chunks.push(cur.join("\n"));
      cur = [line];
    } else {
      cur.push(line);
    }
  }
  if (cur.length) chunks.push(cur.join("\n"));

  const trimmed = chunks.map((c) => c.trim()).filter(Boolean);
  if (trimmed.length <= 1 && block.includes("\n\n")) {
    return block.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  }
  return trimmed;
}

function parseExperienceBlock(block: string): ResumeData["experience"] {
  const jobs = splitExperienceJobs(block);
  const out: ResumeData["experience"] = [];

  for (const chunk of jobs) {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    const headerLine = lines[0].replace(/^•\s*/, "");
    let title = "";
    let company = "";
    let location: string | undefined;
    let startDate = "";
    let endDate = "";

    const pipeSplit = headerLine.split("|").map((s) => s.trim());
    const titleCompany = pipeSplit[0];
    let tcMatch = titleCompany.match(/^(.+)\s[—–]\s(.+)$/);
    if (!tcMatch) {
      tcMatch = titleCompany.match(/^(.+?)\s-\s(.+)$/);
    }
    if (tcMatch) {
      title = tcMatch[1].trim();
      company = tcMatch[2].trim();
    } else {
      title = titleCompany;
    }

    if (pipeSplit.length >= 2) {
      const meta = pipeSplit.slice(1).join(" | ");
      const dateMatch = meta.match(/(.+?)\s*[|]\s*(.+?\s*[–—-]\s*.+)/);
      if (dateMatch) {
        location = dateMatch[1].trim();
        const dr = dateMatch[2].match(/(.+?)\s*[–—-]\s*(.+)/);
        if (dr) {
          startDate = dr[1].trim();
          endDate = dr[2].trim();
        }
      } else {
        const dr = meta.match(/(.+?)\s*[–—-]\s*(.+)/);
        if (dr) {
          startDate = dr[1].trim();
          endDate = dr[2].trim();
        } else {
          location = meta;
        }
      }
    }

    const bullets = lines
      .slice(1)
      .filter((l) => /^[•\-*]/.test(l))
      .map((l) => l.replace(/^[•\-*]\s*/, "").trim())
      .filter(Boolean);

    out.push({
      title: title || "Role",
      company,
      location,
      startDate: startDate || "—",
      endDate: endDate || "—",
      bullets,
    });
  }

  return out.filter((e) => e.title || e.company || e.bullets.length);
}

function parseProjectsBlock(block: string): NonNullable<ResumeData["projects"]> {
  const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
  const out: NonNullable<ResumeData["projects"]> = [];

  for (const line of lines) {
    const cleaned = line.replace(/^[•\-]\s*/, "");
    const sep = cleaned.match(/\s[—–-]\s/);
    if (sep && sep.index !== undefined) {
      const name = cleaned.slice(0, sep.index).trim();
      const description = cleaned.slice(sep.index + sep[0].length).trim();
      out.push({ name, description });
    } else {
      out.push({ name: cleaned, description: "" });
    }
  }

  return out;
}

function parseSkillsBlock(block: string): ResumeData["skillCategories"] {
  const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
  const categories: ResumeData["skillCategories"] = [];

  for (const line of lines) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const cat = line.slice(0, idx).trim();
    const items = line
      .slice(idx + 1)
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    categories.push({ category: cat, items });
  }

  if (categories.length === 0 && block.trim()) {
    categories.push({
      category: "Skills",
      items: block
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    });
  }

  return categories;
}

function parseLanguagesBlock(block: string): ResumeData["languages"] {
  const lines = block.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const out: NonNullable<ResumeData["languages"]> = [];

  for (const line of lines) {
    const m = line.match(/^(.+?)\s*[—–-]\s*(.+)$/);
    if (m) {
      out.push({ language: m[1].trim(), level: m[2].trim() });
    } else {
      out.push({ language: line });
    }
  }

  return out;
}

function parseCertificationsBlock(block: string): string[] {
  return block
    .split("\n")
    .map((l) => l.replace(/^[•\-]\s*/, "").trim())
    .filter(Boolean);
}

function resumeDataParseLoose(data: ResumeData): ResumeData {
  const parsed = resumeDataSchema.safeParse(data);
  if (parsed.success) return parsed.data;

  return {
    ...data,
    experience: data.experience?.length
      ? data.experience
      : [
          {
            title: "Experience",
            company: "",
            startDate: "",
            endDate: "",
            bullets: [],
          },
        ],
    education: data.education?.length
      ? data.education
      : [
          {
            degree: "Education",
            institution: "",
          },
        ],
    skillCategories:
      data.skillCategories?.length > 0
        ? data.skillCategories
        : [{ category: "Skills", items: [] }],
    links: data.links ?? [],
  };
}

function resumeDataSchemaParse(data: ResumeData): ResumeData {
  const parsed = resumeDataSchema.safeParse(data);
  if (parsed.success) return parsed.data;
  return resumeDataParseLoose(data);
}

export function parseResumeHeuristic(raw: string): ResumeData {
  const sections = splitIntoSections(raw);
  const header = parseHeader(sections.headerLines);

  const education = parseEducationBlock(sections.education);
  const experience = parseExperienceBlock(sections.experience);

  const projects =
    sections.projects.trim().length > 0
      ? parseProjectsBlock(sections.projects)
      : undefined;

  const skillCategories = parseSkillsBlock(sections.skills);

  const languages =
    sections.languages.trim().length > 0
      ? parseLanguagesBlock(sections.languages)
      : undefined;

  const certifications =
    sections.certifications.trim().length > 0
      ? parseCertificationsBlock(sections.certifications)
      : undefined;

  const summary =
    sections.profile.trim() ||
    "Professional summary — refine via AI or edit pasted PROFILE section.";

  return sanitizeResumeData(
    resumeDataSchemaParse({
      ...header,
      headline: undefined,
      summary,
      experience,
      education,
      skillCategories,
      projects,
      certifications,
      languages,
    }),
  );
}
