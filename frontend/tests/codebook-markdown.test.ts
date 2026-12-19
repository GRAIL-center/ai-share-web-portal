import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCodebookStats,
  escapeHtmlTags,
  escapeMarkdownTableCell,
  formatMarkdownBlockquote,
  generateMarkdownCodebook,
  stripFormulaInjection,
  type CodebookQuestionInput,
} from "../lib/codebook-markdown.ts";

test("stripFormulaInjection neutralizes Excel/Sheets formulas while preserving normal values", () => {
  assert.equal(
    stripFormulaInjection('=HYPERLINK("http://evil.example","Click")'),
    'HYPERLINK("http://evil.example","Click")'
  );
  assert.equal(stripFormulaInjection("+CMD|' /C calc'!A0"), "CMD|' /C calc'!A0");
  assert.equal(stripFormulaInjection("@SUM(A1:A10)"), "SUM(A1:A10)");
  assert.equal(stripFormulaInjection("-2+3"), "2+3");
  assert.equal(stripFormulaInjection("\t=1+1"), "1+1");
  assert.equal(stripFormulaInjection("'=IMPORTXML(A1)"), "IMPORTXML(A1)");

  // Legitimate negative scale anchors and regular wording must be preserved
  assert.equal(stripFormulaInjection("-5 Strongly disagree"), "-5 Strongly disagree");
  assert.equal(stripFormulaInjection("-2"), "-2");
  assert.equal(
    stripFormulaInjection("How much do you trust AI?"),
    "How much do you trust AI?"
  );
});

test("escapeMarkdownTableCell escapes pipes, backslashes, newlines, HTML tags, and formulas", () => {
  const cell = escapeMarkdownTableCell(
    "=1+1 Option A | Option B \\ C\n<script>alert('xss')</script>"
  );
  assert.ok(!cell.includes("\n"));
  assert.ok(!cell.startsWith("="));
  assert.ok(cell.includes("\\|"));
  assert.ok(cell.includes("\\\\"));
  assert.ok(!cell.includes("<script>"));
  assert.ok(cell.includes("&lt;script&gt;"));
});

test("escapeHtmlTags and formatMarkdownBlockquote prevent raw HTML injection across multiline items", () => {
  assert.equal(
    escapeHtmlTags('<img src=x onerror="alert(1)">'),
    '&lt;img src=x onerror="alert(1)"&gt;'
  );

  const bq = formatMarkdownBlockquote("Line 1 with <b>tag</b>\r\nLine 2 wording");
  assert.equal(bq, "> Line 1 with &lt;b&gt;tag&lt;/b&gt;\n> Line 2 wording");
});

test("generateMarkdownCodebook produces GFM table, per-item blocks, cross-walk, and license distinction", () => {
  const questions: CodebookQuestionInput[] = [
    {
      id: "rec0055",
      question_id: "Q1",
      survey_code: "D0381S1",
      question_text: "Do you trust AI | automated cars?\nPlease rate below.",
      response_type: "Likert scale",
      response_choices: "5",
      response_scale: "1 Strongly disagree, 5 Strongly agree",
      dont_know_option: "No Don't Know option",
      construct: "Attitude",
      respondent_group: "General public",
      setting_target: ["Transportation"],
      country: "United States, Germany",
      year: 2021,
      fieldwork_date: "2020-11",
      sample_size: 1640,
      category: "Narrow AI",
      topics: ["Safety", "Trust"],
      technology: ["Autonomous vehicles"],
      paper_id: "recP1",
      document_id: "D0381",
      paper_title: "Cross-National Perceptions of Automated Vehicles",
      paper_doi: "10.1016/j.trf.2021.00001",
    },
    {
      id: "rec0088",
      question_id: "Q2",
      survey_code: "D0527S1",
      question_text: "=HYPERLINK(\"bad\") Algorithmic news <script>x</script>",
      response_type: "Binary choice",
      response_scale: "Yes, No",
      respondent_group: "News consumers",
      country: "United Kingdom",
      year: 2023,
      topics: ["Bias"],
      paper_id: "recP2",
      document_id: "D0527",
      paper_title: "Algorithmic News Curation",
      paper_link: "https://www.pewresearch.org/internet/",
    },
  ];

  const result = generateMarkdownCodebook(questions, {
    title: "Pre-Analysis Plan Survey Appendix",
    sourceLabel: "Imported AI SHARE Export (questions.csv)",
    generatedAt: "2026-12-19",
    citationKeysByQuestionId: {
      rec0055: "muller2021cross",
      rec0088: "pewresearchcenter2023algorithmic",
    },
  });

  assert.equal(result.stats.questionCount, 2);
  assert.equal(result.stats.studyCount, 2);
  assert.deepEqual(result.stats.countries, [
    "Germany",
    "United Kingdom",
    "United States",
  ]);
  assert.equal(result.stats.yearMin, 2021);
  assert.equal(result.stats.yearMax, 2023);

  const md = result.markdown;
  assert.ok(md.includes("# Pre-Analysis Plan Survey Appendix"));
  assert.ok(md.includes("## Data Dictionary Overview"));
  assert.ok(md.includes("## Item-by-Item Codebook"));
  assert.ok(md.includes("## Study Citation Cross-Walk"));
  assert.ok(md.includes("## Attribution, License & Data Rights"));

  // Check required GFM table headers
  assert.ok(
    md.includes(
      "| Variable / Question ID | Exact Question Wording | Response Scale / Options | Respondent Group | Country / Geography | Survey Year | Topic / Technology Tags | Source Study | Citation Key |"
    )
  );

  // Check every data row inside Data Dictionary Overview stays strictly single-line with escaped pipe
  const overviewStart = md.indexOf("## Data Dictionary Overview");
  const itemStart = md.indexOf("## Item-by-Item Codebook");
  const overviewSection = md.slice(overviewStart, itemStart);
  assert.ok(overviewSection.includes("Do you trust AI \\| automated cars? Please rate below."));
  assert.ok(!overviewSection.includes("<script>"));
  assert.ok(overviewSection.includes("&lt;script&gt;"));
  assert.ok(overviewSection.includes("`@muller2021cross`"));
  assert.ok(overviewSection.includes("`@pewresearchcenter2023algorithmic`"));

  // Check License & Data Rights distinction from README.md
  assert.ok(md.includes("Apache License 2.0"));
  assert.ok(
    md.includes("does **not** grant rights to indexed survey instruments or question wording")
  );
});

test("generateMarkdownCodebook respects empty inputs and section toggles", () => {
  const empty = generateMarkdownCodebook([], {
    includeAttributionFooter: false,
  });
  assert.equal(empty.stats.questionCount, 0);
  assert.ok(empty.markdown.includes("No survey questions selected for export."));
  assert.ok(!empty.markdown.includes("Apache License 2.0"));

  const statsOnly = computeCodebookStats([
    { id: "1", country: "Canada", year: 2024, paper_id: "p1" },
  ]);
  assert.equal(statsOnly.yearMin, 2024);
  assert.equal(statsOnly.yearMax, 2024);
});
