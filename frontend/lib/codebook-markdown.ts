/**
 * Researcher Markdown Survey Codebook Generator for AI SHARE
 *
 * Produces GitHub-Flavored Markdown (GFM) data-dictionary tables and per-item
 * survey codebook blocks suitable for pre-analysis plan appendices, OSF/Quarto
 * supplements, and replication packages.
 *
 * Security & formatting guarantees:
 *   - Pipe (`|`) and backslash escaping in GFM tables
 *   - Newline normalization in table cells (strictly single-line rows)
 *   - HTML tag escaping (`<` / `>`) to prevent raw HTML/script injection
 *   - Spreadsheet/CSV formula-injection neutralization (`=`, `+`, `@`, formula `-`)
 *   - Explicit Apache-2.0 portal metadata vs original survey instrument rights notice
 */

export interface CodebookQuestionInput {
  id: string;
  question_id?: string | number | null;
  survey_id?: string | null;
  survey_code?: string | null;
  question_text?: string | null;
  question_text_snippet?: string | null;
  response_scale?: string | null;
  response_type?: string | null;
  response_choices?: string | number | null;
  dont_know_option?: string | null;
  construct?: string | null;
  respondent_group?: string | null;
  setting_target?: string | string[] | null;
  country?: string | null;
  year?: number | string | null;
  question_year?: number | null;
  survey_year?: number | null;
  paper_year?: number | null;
  display_year?: number | null;
  fieldwork_date?: string | null;
  sample_size?: number | string | null;
  category?: string | null;
  topics?: string[] | null;
  technology?: string[] | string | null;
  paper_id?: string | null;
  document_id?: string | null;
  paper_title?: string | null;
  paper_authors?: string | string[] | null;
  source_title?: string | null;
  source_organization?: string | null;
  paper_doi?: string | null;
  paper_link?: string | null;
  paper_type?: string | null;
  citation_key?: string | null;
}

export interface CodebookOptions {
  /** Heading title for the Markdown codebook. */
  title?: string;
  /** Label describing the source (e.g. Live API, Imported CSV, Offline Sample). */
  sourceLabel?: string;
  /** Deterministic ISO date string (YYYY-MM-DD) for reproducible outputs. */
  generatedAt?: string;
  /** Map of question.id -> BibTeX citation key (for parity with BibTeX/RIS exports). */
  citationKeysByQuestionId?: Record<string, string>;
  /** Include the GFM overview data-dictionary table. Defaults to true. */
  includeSummaryTable?: boolean;
  /** Include detailed per-item codebook subsections. Defaults to true. */
  includeItemBlocks?: boolean;
  /** Include the AI SHARE attribution & license/data-rights footer. Defaults to true. */
  includeAttributionFooter?: boolean;
}

export interface CodebookSummaryStats {
  questionCount: number;
  studyCount: number;
  countries: string[];
  yearMin: number | null;
  yearMax: number | null;
  topics: string[];
}

export interface CodebookResult {
  markdown: string;
  stats: CodebookSummaryStats;
}

const CODEBOOK_ATTRIBUTION =
  "AI SHARE (AI Survey Hub for Attitudes and Research Exchange), Governance and Responsible AI Lab (GRAIL), Purdue University";

const CODEBOOK_PORTAL_URL =
  "https://github.com/GRAIL-center/ai-share-web-portal";

const CODEBOOK_LICENSE_NOTICE =
  "The AI SHARE web portal source code and original documentation are licensed under the **Apache License 2.0**. This license does **not** grant rights to indexed survey instruments or question wording, cited papers or reports, third-party source files or datasets, or other externally sourced content. Those materials remain subject to the rights and terms of their respective owners. Their availability through the portal or an export does not by itself authorize reuse. Always cite the original source study and verify instrument reuse terms before fielding items.";

const NA_SENTINELS = new Set([
  "",
  "-",
  "--",
  "na",
  "n/a",
  "none",
  "null",
  "not provided",
  "not available",
  "unknown",
  "tbd",
]);

/**
 * Strip or neutralize spreadsheet/CSV formula-injection payloads (e.g. `=CMD(...)`,
 * `=HYPERLINK(...)`, `+1+1`, `@SUM(A1:A2)`, `-2+3`, `\t=1+1`, `'=HYPERLINK(...)`).
 * Preserves normal negative integers (e.g. `-5`), Likert anchors, and ordinary prose.
 */
export function stripFormulaInjection(raw: string): string {
  if (!raw) return "";
  // Remove leading tab/CR control characters often used to smuggle spreadsheet formulas
  let cleaned = raw.replace(/^[\t\r]+/, "");

  // Handle single-quote-prefixed Excel formula strings like "'=CMD|..."
  if (/^'[=+@]/.test(cleaned)) {
    cleaned = cleaned.slice(1);
  }

  // Strip repeated leading `=`, `+`, `@` formula triggers
  if (/^[=+@]/.test(cleaned)) {
    cleaned = cleaned.replace(/^[=+@\s]+/, "").trimStart();
  } else if (
    /^-[A-Za-z_@]/.test(cleaned) ||
    /^-\d+(?:\.\d+)?\s*[+\-*/=]/.test(cleaned) ||
    /^-[|!]/.test(cleaned)
  ) {
    // Leading `-` followed by function/command/math expression (e.g. `-CMD|...`, `-2+3`)
    // Avoids stripping ordinary negative scale values like `-2` or `-5 Strongly disagree`
    cleaned = cleaned.replace(/^-\s*/, "").trimStart();
  }

  return cleaned;
}

/**
 * Escape raw HTML angle brackets so rendered Markdown in GitHub, OSF, Quarto,
 * or Pandoc cannot inject raw HTML tags or scripts.
 */
export function escapeHtmlTags(value: string): string {
  return value.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Sanitize a string for safe inclusion inside a single GFM Markdown table cell:
 *   1. Neutralize spreadsheet formula payloads
 *   2. Collapse CR/LF/tabs into single spaces (strictly single-line rows)
 *   3. Escape backslashes and pipes (`\` -> `\\`, `|` -> `\|`)
 *   4. Escape raw HTML tags (`<` -> `&lt;`, `>` -> `&gt;`)
 */
export function escapeMarkdownTableCell(value: string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const safe = stripFormulaInjection(String(value))
    .replace(/\r\n|\r|\n/g, " ")
    .replace(/\t+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!safe || NA_SENTINELS.has(safe.toLowerCase())) {
    return "—";
  }

  return escapeHtmlTags(safe.replace(/\\/g, "\\\\").replace(/\|/g, "\\|"));
}

/**
 * Sanitize inline Markdown prose outside tables (preserves readability while
 * neutralizing HTML tags and leading formula triggers).
 */
export function escapeMarkdownInline(value: string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const safe = stripFormulaInjection(String(value))
    .replace(/\r\n|\r|\n/g, " ")
    .replace(/\t+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!safe || NA_SENTINELS.has(safe.toLowerCase())) {
    return "—";
  }

  return escapeHtmlTags(safe);
}

/**
 * Format potentially multi-line question wording as a safe GFM blockquote.
 */
export function formatMarkdownBlockquote(value: string | null | undefined): string {
  if (value === null || value === undefined) return "> *(Question wording not provided)*";
  const normalized = stripFormulaInjection(String(value))
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  if (!normalized || NA_SENTINELS.has(normalized.toLowerCase())) {
    return "> *(Question wording not provided)*";
  }

  return normalized
    .split("\n")
    .map((line) => `> ${escapeHtmlTags(line.trim())}`)
    .join("\n");
}

function cleanText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = stripFormulaInjection(String(value))
    .replace(/\r\n|\r|\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text || NA_SENTINELS.has(text.toLowerCase())) return null;
  return text;
}

function cleanStringList(value: string | string[] | null | undefined): string[] {
  if (!value) return [];
  const rawList = Array.isArray(value) ? value : [value];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of rawList) {
    const cleaned = cleanText(entry);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

function extractQuestionYear(q: CodebookQuestionInput): number | null {
  const candidates = [
    q.display_year,
    q.survey_year,
    q.question_year,
    q.year,
    q.paper_year,
    q.fieldwork_date,
  ];
  for (const val of candidates) {
    if (val === null || val === undefined) continue;
    if (typeof val === "number" && Number.isFinite(val)) {
      const y = Math.trunc(val);
      if (y >= 1800 && y <= 3000) return y;
    }
    const match = String(val).match(/\b(1[89]\d{2}|2\d{3})\b/);
    if (match) {
      const y = Number.parseInt(match[1], 10);
      if (y >= 1800 && y <= 3000) return y;
    }
  }
  return null;
}

function toAsciiSlug(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "")
    .toLowerCase();
}

function fallbackCitationKey(q: CodebookQuestionInput): string {
  if (q.citation_key) {
    const cleanKey = toAsciiSlug(q.citation_key);
    if (cleanKey) return cleanKey;
  }
  const year = extractQuestionYear(q);
  const yearPart = year ? String(year) : "nd";
  const doc = cleanText(q.document_id) ?? cleanText(q.paper_id) ?? cleanText(q.id) ?? "item";
  const slug = toAsciiSlug(doc).slice(0, 18) || "item";
  return `aishare${slug}${year ? yearPart : ""}`;
}

function formatVariableId(q: CodebookQuestionInput, index: number): string {
  const explicitQid = cleanText(q.question_id);
  const surveyCode = cleanText(q.survey_code);
  if (surveyCode && explicitQid) {
    return `${surveyCode}_${explicitQid}`.replace(/\s+/g, "_");
  }
  if (explicitQid) {
    return explicitQid.replace(/\s+/g, "_");
  }
  if (surveyCode) {
    return `${surveyCode}_Q${index + 1}`;
  }
  return cleanText(q.id) ?? `Q${index + 1}`;
}

function formatResponseScaleSummary(q: CodebookQuestionInput): string {
  const parts: string[] = [];
  const rType = cleanText(q.response_type);
  const rScale = cleanText(q.response_scale);
  const rChoices = cleanText(q.response_choices);

  if (rType) parts.push(rType);
  if (rChoices && (!rType || !rType.includes(rChoices))) {
    parts.push(`${rChoices}-point`);
  }
  if (rScale && (!rType || rScale.toLowerCase() !== rType.toLowerCase())) {
    parts.push(rScale);
  }
  return parts.length > 0 ? parts.join(" — ") : "—";
}

function formatTopicAndTechTags(q: CodebookQuestionInput): string[] {
  const tags = [
    ...cleanStringList(q.category),
    ...cleanStringList(q.topics),
    ...cleanStringList(q.technology),
  ];
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const tag of tags) {
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(tag);
    }
  }
  return deduped;
}

function sanitizeUrlForMarkdown(raw: string | null | undefined): string | null {
  const text = cleanText(raw);
  if (!text) return null;
  let candidate = text.replace(/[.,;)\]]+$/, "");
  if (/^10\.\d{4,9}\//.test(candidate)) {
    candidate = `https://doi.org/${candidate}`;
  } else if (/^doi\s*:\s*10\./i.test(candidate)) {
    candidate = `https://doi.org/${candidate.replace(/^doi\s*:\s*/i, "")}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Compute aggregate summary statistics for a set of codebook questions.
 */
export function computeCodebookStats(
  questions: CodebookQuestionInput[]
): CodebookSummaryStats {
  const studyKeys = new Set<string>();
  const countrySet = new Set<string>();
  const topicSet = new Set<string>();
  let yearMin: number | null = null;
  let yearMax: number | null = null;

  for (const q of questions) {
    const studyId =
      cleanText(q.paper_id) ??
      cleanText(q.document_id) ??
      cleanText(q.paper_title) ??
      q.id;
    studyKeys.add(studyId.toLowerCase());

    const country = cleanText(q.country);
    if (country) {
      for (const c of country.split(/\s*[,;]\s*/)) {
        const trimmed = c.trim();
        if (trimmed && !NA_SENTINELS.has(trimmed.toLowerCase())) {
          countrySet.add(trimmed);
        }
      }
    }

    const year = extractQuestionYear(q);
    if (year !== null) {
      yearMin = yearMin === null ? year : Math.min(yearMin, year);
      yearMax = yearMax === null ? year : Math.max(yearMax, year);
    }

    for (const tag of formatTopicAndTechTags(q)) {
      topicSet.add(tag);
    }
  }

  return {
    questionCount: questions.length,
    studyCount: studyKeys.size,
    countries: Array.from(countrySet).sort((a, b) => a.localeCompare(b)),
    yearMin,
    yearMax,
    topics: Array.from(topicSet).sort((a, b) => a.localeCompare(b)),
  };
}

/**
 * Generate a GitHub-Flavored Markdown (GFM) Survey Codebook containing:
 *   1. Summary metadata & coverage overview
 *   2. GFM Data Dictionary table (pipe/newline/HTML/formula safe)
 *   3. Item-by-Item Codebook blocks ready for pre-analysis plan appendices
 *   4. Study Citation Cross-Walk + Apache-2.0 vs original-rights attribution footer
 */
export function generateMarkdownCodebook(
  questions: CodebookQuestionInput[],
  options?: CodebookOptions
): CodebookResult {
  const title = escapeMarkdownInline(
    options?.title?.trim() || "AI SHARE Survey Question Codebook"
  );
  const sourceLabel = escapeMarkdownInline(
    options?.sourceLabel?.trim() || "AI SHARE Web Portal"
  );
  const includeSummaryTable = options?.includeSummaryTable ?? true;
  const includeItemBlocks = options?.includeItemBlocks ?? true;
  const includeAttributionFooter = options?.includeAttributionFooter ?? true;
  const stats = computeCodebookStats(questions);

  const lines: string[] = [];
  lines.push(`# ${title}`);
  lines.push("");

  const metaParts: string[] = [`**Source:** ${sourceLabel}`];
  if (options?.generatedAt) {
    metaParts.push(`**Generated:** ${escapeMarkdownInline(options.generatedAt)}`);
  }
  lines.push(metaParts.join(" · "));
  lines.push("");

  // Coverage overview
  const yearRange =
    stats.yearMin !== null && stats.yearMax !== null
      ? stats.yearMin === stats.yearMax
        ? String(stats.yearMin)
        : `${stats.yearMin}–${stats.yearMax}`
      : "—";

  lines.push("## Codebook Summary");
  lines.push("");
  lines.push("| Metric | Value |");
  lines.push("| --- | --- |");
  lines.push(`| Survey Questions | ${stats.questionCount} |`);
  lines.push(`| Unique Source Studies | ${stats.studyCount} |`);
  lines.push(
    `| Countries / Geographies (${stats.countries.length}) | ${
      stats.countries.length > 0
        ? escapeMarkdownTableCell(stats.countries.join(", "))
        : "—"
    } |`
  );
  lines.push(`| Survey Year Span | ${yearRange} |`);
  lines.push("");

  if (questions.length === 0) {
    lines.push("*No survey questions selected for export.*");
    lines.push("");
  } else {
    const resolvedRows = questions.map((q, idx) => {
      const varId = formatVariableId(q, idx);
      const citationKey =
        options?.citationKeysByQuestionId?.[q.id] ?? fallbackCitationKey(q);
      const wording =
        q.question_text ?? q.question_text_snippet ?? null;
      const year = extractQuestionYear(q);
      const tags = formatTopicAndTechTags(q);
      const scale = formatResponseScaleSummary(q);
      const sourceStudy =
        cleanText(q.paper_title) ??
        cleanText(q.source_title) ??
        cleanText(q.document_id) ??
        "—";
      const safeUrl =
        sanitizeUrlForMarkdown(q.paper_doi) ??
        sanitizeUrlForMarkdown(q.paper_link);

      return {
        q,
        varId,
        citationKey,
        wording,
        year,
        tags,
        scale,
        sourceStudy,
        safeUrl,
      };
    });

    if (includeSummaryTable) {
      lines.push("## Data Dictionary Overview");
      lines.push("");
      lines.push(
        "| Variable / Question ID | Exact Question Wording | Response Scale / Options | Respondent Group | Country / Geography | Survey Year | Topic / Technology Tags | Source Study | Citation Key |"
      );
      lines.push(
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"
      );

      for (const row of resolvedRows) {
        const cols = [
          `\`${escapeMarkdownTableCell(row.varId)}\``,
          escapeMarkdownTableCell(row.wording),
          escapeMarkdownTableCell(row.scale),
          escapeMarkdownTableCell(row.q.respondent_group),
          escapeMarkdownTableCell(row.q.country),
          row.year !== null ? String(row.year) : "—",
          row.tags.length > 0
            ? escapeMarkdownTableCell(row.tags.join("; "))
            : "—",
          escapeMarkdownTableCell(row.sourceStudy),
          `\`@${escapeMarkdownTableCell(row.citationKey)}\``,
        ];
        lines.push(`| ${cols.join(" | ")} |`);
      }
      lines.push("");
    }

    if (includeItemBlocks) {
      lines.push("## Item-by-Item Codebook");
      lines.push("");

      for (const row of resolvedRows) {
        const shortStudy =
          row.sourceStudy !== "—"
            ? row.sourceStudy.length > 70
              ? `${row.sourceStudy.slice(0, 67)}...`
              : row.sourceStudy
            : "Survey Item";

        lines.push(
          `### ${escapeMarkdownInline(row.varId)} — ${escapeMarkdownInline(shortStudy)}`
        );
        lines.push("");
        lines.push("**Exact Question Wording:**");
        lines.push("");
        lines.push(formatMarkdownBlockquote(row.wording));
        lines.push("");

        const details: string[] = [];
        details.push(
          `- **Variable / Question ID:** \`${escapeMarkdownInline(row.varId)}\` (Record ID: \`${escapeMarkdownInline(row.q.id)}\`)`
        );
        if (cleanText(row.q.survey_code)) {
          details.push(
            `- **Survey Wave / Code:** \`${escapeMarkdownInline(row.q.survey_code)}\``
          );
        }
        details.push(
          `- **Response Scale / Options:** ${escapeMarkdownInline(row.scale)}`
        );
        if (cleanText(row.q.dont_know_option)) {
          details.push(
            `- **Don't Know / Not Applicable Option:** ${escapeMarkdownInline(row.q.dont_know_option)}`
          );
        }
        if (cleanText(row.q.construct)) {
          details.push(
            `- **Construct of Interest:** ${escapeMarkdownInline(row.q.construct)}`
          );
        }
        details.push(
          `- **Respondent Group:** ${escapeMarkdownInline(row.q.respondent_group)}`
        );
        details.push(
          `- **Country / Geography:** ${escapeMarkdownInline(row.q.country)}`
        );
        const yearAndDate = [
          row.year !== null ? String(row.year) : null,
          cleanText(row.q.fieldwork_date)
            ? `Fieldwork: ${cleanText(row.q.fieldwork_date)}`
            : null,
          cleanText(row.q.sample_size)
            ? `N = ${cleanText(row.q.sample_size)}`
            : null,
        ].filter(Boolean);
        details.push(
          `- **Survey Year & Sample:** ${
            yearAndDate.length > 0
              ? escapeMarkdownInline(yearAndDate.join(" · "))
              : "—"
          }`
        );
        details.push(
          `- **Topic / Technology Tags:** ${
            row.tags.length > 0
              ? escapeMarkdownInline(row.tags.join("; "))
              : "—"
          }`
        );
        const settingList = cleanStringList(row.q.setting_target);
        if (settingList.length > 0) {
          details.push(
            `- **Setting / Target Entity:** ${escapeMarkdownInline(settingList.join("; "))}`
          );
        }
        const sourceLine = row.safeUrl
          ? `${escapeMarkdownInline(row.sourceStudy)} (<${row.safeUrl}>)`
          : escapeMarkdownInline(row.sourceStudy);
        details.push(`- **Source Study:** ${sourceLine}`);
        details.push(
          `- **Citation Key:** \`@${escapeMarkdownInline(row.citationKey)}\``
        );

        lines.push(...details);
        lines.push("");
      }
    }

    // Compact study citation cross-walk
    const seenStudies = new Map<
      string,
      { key: string; title: string; year: string; link: string }
    >();
    for (const row of resolvedRows) {
      if (!seenStudies.has(row.citationKey)) {
        seenStudies.set(row.citationKey, {
          key: row.citationKey,
          title: row.sourceStudy,
          year: row.year !== null ? String(row.year) : "n.d.",
          link: row.safeUrl ?? "—",
        });
      }
    }

    lines.push("## Study Citation Cross-Walk");
    lines.push("");
    lines.push("| Citation Key | Source Study | Year | DOI / URL |");
    lines.push("| --- | --- | --- | --- |");
    seenStudies.forEach((entry) => {
      lines.push(
        `| \`@${escapeMarkdownTableCell(entry.key)}\` | ${escapeMarkdownTableCell(entry.title)} | ${entry.year} | ${escapeMarkdownTableCell(entry.link)} |`
      );
    });
    lines.push("");
  }

  if (includeAttributionFooter) {
    lines.push("## Attribution, License & Data Rights");
    lines.push("");
    lines.push(
      `Generated with the **${CODEBOOK_ATTRIBUTION}** web portal (<${CODEBOOK_PORTAL_URL}>).`
    );
    lines.push("");
    lines.push(CODEBOOK_LICENSE_NOTICE);
    lines.push("");
  }

  return {
    markdown: lines.join("\n"),
    stats,
  };
}
