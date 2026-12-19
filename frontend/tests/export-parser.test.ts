import test from "node:test";
import assert from "node:assert/strict";
import {
  CURATED_SAMPLE_QUESTIONS,
  SAMPLE_CSV_SNIPPET,
  parseAiShareCsvExport,
  parseAiShareExport,
  parseAiShareJsonExport,
  parseCsvRows,
} from "../lib/export-parser.ts";
import {
  extractUniquePapersFromQuestions,
  formatAPABibliography,
  formatBibTeXBibliography,
  formatRISBibliography,
} from "../lib/citations.ts";
import { generateMarkdownCodebook } from "../lib/codebook-markdown.ts";

test("parseCsvRows handles RFC 4180 quoted commas, escaped quotes, multiline wording, and UTF-8 BOM", () => {
  const csv =
    '\uFEFFid,question_text,response_scale\r\n' +
    'rec1,"How do you view ""Narrow"" AI,\nin daily life?","1 Disagree, 2 Neutral, 3 Agree"\r\n' +
    'rec2,"Simple question",Yes/No\n';

  const rows = parseCsvRows(csv);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], ["id", "question_text", "response_scale"]);
  assert.equal(rows[1][0], "rec1");
  assert.equal(rows[1][1], 'How do you view "Narrow" AI,\nin daily life?');
  assert.equal(rows[1][2], "1 Disagree, 2 Neutral, 3 Agree");
  assert.equal(rows[2][1], "Simple question");
});

test("parseAiShareCsvExport strips formula injection, preserves diacritics, and ignores internal coder columns", () => {
  const csv = [
    "id,question_text,country,year,paper_title,paper_authors,Coder,Created By,Internal Notes",
    'rec1,"=HYPERLINK(""http://evil"") How much do you trust AI?",Germany,2023,"AI Trust Study","Müller, Lukas; García-López, Sofía","coder@purdue.edu","Admin","Secret note"',
    'rec2,"+1+1 Rate AI safety\nacross healthcare.","United States",2024,"Medical AI Survey","Okafor, Chinedu","coder2@purdue.edu","Admin","Draft"',
  ].join("\r\n");

  const parsed = parseAiShareCsvExport(csv);
  assert.equal(parsed.format, "csv");
  assert.equal(parsed.questions.length, 2);
  assert.ok(parsed.warnings.some((w) => w.includes("Ignored internal-only column")));

  assert.ok(!parsed.questions[0].question_text?.startsWith("="));
  assert.ok(parsed.questions[0].question_text?.includes("How much do you trust AI?"));
  assert.equal(
    parsed.questions[0].paper_authors,
    "Müller, Lukas; García-López, Sofía"
  );
  assert.ok(!parsed.questions[1].question_text?.startsWith("+"));
  assert.ok(parsed.questions[1].question_text?.includes("across healthcare."));

  // Verify no coder PII leaks into serialized record
  const serialized = JSON.stringify(parsed.questions);
  assert.ok(!serialized.includes("coder@purdue.edu"));
  assert.ok(!serialized.includes("Secret note"));
});

test("parseAiShareJsonExport handles /api/export/questions.json, /api/papers, and raw Airtable dumps", () => {
  // 1. /api/export/questions.json shape
  const exportJson = JSON.stringify({
    questions: [
      {
        id: "recQ1",
        question_text: "Will AI create more jobs than it eliminates?",
        country: "United States",
        year: 2024,
        category: "General AI",
        topics: ["Employment", "Governance"],
        paper_id: "recP1",
        paper_title: "Workforce Attitudes Toward AI",
        paper_doi: "10.1000/ai.2024.1",
      },
    ],
    total: 1,
  });
  const resExport = parseAiShareJsonExport(exportJson);
  assert.equal(resExport.questions.length, 1);
  assert.equal(resExport.questions[0].paper_doi, "10.1000/ai.2024.1");

  // 2. /api/papers shape
  const papersJson = JSON.stringify({
    papers: [
      {
        id: "recP9",
        document_id: "D0999",
        title: "Global AI Opinion Survey",
        authors: "Ipsos",
        year: 2024,
        source_organization: "Ipsos",
      },
    ],
    total: 1,
  });
  const resPapers = parseAiShareJsonExport(papersJson);
  assert.equal(resPapers.papers.length, 1);
  assert.equal(resPapers.papers[0].document_id, "D0999");

  // 3. Raw Airtable cache format (like sample_q.json) with internal Coder object stripped
  const rawAirtable = JSON.stringify({
    key: "questions:all",
    count: 1,
    data: [
      {
        id: "recRaw1",
        fields: {
          Question: "AI systems should be audited by independent regulators.",
          "Response Type": "Likert scale",
          "Response Option": "1 Strongly disagree, 5 Strongly agree",
          "Response Choice": "5",
          "Survey ID (from Survey-level Information)": ["D0999S1"],
          "Question Topic 1": "General AI",
          "Question Topic 2": ["Chatbots"],
          "Question Topic 3": ["Governance"],
          "Construct of Interest": "Attitude",
          Coder: { id: "usr1", email: "private@purdue.edu", name: "Private Coder" },
          "Created By": { id: "usr1", email: "private@purdue.edu" },
        },
      },
    ],
  });
  const resRaw = parseAiShareJsonExport(rawAirtable);
  assert.equal(resRaw.questions.length, 1);
  assert.equal(resRaw.questions[0].survey_code, "D0999S1");
  assert.deepEqual(resRaw.questions[0].technology, ["Chatbots"]);
  assert.ok(!JSON.stringify(resRaw).includes("private@purdue.edu"));
});

test("end-to-end SAMPLE_CSV_SNIPPET pipeline maintains BibTeX/RIS/APA/Codebook citation key parity", () => {
  const parsed = parseAiShareExport(SAMPLE_CSV_SNIPPET, "questions.csv");
  assert.equal(parsed.format, "csv");
  assert.equal(parsed.questions.length, 2);

  const extracted = extractUniquePapersFromQuestions(parsed.questions);
  assert.equal(extracted.papers.length, 2);

  const bibtex = formatBibTeXBibliography(extracted.papers, {
    exportDate: "2026-12-19",
  });
  const ris = formatRISBibliography(extracted.papers);
  const apa = formatAPABibliography(extracted.papers, {
    exportDate: "2026-12-19",
  });
  const codebook = generateMarkdownCodebook(parsed.questions, {
    citationKeysByQuestionId: extracted.citationKeysByQuestionId,
    generatedAt: "2026-12-19",
  });

  for (const key of Object.values(extracted.citationKeysByQuestionId)) {
    assert.ok(bibtex.includes(`{${key},`), `Missing key ${key} in BibTeX`);
    assert.ok(ris.includes(`ID  - ${key}\n`), `Missing key ${key} in RIS`);
    assert.ok(
      codebook.markdown.includes(`\`@${key}\``),
      `Missing key @${key} in Markdown codebook`
    );
  }
  assert.ok(apa.includes("Müller, L."));
  assert.ok(apa.includes("Kim, J."));
});

test("parseAiShareExport rejects empty text, invalid JSON, and header-only CSV cleanly", () => {
  assert.throws(() => parseAiShareExport("   "), /Paste or upload/);
  assert.throws(() => parseAiShareExport("{not-valid-json", "x.json"), /Invalid JSON/);
  assert.throws(() => parseAiShareCsvExport("id,question_text\n"), /at least one data row/);
});

test("CURATED_SAMPLE_QUESTIONS contains real-schema fields and zero internal coder PII", () => {
  assert.ok(CURATED_SAMPLE_QUESTIONS.length >= 5);
  const serialized = JSON.stringify(CURATED_SAMPLE_QUESTIONS);
  assert.ok(!serialized.includes("@purdue.edu"));
  assert.ok(!serialized.includes("@gmail.com"));
  for (const q of CURATED_SAMPLE_QUESTIONS) {
    assert.ok(q.id);
    assert.ok(q.question_text);
    assert.ok(q.response_scale);
    assert.ok(q.country);
    assert.ok(q.year);
    assert.ok(q.paper_title);
  }
});
