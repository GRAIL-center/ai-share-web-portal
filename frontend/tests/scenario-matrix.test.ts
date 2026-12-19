import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_CORE_THEMES,
  buildScenarioCasesFromQuestions,
  computeMatrixComparisonSummary,
  CURATED_SCENARIO_CASES,
  DEFAULT_SELECTED_CASE_IDS,
  filterScenarioCases,
  getAvailableConstructs,
  getAvailableDomains,
  MATRIX_MAX_SELECTION,
  resolveSelectedCases,
  toggleScenarioSelection,
} from "../lib/scenario-matrix.ts";
import {
  CURATED_SAMPLE_QUESTIONS,
  parseAiShareCsvExport,
  SAMPLE_CSV_SNIPPET,
} from "../lib/export-parser.ts";

test("CURATED_SCENARIO_CASES covers all five AI SHARE core themes with zero em dashes and zero fabricated percentages", () => {
  assert.equal(CURATED_SCENARIO_CASES.length, 8);

  const coveredThemes = new Set(CURATED_SCENARIO_CASES.flatMap((c) => c.themes));
  for (const theme of ALL_CORE_THEMES) {
    assert.ok(coveredThemes.has(theme), `Expected core theme "${theme}" to be covered`);
  }

  // First 5 cases map 1:1 to CURATED_SAMPLE_QUESTIONS
  for (let i = 0; i < CURATED_SAMPLE_QUESTIONS.length; i += 1) {
    assert.equal(CURATED_SCENARIO_CASES[i].id, CURATED_SAMPLE_QUESTIONS[i].id);
    assert.equal(CURATED_SCENARIO_CASES[i].provenance, "curated-sample");
  }

  for (const c of CURATED_SCENARIO_CASES) {
    const prose = [
      c.title,
      c.domain,
      c.respondentGroup,
      ...c.affectedStakeholders,
      ...c.governanceDimensions,
      ...c.riskFactors,
      ...c.deliberationPrompts,
    ].join(" ");
    assert.ok(!prose.includes("\u2014"), `Found em dash in case ${c.code}`);
    assert.ok(!/\b\d{1,3}%/.test(prose), `Found fabricated percentage in case ${c.code}`);
    assert.ok(c.deliberationPrompts.length >= 2);
  }
});

test("filterScenarioCases filters accurately by theme, domain, construct, and keyword", () => {
  const privacyCases = filterScenarioCases(CURATED_SCENARIO_CASES, {
    theme: "Privacy",
  });
  assert.equal(privacyCases.length, 2);
  assert.ok(privacyCases.every((c) => c.themes.includes("Privacy")));

  const transportCases = filterScenarioCases(CURATED_SCENARIO_CASES, {
    domain: "Transportation",
  });
  assert.equal(transportCases.length, 2);
  assert.ok(transportCases.every((c) => c.domain === "Transportation"));

  const beliefGov = filterScenarioCases(CURATED_SCENARIO_CASES, {
    theme: "Governance",
    construct: "Belief",
  });
  assert.equal(beliefGov.length, 2);
  assert.deepEqual(
    beliefGov.map((c) => c.code),
    ["CASE-AV-LIAB", "CASE-GOV-DECISION"]
  );

  const queryMatch = filterScenarioCases(CURATED_SCENARIO_CASES, {
    query: "journalism",
  });
  assert.equal(queryMatch.length, 1);
  assert.equal(queryMatch[0].code, "CASE-NEWS-BIAS");

  const empty = filterScenarioCases(CURATED_SCENARIO_CASES, {
    query: "nonexistent-keyword-xyz",
  });
  assert.equal(empty.length, 0);
});

test("toggleScenarioSelection enforces max 6 cases and toggles existing cases cleanly", () => {
  const start = DEFAULT_SELECTED_CASE_IDS.slice(0, 2);
  const added = toggleScenarioSelection(start, CURATED_SCENARIO_CASES[2].id);
  assert.equal(added.action, "added");
  assert.equal(added.nextIds.length, 3);

  const removed = toggleScenarioSelection(added.nextIds, start[0]);
  assert.equal(removed.action, "removed");
  assert.equal(removed.nextIds.length, 2);

  const sixIds = CURATED_SCENARIO_CASES.slice(0, MATRIX_MAX_SELECTION).map(
    (c) => c.id
  );
  const capped = toggleScenarioSelection(sixIds, CURATED_SCENARIO_CASES[6].id);
  assert.equal(capped.action, "limit-reached");
  assert.equal(capped.nextIds.length, MATRIX_MAX_SELECTION);
});

test("resolveSelectedCases deduplicates, preserves order, and caps at maxSelection", () => {
  const ids = [
    CURATED_SCENARIO_CASES[3].id,
    CURATED_SCENARIO_CASES[0].id,
    CURATED_SCENARIO_CASES[3].id,
    "unknown-id",
    CURATED_SCENARIO_CASES[1].id,
  ];
  const resolved = resolveSelectedCases(ids, CURATED_SCENARIO_CASES, 2);
  assert.deepEqual(
    resolved.map((c) => c.id),
    [CURATED_SCENARIO_CASES[3].id, CURATED_SCENARIO_CASES[0].id]
  );
});

test("computeMatrixComparisonSummary calculates shared vs distinct themes and constructs", () => {
  const selected = [
    CURATED_SCENARIO_CASES[0], // Safety, Transportation, Attitude
    CURATED_SCENARIO_CASES[4], // Governance & Safety, Transportation, Belief
    CURATED_SCENARIO_CASES[6], // Privacy, Governance, Bias, Public spaces, Attitude
  ];
  const summary = computeMatrixComparisonSummary(selected);
  assert.equal(summary.caseCount, 3);
  assert.deepEqual(summary.domains, ["Transportation", "Public spaces"]);
  assert.ok(summary.sharedThemes.includes("Safety"));
  assert.ok(summary.sharedThemes.includes("Governance"));
  assert.ok(summary.distinctThemes.includes("Privacy"));
  assert.ok(summary.distinctThemes.includes("Bias"));
  assert.deepEqual(summary.constructs, ["Attitude", "Belief"]);
  assert.deepEqual(summary.responseTypes, ["Likert scale", "Binary choice"]);
});

test("buildScenarioCasesFromQuestions converts parsed AI SHARE CSV exports into ScenarioCase records", () => {
  const parsed = parseAiShareCsvExport(SAMPLE_CSV_SNIPPET);
  const built = buildScenarioCasesFromQuestions(parsed.questions);
  assert.equal(built.length, 2);
  assert.equal(built[0].code, "AV_THREAT_1");
  assert.equal(built[0].domain, "Transportation");
  assert.equal(built[0].provenance, "imported-export");
  assert.ok(built[0].themes.includes("Safety"));
  assert.equal(built[1].code, "GENAI_EDU_1");
  assert.ok(built[1].themes.includes("Ethics"));
});

test("getAvailableDomains and getAvailableConstructs return sorted unique values", () => {
  const domains = getAvailableDomains(CURATED_SCENARIO_CASES);
  const constructs = getAvailableConstructs(CURATED_SCENARIO_CASES);
  assert.equal(domains.length, 7);
  assert.deepEqual([...domains].sort((a, b) => a.localeCompare(b)), domains);
  assert.ok(constructs.includes("Attitude"));
  assert.ok(constructs.includes("Belief"));
});
