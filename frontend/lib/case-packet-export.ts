/**
 * Classroom Case-Packet Exporter (GFM Discussion Guide + RFC 4180 CSV Matrix)
 *
 * Pure TypeScript (zero DOM/Node dependencies). Reuses the AI SHARE Citation
 * Studio (`citations.ts`) for APA 7th & BibTeX citation parity and GFM table
 * sanitization (`codebook-markdown.ts`).
 */

import {
  AI_SHARE_DATA_RIGHTS_NOTICE,
  AI_SHARE_PORTAL_ATTRIBUTION,
  AI_SHARE_PORTAL_URL,
  extractUniquePapersFromQuestions,
  formatAPABibliography,
  formatBibTeXBibliography,
} from "./citations.ts";
import {
  escapeMarkdownInline,
  escapeMarkdownTableCell,
  formatMarkdownBlockquote,
  stripFormulaInjection,
} from "./codebook-markdown.ts";
import {
  computeMatrixComparisonSummary,
  MATRIX_MIN_SELECTION,
  type ScenarioCase,
} from "./scenario-matrix.ts";

export interface CasePacketOptions {
  /** Heading title for the Markdown discussion guide. */
  guideTitle?: string;
  /** Optional course, seminar, or workshop label. */
  courseContext?: string;
  /** Deterministic ISO date string (YYYY-MM-DD). */
  generatedAt?: string;
  /** Include APA 7th references and BibTeX citation block. Defaults to true. */
  includeCitations?: boolean;
  /** Include cross-case and per-case seminar deliberation prompts. Defaults to true. */
  includeDeliberationPrompts?: boolean;
  /** Include AI SHARE attribution and Apache-2.0 vs original-rights notice. Defaults to true. */
  includeLicenseNotice?: boolean;
}

export interface CasePacketResult {
  markdown: string;
  csv: string;
  citationKeysByCaseId: Record<string, string>;
  paperCount: number;
}

function safeTableCell(value: string | null | undefined): string {
  const escaped = escapeMarkdownTableCell(value);
  return escaped === "\u2014" ? "Not specified" : escaped;
}

function safeInline(value: string | null | undefined): string {
  const escaped = escapeMarkdownInline(value);
  return escaped === "\u2014" ? "Not specified" : escaped;
}

function formatGeographicScope(c: ScenarioCase): string {
  const parts: string[] = [];
  if (c.country) parts.push(c.country);
  if (c.year !== null) parts.push(String(c.year));
  if (c.sampleSize !== null) parts.push(`n=${c.sampleSize.toLocaleString("en-US")}`);
  return parts.length > 0 ? parts.join("; ") : "Schema template (no empirical wave)";
}

/**
 * Escape a single CSV cell per RFC 4180 while neutralizing spreadsheet formula
 * injection (`=`, `+`, `@`, formula `-`, leading tabs/CR).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  const sanitized = stripFormulaInjection(raw)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
  if (/[",\n]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

/**
 * Generate an RFC 4180 CSV matrix comparing selected AI SHARE scenario cases.
 */
export function generateScenarioMatrixCsv(
  selectedCases: ScenarioCase[],
  citationKeysByCaseId?: Record<string, string>
): string {
  const extracted = citationKeysByCaseId
    ? null
    : extractUniquePapersFromQuestions(selectedCases.map((c) => c.sourceQuestion));
  const keyMap = citationKeysByCaseId ?? extracted?.citationKeysByQuestionId ?? {};

  const headers = [
    "case_code",
    "title",
    "provenance",
    "domain",
    "technology",
    "core_themes",
    "respondent_group",
    "affected_stakeholders",
    "governance_dimensions",
    "risk_factors",
    "survey_construct",
    "response_type",
    "response_scale",
    "dont_know_option",
    "country",
    "year",
    "sample_size",
    "question_text",
    "source_study",
    "citation_key",
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const c of selectedCases) {
    const citationKey = keyMap[c.id] ?? "";
    const row = [
      c.code,
      c.title,
      c.provenance,
      c.domain,
      c.technology.join("; "),
      c.themes.join("; "),
      c.respondentGroup,
      c.affectedStakeholders.join("; "),
      c.governanceDimensions.join("; "),
      c.riskFactors.join("; "),
      c.surveyConstruct,
      c.responseType,
      c.responseScale,
      c.dontKnowOption,
      c.country ?? "",
      c.year !== null ? String(c.year) : "",
      c.sampleSize !== null ? String(c.sampleSize) : "",
      c.questionText,
      c.sourceQuestion.paper_title ?? "",
      citationKey,
    ];
    rows.push(row.map(escapeCsvCell).join(","));
  }

  return rows.join("\n");
}

function buildCrossCasePrompts(selectedCases: ScenarioCase[]): string[] {
  const summary = computeMatrixComparisonSummary(selectedCases);
  const prompts: string[] = [];

  if (summary.domains.length >= 2) {
    prompts.push(
      `Compare governance expectations across ${summary.domains.join(", ")}. Which regulatory tools (pre-deployment testing, informed consent, liability rules, or appeal procedures) transfer across these domains, and where do domain-specific harms require separate rules?`
    );
  } else if (summary.domains.length === 1) {
    prompts.push(
      `All selected cases operate within ${summary.domains[0]}. Compare how each survey item isolates a different governance risk or actor responsibility within that same sector.`
    );
  }

  if (summary.constructs.length >= 2) {
    prompts.push(
      `The selected items measure different survey constructs (${summary.constructs.join(", ")}). How do those measurement choices change what policymakers can infer from public responses?`
    );
  } else if (summary.constructs.length === 1) {
    prompts.push(
      `Each selected case measures ${summary.constructs[0]}. What additional construct (such as behavioral intention, institutional trust, or policy support) would a follow-up survey need to test whether respondents act on that view?`
    );
  }

  const respondentGroups = Array.from(
    new Set(selectedCases.map((c) => c.respondentGroup))
  );
  if (respondentGroups.length >= 2) {
    prompts.push(
      `Contrast the respondent populations studied (${respondentGroups.join("; ")}). Whose interests are directly captured in these surveys, and which affected stakeholders remain unmeasured?`
    );
  }

  const responseTypes = summary.responseTypes.filter(
    (r) => r.toLowerCase() !== "not specified"
  );
  if (responseTypes.length >= 1) {
    prompts.push(
      `Inspect the response formats used across these cases (${responseTypes.join(", ")}), including whether a "Don't Know" option is offered. How could scale design influence reported consensus or polarization?`
    );
  }

  return prompts;
}

/**
 * Generate a self-contained GitHub-Flavored Markdown Classroom Case-Packet
 * Discussion Guide + matching CSV Matrix export.
 */
export function generateCasePacket(
  selectedCases: ScenarioCase[],
  options: CasePacketOptions = {}
): CasePacketResult {
  const guideTitle =
    safeInline(options.guideTitle) !== "Not specified"
      ? safeInline(options.guideTitle)
      : "AI SHARE Classroom Case-Packet Discussion Guide";
  const courseContext = options.courseContext?.trim()
    ? safeInline(options.courseContext)
    : null;
  const generatedAt =
    options.generatedAt ?? new Date().toISOString().slice(0, 10);
  const includeCitations = options.includeCitations ?? true;
  const includeDeliberationPrompts = options.includeDeliberationPrompts ?? true;
  const includeLicenseNotice = options.includeLicenseNotice ?? true;

  const extracted = extractUniquePapersFromQuestions(
    selectedCases.map((c) => c.sourceQuestion)
  );
  const citationKeysByCaseId = extracted.citationKeysByQuestionId;

  const csv = generateScenarioMatrixCsv(selectedCases, citationKeysByCaseId);

  if (selectedCases.length < MATRIX_MIN_SELECTION) {
    const emptyMd = [
      `# ${guideTitle}`,
      "",
      `Select at least ${MATRIX_MIN_SELECTION} AI SHARE scenario cases to generate a comparative classroom discussion guide.`,
    ].join("\n");
    return {
      markdown: emptyMd,
      csv,
      citationKeysByCaseId,
      paperCount: extracted.papers.length,
    };
  }

  const summary = computeMatrixComparisonSummary(selectedCases);
  const lines: string[] = [];

  lines.push(`# ${guideTitle}`);
  lines.push("");
  if (courseContext) {
    lines.push(`- **Course / Seminar:** ${courseContext}`);
  }
  lines.push(`- **Generated:** ${safeInline(generatedAt)}`);
  lines.push(`- **Compared Cases:** ${selectedCases.length}`);
  lines.push(`- **Domains Covered:** ${safeInline(summary.domains.join(", "))}`);
  lines.push(`- **Core AI SHARE Themes:** ${safeInline(summary.allThemes.join(", "))}`);
  lines.push(
    `- **Provenance Note:** Metadata fields and question wordings come from AI SHARE schema records. No empirical survey percentages or study outcomes are fabricated in this guide.`
  );
  lines.push("");

  // Section 1: Side-by-side GFM comparison matrix
  lines.push("## 1. Side-by-Side Scenario and Stakeholder Comparison Matrix");
  lines.push("");

  const headerCells = [
    "Dimension",
    ...selectedCases.map((c) => `${safeTableCell(c.code)}: ${safeTableCell(c.title)}`),
  ];
  const dividerCells = headerCells.map(() => "---");

  const matrixRows: Array<[string, (c: ScenarioCase) => string]> = [
    ["Domain / Setting", (c) => safeTableCell(c.domain)],
    ["AI Technology", (c) => safeTableCell(c.technology.join("; "))],
    ["Core Themes", (c) => safeTableCell(c.themes.join(", "))],
    ["Respondent Group", (c) => safeTableCell(c.respondentGroup)],
    [
      "Affected Stakeholders",
      (c) => safeTableCell(c.affectedStakeholders.join("; ")),
    ],
    [
      "Governance Dimensions",
      (c) => safeTableCell(c.governanceDimensions.join("; ")),
    ],
    ["Key Risk Factors", (c) => safeTableCell(c.riskFactors.join("; "))],
    ["Survey Construct", (c) => safeTableCell(c.surveyConstruct)],
    [
      "Response Format",
      (c) =>
        safeTableCell(
          `${c.responseType} (${c.responseScale}; ${c.dontKnowOption})`
        ),
    ],
    ["Geography / Year / N", (c) => safeTableCell(formatGeographicScope(c))],
    [
      "Citation Key",
      (c) => {
        const key = citationKeysByCaseId[c.id];
        return key ? `\`@${safeTableCell(key)}\`` : "Not specified";
      },
    ],
  ];

  lines.push(`| ${headerCells.join(" | ")} |`);
  lines.push(`| ${dividerCells.join(" | ")} |`);
  for (const [label, fn] of matrixRows) {
    const cells = [safeTableCell(label), ...selectedCases.map((c) => fn(c))];
    lines.push(`| ${cells.join(" | ")} |`);
  }
  lines.push("");

  // Section 2: Case Summaries & Survey Items
  lines.push("## 2. Case Summaries and Survey Constructs");
  lines.push("");
  for (const c of selectedCases) {
    const citationKey = citationKeysByCaseId[c.id];
    lines.push(`### ${safeInline(c.code)}: ${safeInline(c.title)}`);
    lines.push("");
    lines.push(formatMarkdownBlockquote(c.questionText));
    lines.push("");
    lines.push(`- **Domain:** ${safeInline(c.domain)}`);
    lines.push(`- **AI Technology:** ${safeInline(c.technology.join("; "))}`);
    lines.push(`- **Core Themes:** ${safeInline(c.themes.join(", "))}`);
    lines.push(`- **Respondent Group:** ${safeInline(c.respondentGroup)}`);
    lines.push(
      `- **Affected Stakeholders:** ${safeInline(c.affectedStakeholders.join("; "))}`
    );
    lines.push(
      `- **Governance Dimensions:** ${safeInline(c.governanceDimensions.join("; "))}`
    );
    lines.push(`- **Risk Factors:** ${safeInline(c.riskFactors.join("; "))}`);
    lines.push(
      `- **Survey Construct & Scale:** ${safeInline(c.surveyConstruct)} | ${safeInline(c.responseType)} (${safeInline(c.responseScale)})`
    );
    lines.push(`- **Don't Know Option:** ${safeInline(c.dontKnowOption)}`);
    lines.push(
      `- **Study Context:** ${safeInline(formatGeographicScope(c))}${citationKey ? ` (Citation key: \`@${safeInline(citationKey)}\`)` : ""}`
    );
    lines.push("");
  }

  // Section 3: Classroom Deliberation Prompts
  if (includeDeliberationPrompts) {
    lines.push("## 3. Structured Classroom Deliberation Prompts");
    lines.push("");
    lines.push("### Cross-Case Comparative Synthesis");
    lines.push("");
    const crossPrompts = buildCrossCasePrompts(selectedCases);
    crossPrompts.forEach((prompt, idx) => {
      lines.push(`${idx + 1}. ${safeInline(prompt)}`);
    });
    lines.push("");

    lines.push("### Case-Specific Discussion Questions");
    lines.push("");
    for (const c of selectedCases) {
      lines.push(`**${safeInline(c.code)} (${safeInline(c.domain)})**`);
      lines.push("");
      for (const prompt of c.deliberationPrompts) {
        lines.push(`- ${safeInline(prompt)}`);
      }
      lines.push("");
    }
  }

  // Section 4: Academic Citations Block (APA 7th + BibTeX)
  if (includeCitations && extracted.papers.length > 0) {
    const sectionNum = includeDeliberationPrompts ? 4 : 3;
    lines.push(`## ${sectionNum}. Academic Citations (APA 7th and BibTeX)`);
    lines.push("");
    lines.push("### APA 7th References");
    lines.push("");
    const apaBlock = formatAPABibliography(extracted.papers, {
      includeAttribution: false,
      sortEntries: true,
      exportDate: generatedAt,
    });
    lines.push(apaBlock);
    lines.push("");
    lines.push("### BibTeX Entries");
    lines.push("");
    lines.push("```bibtex");
    const bibBlock = formatBibTeXBibliography(extracted.papers, {
      includeAttribution: false,
      sortEntries: true,
      exportDate: generatedAt,
    });
    lines.push(bibBlock);
    lines.push("```");
    lines.push("");
  }

  // Footer: Attribution and License / Data-Rights Notice
  if (includeLicenseNotice) {
    lines.push("---");
    lines.push("");
    lines.push(`**Portal Attribution:** ${AI_SHARE_PORTAL_ATTRIBUTION} (${AI_SHARE_PORTAL_URL})`);
    lines.push("");
    lines.push(AI_SHARE_DATA_RIGHTS_NOTICE);
    lines.push("");
  }

  return {
    markdown: lines.join("\n").trimEnd() + "\n",
    csv,
    citationKeysByCaseId,
    paperCount: extracted.papers.length,
  };
}
