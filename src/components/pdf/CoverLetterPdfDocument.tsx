import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
} from "@react-pdf/renderer";
import type { CoverLetterData } from "@/lib/schemas";

const styles = StyleSheet.create({
  page: {
    paddingTop: 56,
    paddingBottom: 56,
    paddingHorizontal: 56,
    fontSize: 11,
    fontFamily: "Helvetica",
    color: "#111111",
    lineHeight: 1.45,
  },
  meta: {
    marginBottom: 16,
    fontSize: 11,
  },
  recipient: {
    marginBottom: 18,
    fontSize: 11,
  },
  greeting: {
    marginBottom: 12,
  },
  paragraph: {
    marginBottom: 12,
    textAlign: "justify",
  },
  closingBlock: {
    marginTop: 10,
  },
  closing: {
    marginBottom: 22,
  },
  signature: {
    fontFamily: "Helvetica-Bold",
  },
});

export function CoverLetterPdfDocument({
  data,
}: {
  data: CoverLetterData;
}) {
  return (
    <Document title="Cover letter">
      <Page size="LETTER" style={styles.page} wrap>
        <Text style={styles.meta}>{data.date}</Text>
        {data.recipientLine ? (
          <Text style={styles.recipient}>{data.recipientLine}</Text>
        ) : null}
        <Text style={styles.greeting}>{data.greeting}</Text>
        {data.paragraphs.map((p, i) => (
          <Text key={i} style={styles.paragraph}>
            {p}
          </Text>
        ))}
        <View style={styles.closingBlock}>
          <Text style={styles.closing}>{data.closing}</Text>
          <Text style={styles.signature}>{data.signatureName}</Text>
        </View>
      </Page>
    </Document>
  );
}
