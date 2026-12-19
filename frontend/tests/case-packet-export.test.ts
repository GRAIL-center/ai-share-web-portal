import test from "node:test";
import assert from "node:assert/strict";
import {
  escapeCsvCell,
  generateCasePacket,
  generateScenarioMatrixCsv,
} from "../lib/case-packet-export.ts";
import {
  CURATED_SCENARIO_CASES,
  DEFAULT_SELECTED_CASE_IDS,
  resolveSelectedCases,
  type ScenarioCase,
} from "../lib/scenario-matrix.ts";
import { parseCsvRows } from "../lib/export-parser.ts";

test("generateCasePacket produces GFM comparison table, case summaries, deliberation prompts, APA & BibTeX citations, and rights notice", () => {
  const selected = resolveSelectedCases(
    DEFAULT_SELECTED_CASE_IDS,
    CURATED_SCENARIO_CASES
  );
  const result = generateCasePacket(selected, {
    guideTitle: "AI Governance Seminar Case Packet",
    courseContext: "POL 429, Week 6",
    generatedAt: "2026-12-19",
  });

  assert.ok(result.markdown.includes("# AI Governance Seminar Case Packet"));
  assert.ok(result.markdown.includes("**Course / Seminar:** POL 429, Week 6"));
  assert.ok(result.markdown.includes("**Generated:** 2026-12-19"));
  assert.ok(
    result.markdown.includes(
      "## 1. Side-by-Side Scenario and Stakeholder Comparison Matrix"
    )
  );
  assert.ok(
    result.markdown.includes("## 2. Case Summaries and Survey Constructs")
  );
  assert.ok(
    result.markdown.includes("## 3. Structured Classroom Deliberation Prompts")
  );
  assert.ok(
    result.markdown.includes("## 4. Academic Citations (APA 7th and BibTeX)")
  );
  assert.ok(result.markdown.includes("```bibtex"));
  assert.ok(result.markdown.includes("Apache License 2.0"));
  assert.ok(result.paperCount >= 2);
});

test("generateCasePacket maintains citation key parity between Markdown table, BibTeX entries, and CSV export", () => {
  const selected = CURATED_SCENARIO_CASES.slice(0, 3);
  const result = generateCasePacket(selected, { generatedAt: "2026-12-19" });

  for (const c of selected) {
    const key = result.citationKeysByCaseId[c.id];
    assert.ok(key, `Missing citation key for ${c.code}`);
    assert.ok(
      result.markdown.includes(`\`@${key}\``),
      `Markdown missing @${key}`
    );
    assert.ok(
      result.markdown.includes(`{${key},`),
      `BibTeX block missing entry {${key},`
    );
    assert.ok(result.csv.includes(key), `CSV missing citation key ${key}`);
  }
});

test("generateCasePacket output contains zero em dashes across all curated scenarios", () => {
  const selected = CURATED_SCENARIO_CASES.slice(0, 6);
  const result = generateCasePacket(selected, { generatedAt: "2026-12-19" });
  assert.ok(
    !result.markdown.includes("\u2014"),
    "Generated case-packet Markdown must not contain em dashes"
  );
});

test("generateCasePacket respects section toggles cleanly", () => {
  const selected = CURATED_SCENARIO_CASES.slice(0, 2);
  const minimal = generateCasePacket(selected, {
    generatedAt: "2026-12-19",
    includeCitations: false,
    includeDeliberationPrompts: false,
    includeLicenseNotice: false,
  });

  assert.ok(!minimal.markdown.includes("Structured Classroom Deliberation Prompts"));
  assert.ok(!minimal.markdown.includes("Academic Citations"));
  assert.ok(!minimal.markdown.includes("Apache License 2.0"));
});

test("generateCasePacket handles fewer than 2 selected cases gracefully", () => {
  const oneCase = CURATED_SCENARIO_CASES.slice(0, 1);
  const result = generateCasePacket(oneCase, { generatedAt: "2026-12-19" });
  assert.ok(result.markdown.includes("Select at least 2 AI SHARE scenario cases"));
});

test("generateCasePacket escapes pipes, newlines, HTML tags, and formula prefixes in GFM table cells", () => {
  const hostileCase: ScenarioCase = {
    ...CURATED_SCENARIO_CASES[0],
    id: "hostile-1",
    code: "CASE-HOSTILE",
    title: "=CMD('calc') | <script>alert(1)</script>\nLine two",
    domain: "Transport | Safety",
    questionText: "<img src=x onerror=alert(1)>\nSecond line",
  };
  const result = generateCasePacket([hostileCase, CURATED_SCENARIO_CASES[1]], {
    guideTitle: "<script>bad</script> Seminar Guide",
    generatedAt: "2026-12-19",
  });

  assert.ok(!result.markdown.includes("<script>"));
  assert.ok(!result.markdown.includes("<img "));
  assert.ok(result.markdown.includes("&lt;script&gt;"));
  assert.ok(result.markdown.includes("\\|"));

  const tableLines = result.markdown
    .split("\n")
    .filter((line) => line.startsWith("| "));
  assert.ok(tableLines.length >= 10);
  // Every GFM row must have identical unescaped pipe counts
  for (const row of tableLines) {
    const unescapedPipes = row.replace(/\\\|/g, "").split("|").length - 1;
    assert.equal(unescapedPipes, 4, `Unexpected pipe count in row: ${row}`);
  }
});

test("escapeCsvCell obeys RFC 4180 quoting and neutralizes spreadsheet formula injection", () => {
  assert.equal(escapeCsvCell("plain text"), "plain text");
  assert.equal(escapeCsvCell("a, b"), '"a, b"');
  assert.equal(escapeCsvCell('say "hello"'), '"say ""hello"""');
  assert.equal(escapeCsvCell("line1\nline2"), '"line1\nline2"');

  // Formula triggers neutralized
  assert.equal(escapeCsvCell('=HYPERLINK("http://evil")'), '"HYPERLINK(""http://evil"")"');
  assert.equal(escapeCsvCell("+1+1"), "1+1");
  assert.equal(escapeCsvCell("@SUM(A1:A2)"), "SUM(A1:A2)");
  assert.equal(escapeCsvCell("-CMD|' /C calc'!A0"), "CMD|' /C calc'!A0");
  assert.equal(escapeCsvCell("\t=1+1"), "1+1");

  // Normal negative integer preserved
  assert.equal(escapeCsvCell("-5"), "-5");
});

test("generateScenarioMatrixCsv produces RFC 4180 CSV that round-trips cleanly through parseCsvRows", () => {
  const selected = CURATED_SCENARIO_CASES.slice(0, 4);
  const csv = generateScenarioMatrixCsv(selected);
  const rows = parseCsvRows(csv);

  assert.equal(rows.length, selected.length + 1);
  const headerCount = rows[0].length;
  assert.equal(headerCount, 20);
  for (const row of rows) {
    assert.equal(row.length, headerCount);
  }
  assert.equal(rows[1][0], selected[0].code);
  assert.equal(rows[4][0], selected[3].code);
});
