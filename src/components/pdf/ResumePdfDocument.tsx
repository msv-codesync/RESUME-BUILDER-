import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
} from "@react-pdf/renderer";
import type { ResumeData } from "@/lib/schemas";

const styles = StyleSheet.create({
  page: {
    paddingTop: 42,
    paddingBottom: 46,
    paddingHorizontal: 44,
    fontSize: 9.5,
    fontFamily: "Helvetica",
    color: "#111111",
    lineHeight: 1.35,
  },
  name: {
    fontFamily: "Helvetica-Bold",
    fontSize: 17,
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  headline: {
    fontSize: 10,
    marginBottom: 6,
    color: "#333333",
  },
  contact: {
    fontSize: 9,
    marginBottom: 10,
    color: "#222222",
  },
  sectionTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10.5,
    marginTop: 8,
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    borderBottomWidth: 0.7,
    borderBottomColor: "#cccccc",
    paddingBottom: 2,
  },
  paragraph: {
    marginBottom: 6,
    textAlign: "justify",
  },
  jobTitleRow: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10,
    marginTop: 5,
  },
  jobMeta: {
    fontSize: 9,
    color: "#333333",
    marginBottom: 3,
  },
  bullet: {
    flexDirection: "row",
    marginBottom: 2,
    paddingLeft: 4,
  },
  bulletGlyph: {
    width: 10,
    fontSize: 9,
  },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    textAlign: "justify",
  },
  skillCategory: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    marginTop: 3,
  },
  skillItems: {
    fontSize: 9.5,
    marginBottom: 2,
    textAlign: "justify",
  },
  projectLine: {
    marginBottom: 3,
    fontSize: 9.5,
    textAlign: "justify",
  },
});

function ContactLine({ data }: { data: ResumeData }) {
  const parts: string[] = [];
  if (data.location) parts.push(data.location);
  if (data.phone) parts.push(data.phone);
  if (data.email) parts.push(data.email);
  const line = [...parts, ...(data.links ?? [])].join(" | ");
  return line ? <Text style={styles.contact}>{line}</Text> : null;
}

export function ResumePdfDocument({ data }: { data: ResumeData }) {
  return (
    <Document title={`Resume — ${data.fullName}`}>
      <Page size="LETTER" style={styles.page} wrap>
        <Text style={styles.name}>{data.fullName}</Text>
        {data.headline ? (
          <Text style={styles.headline}>{data.headline}</Text>
        ) : null}
        <ContactLine data={data} />

        <Text style={styles.sectionTitle}>Professional summary</Text>
        <Text style={styles.paragraph}>{data.summary}</Text>

        <Text style={styles.sectionTitle}>Experience</Text>
        {data.experience.map((job, idx) => (
          <View key={`${job.title}-${idx}`} wrap={false}>
            <Text style={styles.jobTitleRow}>
              {job.title}
              {job.company ? ` — ${job.company}` : ""}
            </Text>
            <Text style={styles.jobMeta}>
              {[job.location, `${job.startDate} – ${job.endDate}`]
                .filter(Boolean)
                .join(" | ")}
            </Text>
            {job.bullets.map((b, i) => (
              <View key={i} style={styles.bullet}>
                <Text style={styles.bulletGlyph}>•</Text>
                <Text style={styles.bulletText}>{b}</Text>
              </View>
            ))}
          </View>
        ))}

        <Text style={styles.sectionTitle}>Education</Text>
        {data.education.map((edu, idx) => (
          <View key={`${edu.degree}-${idx}`} style={{ marginBottom: 5 }}>
            <Text style={styles.jobTitleRow}>{edu.degree}</Text>
            <Text style={styles.jobMeta}>
              {[
                edu.institution,
                [edu.startDate, edu.endDate].filter(Boolean).join(" – "),
              ]
                .filter(Boolean)
                .join(" | ")}
            </Text>
            {(edu.highlights ?? []).map((h, i) => (
              <View key={i} style={styles.bullet}>
                <Text style={styles.bulletGlyph}>•</Text>
                <Text style={styles.bulletText}>{h}</Text>
              </View>
            ))}
          </View>
        ))}

        <Text style={styles.sectionTitle}>Skills</Text>
        {data.skillCategories.map((cat, idx) => (
          <View key={`${cat.category}-${idx}`}>
            <Text style={styles.skillCategory}>{cat.category}</Text>
            <Text style={styles.skillItems}>{cat.items.join(", ")}</Text>
          </View>
        ))}

        {data.projects?.length ? (
          <>
            <Text style={styles.sectionTitle}>Projects</Text>
            {data.projects.map((p, idx) => (
              <Text key={idx} style={styles.projectLine}>
                <Text style={{ fontFamily: "Helvetica-Bold" }}>{p.name}</Text>
                {p.description ? ` — ${p.description}` : ""}
              </Text>
            ))}
          </>
        ) : null}

        {data.certifications?.length ? (
          <>
            <Text style={styles.sectionTitle}>Certifications</Text>
            {data.certifications.map((c, idx) => (
              <View key={idx} style={styles.bullet}>
                <Text style={styles.bulletGlyph}>•</Text>
                <Text style={styles.bulletText}>{c}</Text>
              </View>
            ))}
          </>
        ) : null}

        {data.languages?.length ? (
          <>
            <Text style={styles.sectionTitle}>Languages</Text>
            <Text style={styles.skillItems}>
              {data.languages
                .map((l) =>
                  l.level ? `${l.language} (${l.level})` : l.language,
                )
                .join(" • ")}
            </Text>
          </>
        ) : null}
      </Page>
    </Document>
  );
}
