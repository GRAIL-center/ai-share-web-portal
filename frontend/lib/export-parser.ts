/**
 * AI SHARE JSON & CSV Export Parser + Curated Offline Schema Sample Dataset
 *
 * Parses exported files from `/database` (`/api/export/questions.json`,
 * `/api/export/questions.csv`), `/api/papers`, `/api/questions`, and raw
 * Airtable question dumps (stripping internal-only coder/PII columns).
 *
 * Strictly pure TypeScript (zero DOM/Node dependencies).
 */

import type { PaperCitationInput } from "./citations";
import type { CodebookQuestionInput } from "./codebook-markdown";

export interface ParsedExportResult {
  format: "json" | "csv";
  questions: CodebookQuestionInput[];
  papers: PaperCitationInput[];
  warnings: string[];
  skippedRows: number;
}

/** Internal Airtable fields that must NEVER leak into public researcher exports. */
const INTERNAL_ONLY_COLUMNS = new Set([
  "coder",
  "created by",
  "created_by",
  "internal notes",
  "internal_notes",
  "deadline",
  "deadlines",
  "status",
  "coder email",
  "assigned to",
]);

function stripFormulaLeading(raw: string): string {
  if (!raw) return "";
  let cleaned = raw.replace(/^[\t\r]+/, "");
  if (/^'[=+@]/.test(cleaned)) {
    cleaned = cleaned.slice(1);
  }
  if (/^[=+@]/.test(cleaned)) {
    cleaned = cleaned.replace(/^[=+@\s]+/, "").trimStart();
  } else if (
    /^-[A-Za-z_@]/.test(cleaned) ||
    /^-\d+(?:\.\d+)?\s*[+\-*/=]/.test(cleaned) ||
    /^-[|!]/.test(cleaned)
  ) {
    cleaned = cleaned.replace(/^-\s*/, "").trimStart();
  }
  return cleaned;
}

function coerceCleanString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    const joined = value
      .map((item) => coerceCleanString(item))
      .filter((s): s is string => Boolean(s))
      .join(", ");
    return joined || null;
  }
  if (typeof value === "object") {
    return null;
  }
  const text = stripFormulaLeading(String(value)).trim();
  return text || null;
}

function coerceStringArray(value: unknown): string[] | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    const items = value
      .map((item) => coerceCleanString(item))
      .filter((s): s is string => s !== null && s.toLowerCase() !== "na");
    return items.length > 0 ? items : null;
  }
  const text = coerceCleanString(value);
  if (!text || text.toLowerCase() === "na") return null;
  const parts = text
    .split(/\s*[;|]\s*/)
    .map((s) => s.trim())
    .filter((s) => Boolean(s) && s.toLowerCase() !== "na");
  return parts.length > 0 ? parts : null;
}

function coerceYear(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    const y = Math.trunc(value);
    return y >= 1800 && y <= 3000 ? y : null;
  }
  const match = String(value).match(/\b(1[89]\d{2}|2\d{3})\b/);
  if (!match) return null;
  const y = Number.parseInt(match[1], 10);
  return y >= 1800 && y <= 3000 ? y : null;
}

/**
 * RFC 4180 compliant CSV parser supporting:
 *   - Quoted fields containing commas
 *   - Escaped double quotes (`""`)
 *   - Multiline quoted question wording (`\n` / `\r\n` inside quotes)
 *   - UTF-8 BOM stripping
 */
export function parseCsvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (currentField.length === 0) {
        inQuotes = true;
      } else {
        currentField += ch;
      }
    } else if (ch === ",") {
      currentRow.push(currentField);
      currentField = "";
    } else if (ch === "\r") {
      if (i + 1 < text.length && text[i + 1] === "\n") {
        i += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else if (ch === "\n") {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Drop trailing completely empty rows
  return rows.filter((row) => row.some((cell) => cell.trim() !== ""));
}

function normalizeHeaderKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function pickField(
  record: Record<string, unknown>,
  candidates: string[]
): unknown {
  for (const key of candidates) {
    if (key in record && record[key] !== undefined && record[key] !== null && record[key] !== "") {
      return record[key];
    }
  }
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(record)) {
    const lower = k.trim().toLowerCase();
    if (INTERNAL_ONLY_COLUMNS.has(lower)) continue;
    lowerMap.set(normalizeHeaderKey(k), v);
  }
  for (const key of candidates) {
    const val = lowerMap.get(normalizeHeaderKey(key));
    if (val !== undefined && val !== null && val !== "") {
      return val;
    }
  }
  return undefined;
}

function normalizeRawQuestionObject(
  rawObj: Record<string, unknown>,
  fallbackIndex: number
): CodebookQuestionInput | null {
  // Support raw Airtable record shape: { id: "rec...", fields: { ... } }
  const isAirtableRecord =
    typeof rawObj.fields === "object" &&
    rawObj.fields !== null &&
    !Array.isArray(rawObj.fields);

  const source: Record<string, unknown> = isAirtableRecord
    ? {
        id: rawObj.id,
        ...(rawObj.fields as Record<string, unknown>),
      }
    : rawObj;

  const questionText = coerceCleanString(
    pickField(source, [
      "question_text",
      "question",
      "question_wording",
      "question_text_snippet",
      "text",
    ])
  );
  const paperTitle = coerceCleanString(
    pickField(source, ["paper_title", "study_title", "document_title"])
  );

  // Skip completely empty rows
  if (!questionText && !paperTitle) {
    return null;
  }

  const id =
    coerceCleanString(
      pickField(source, ["id", "airtable_record_id", "record_id"])
    ) ?? `imported_q_${fallbackIndex + 1}`;

  const surveyCode = coerceCleanString(
    pickField(source, [
      "survey_code",
      "survey_id_from_survey_level_information",
      "survey_id (from survey-level information)",
    ])
  );

  const topic1 = coerceCleanString(
    pickField(source, ["category", "raw_category", "question_topic_1"])
  );
  const topic3 = coerceStringArray(
    pickField(source, ["topics", "question_topic_3", "themes"])
  );
  const technology = coerceStringArray(
    pickField(source, ["technologies", "technology", "question_topic_2"])
  );

  return {
    id,
    question_id: coerceCleanString(pickField(source, ["question_id", "variable_id"])),
    survey_id: coerceCleanString(pickField(source, ["survey_id", "survey"])),
    survey_code: surveyCode,
    question_text: questionText,
    question_text_snippet: coerceCleanString(
      pickField(source, ["question_text_snippet"])
    ),
    response_scale: coerceCleanString(
      pickField(source, [
        "response_scale",
        "response_option",
        "response_options",
        "scale",
        "options",
      ])
    ),
    response_type: coerceCleanString(
      pickField(source, ["response_type", "response format"])
    ),
    response_choices: coerceCleanString(
      pickField(source, ["response_choices", "response_choice"])
    ),
    dont_know_option: coerceCleanString(
      pickField(source, ["dont_know_option", "don't know or not sure"])
    ),
    construct: coerceCleanString(
      pickField(source, ["construct", "construct_of_interest", "concept"])
    ),
    respondent_group: coerceCleanString(
      pickField(source, ["respondent_group", "respondent_group_name", "population"])
    ),
    setting_target: coerceStringArray(
      pickField(source, ["setting_target", "setting/target/entity"])
    ),
    country: coerceCleanString(
      pickField(source, [
        "country",
        "geography_name",
        "geography",
        "respondent_country",
        "region",
      ])
    ),
    year: coerceYear(
      pickField(source, [
        "display_year",
        "year",
        "survey_year",
        "question_year",
        "paper_year",
        "survey_field_year",
        "publication_year",
      ])
    ),
    fieldwork_date: coerceCleanString(
      pickField(source, ["fieldwork_date", "survey_field_dates", "fieldwork_dates"])
    ),
    sample_size: coerceCleanString(
      pickField(source, ["sample_size", "n"])
    ),
    category: topic1,
    topics: topic3,
    technology,
    paper_id: coerceCleanString(
      pickField(source, ["paper_id", "paper_airtable_id", "paper"])
    ),
    document_id: coerceCleanString(
      pickField(source, ["document_id", "documentid"])
    ),
    paper_title: paperTitle,
    paper_authors: coerceCleanString(
      pickField(source, ["paper_authors", "authors", "author"])
    ),
    source_title: coerceCleanString(
      pickField(source, ["source_title", "source_name", "journal", "venue"])
    ),
    source_organization: coerceCleanString(
      pickField(source, ["source_organization", "organization", "institution", "publisher"])
    ),
    paper_doi: coerceCleanString(
      pickField(source, ["paper_doi", "doi", "doi/link"])
    ),
    paper_link: coerceCleanString(
      pickField(source, ["paper_link", "link", "url"])
    ),
    paper_type: coerceCleanString(
      pickField(source, ["paper_type", "publication_type", "type"])
    ),
  };
}

function normalizeRawPaperObject(
  rawObj: Record<string, unknown>,
  fallbackIndex: number
): PaperCitationInput | null {
  const source: Record<string, unknown> =
    typeof rawObj.fields === "object" &&
    rawObj.fields !== null &&
    !Array.isArray(rawObj.fields)
      ? { id: rawObj.id, ...(rawObj.fields as Record<string, unknown>) }
      : rawObj;

  const title = coerceCleanString(
    pickField(source, ["title", "paper_title", "document_title"])
  );
  const docId = coerceCleanString(pickField(source, ["document_id", "documentid"]));
  if (!title && !docId) return null;

  return {
    id:
      coerceCleanString(pickField(source, ["id", "airtable_record_id"])) ??
      docId ??
      `imported_p_${fallbackIndex + 1}`,
    document_id: docId,
    title,
    authors: coerceCleanString(pickField(source, ["authors", "author"])),
    year: coerceYear(pickField(source, ["year", "publication_year"])),
    doi: coerceCleanString(pickField(source, ["doi", "paper_doi", "doi/link"])),
    link: coerceCleanString(pickField(source, ["link", "url", "paper_link"])),
    source_title: coerceCleanString(
      pickField(source, ["source_title", "source_name", "journal"])
    ),
    source_organization: coerceCleanString(
      pickField(source, ["source_organization", "organization", "institution"])
    ),
    country: coerceCleanString(pickField(source, ["country", "geography_name", "region"])),
    paper_type: coerceCleanString(pickField(source, ["paper_type", "type"])),
  };
}

/**
 * Parse an AI SHARE JSON export string into normalized questions and/or papers.
 * Accepts:
 *   - `{ questions: [...], total?: number }` (`/api/export/questions.json`, `/api/questions`)
 *   - `{ papers: [...], total?: number }` (`/api/papers`)
 *   - `{ data: [{ id, fields: { ... } }] }` (raw Airtable cache shape like `sample_q.json`)
 *   - Bare JSON arrays `[ ... ]`
 */
export function parseAiShareJsonExport(rawJson: string): ParsedExportResult {
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson.replace(/^\uFEFF/, ""));
  } catch (err) {
    throw new Error(
      `Invalid JSON format: ${err instanceof Error ? err.message : "could not parse JSON"}`
    );
  }

  let questionRecords: unknown[] = [];
  let paperRecords: unknown[] = [];

  if (Array.isArray(parsed)) {
    const first = parsed[0];
    const looksLikePapers =
      first &&
      typeof first === "object" &&
      !("question_text" in first) &&
      !("Question" in first) &&
      !("question_text_snippet" in first) &&
      !("fields" in first) &&
      ("title" in first || "authors" in first);

    if (looksLikePapers) {
      paperRecords = parsed;
    } else {
      questionRecords = parsed;
    }
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.questions)) {
      questionRecords = obj.questions;
    }
    if (Array.isArray(obj.papers)) {
      paperRecords = obj.papers;
    }
    if (Array.isArray(obj.studies)) {
      paperRecords = [...paperRecords, ...obj.studies];
    }
    if (Array.isArray(obj.data) && questionRecords.length === 0 && paperRecords.length === 0) {
      questionRecords = obj.data;
    }
    if (Array.isArray(obj.items) && questionRecords.length === 0 && paperRecords.length === 0) {
      questionRecords = obj.items;
    }
  } else {
    throw new Error("Expected a JSON object or array containing AI SHARE records.");
  }

  const questions: CodebookQuestionInput[] = [];
  const papers: PaperCitationInput[] = [];
  let skippedRows = 0;

  questionRecords.forEach((item, idx) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      skippedRows += 1;
      return;
    }
    const normalized = normalizeRawQuestionObject(
      item as Record<string, unknown>,
      idx
    );
    if (normalized) {
      questions.push(normalized);
    } else {
      skippedRows += 1;
    }
  });

  paperRecords.forEach((item, idx) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      skippedRows += 1;
      return;
    }
    const normalized = normalizeRawPaperObject(
      item as Record<string, unknown>,
      idx
    );
    if (normalized) {
      papers.push(normalized);
    } else {
      skippedRows += 1;
    }
  });

  if (questions.length === 0 && papers.length === 0) {
    warnings.push(
      "No AI SHARE question or paper records were found in this JSON payload."
    );
  }
  if (skippedRows > 0) {
    warnings.push(
      `Skipped ${skippedRows} incomplete or unrecognized record${skippedRows === 1 ? "" : "s"}.`
    );
  }

  return {
    format: "json",
    questions,
    papers,
    warnings,
    skippedRows,
  };
}

/**
 * Parse an AI SHARE CSV export string (from `/api/export/questions.csv` or
 * custom researcher CSVs) into normalized codebook question records.
 */
export function parseAiShareCsvExport(rawCsv: string): ParsedExportResult {
  const warnings: string[] = [];
  const rows = parseCsvRows(rawCsv);
  if (rows.length < 2) {
    throw new Error(
      "CSV must contain a header row and at least one data row."
    );
  }

  const headers = rows[0].map((h) => h.trim());
  const internalDetected = headers.filter((h) =>
    INTERNAL_ONLY_COLUMNS.has(h.toLowerCase())
  );
  if (internalDetected.length > 0) {
    warnings.push(
      `Ignored internal-only column(s): ${internalDetected.join(", ")}.`
    );
  }

  const questions: CodebookQuestionInput[] = [];
  const papers: PaperCitationInput[] = [];
  let skippedRows = 0;

  const normalizedHeaders = headers.map(normalizeHeaderKey);
  const hasQuestionColumn = normalizedHeaders.some((h) =>
    ["question_text", "question", "question_wording", "question_text_snippet"].includes(h)
  );
  const hasPaperOnlyColumns =
    !hasQuestionColumn &&
    normalizedHeaders.some((h) => ["title", "paper_title", "document_id"].includes(h));

  for (let i = 1; i < rows.length; i += 1) {
    const cells = rows[i];
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c += 1) {
      const header = headers[c];
      if (!header || INTERNAL_ONLY_COLUMNS.has(header.toLowerCase())) continue;
      obj[header] = cells[c] ?? "";
    }

    if (hasPaperOnlyColumns) {
      const paper = normalizeRawPaperObject(obj, i - 1);
      if (paper) {
        papers.push(paper);
      } else {
        skippedRows += 1;
      }
    } else {
      const question = normalizeRawQuestionObject(obj, i - 1);
      if (question) {
        questions.push(question);
      } else {
        skippedRows += 1;
      }
    }
  }

  if (questions.length === 0 && papers.length === 0) {
    warnings.push(
      "No valid question or study rows were recognized. Check that your CSV includes columns such as question_text, paper_title, or title."
    );
  }
  if (skippedRows > 0) {
    warnings.push(
      `Skipped ${skippedRows} empty or incomplete CSV row${skippedRows === 1 ? "" : "s"}.`
    );
  }

  return {
    format: "csv",
    questions,
    papers,
    warnings,
    skippedRows,
  };
}

/**
 * Auto-detect JSON vs CSV and parse an AI SHARE export string.
 */
export function parseAiShareExport(
  rawText: string,
  hintFilename?: string
): ParsedExportResult {
  const trimmed = rawText.replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    throw new Error("Paste or upload an AI SHARE JSON or CSV export first.");
  }

  const lowerName = (hintFilename ?? "").toLowerCase();
  if (lowerName.endsWith(".json") || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return parseAiShareJsonExport(trimmed);
  }
  return parseAiShareCsvExport(trimmed);
}

/**
 * Built-in curated offline sample records strictly grounded in `docs/schema.md`
 * and `sample_q.json` field conventions (no internal coder PII).
 * Clearly labeled in the UI whenever Offline Sample Mode is active.
 */
export const CURATED_SAMPLE_QUESTIONS: CodebookQuestionInput[] = [
  {
    id: "rec0055zqJPAYrVpG",
    question_id: "AV_THREAT_1",
    survey_code: "D0381S1",
    question_text:
      "In general, automated vehicles will be threatening to our society.",
    response_type: "Likert scale",
    response_choices: "5",
    response_scale:
      "1 Totally disagree, 2 Disagree, 3 Neutral, 4 Agree, 5 Totally agree",
    dont_know_option: "No Don't Know / Not Applicable option",
    construct: "Attitude",
    respondent_group: "General adult population",
    setting_target: ["Transportation (e.g., autonomous vehicles, self-driving cars)"],
    country: "United States, Germany",
    year: 2021,
    fieldwork_date: "2020-11",
    sample_size: 1640,
    category: '"Narrow" AI, or Domain Artificial Intelligence',
    topics: ["Harm, concern", "Safety"],
    technology: ["Autonomous vehicles and self-driving cars"],
    paper_id: "recPaperD0381",
    document_id: "D0381",
    paper_title:
      "Cross-National Public Perceptions of Automated Vehicles and Societal Safety",
    paper_authors: "Müller, Lukas; Patel, Ananya; Chen, Wei",
    source_title: "Transportation Research Part F: Traffic Psychology and Behaviour",
    paper_doi: "10.1016/j.trf.2021.00001",
    paper_type: "Journal article",
  },
  {
    id: "rec00OGb1YVN6J7Ol",
    question_id: "MISINFO_ACT_1",
    survey_code: "D0607S1",
    question_text:
      "How likely are you to take the following corrective action when you encounter misinformation on social media: Share news or information that reports the harmful consequences of the misinformation.",
    response_type: "Likert scale",
    response_choices: "5",
    response_scale:
      "Extremely unlikely, Unlikely, Neither likely nor unlikely, Likely, Extremely likely",
    dont_know_option: "No Don't Know / Not Applicable option",
    construct: "Behaviors (or Behavioral intentions)",
    respondent_group: "Adult social media users",
    setting_target: ["Online platforms, such as search engines or social media"],
    country: "United States",
    year: 2023,
    fieldwork_date: "2022-09",
    sample_size: 2150,
    category: '"Narrow" AI, or Domain Artificial Intelligence',
    topics: [
      "Knowledge of, familiarity in, understanding of, awareness of, or confidence in technologies",
      "Governance",
    ],
    technology: [
      "Recommendation systems, ad targeting, or user-tailored algorithmic suggestions",
    ],
    paper_id: "recPaperD0607",
    document_id: "D0607",
    paper_title:
      "Algorithmic Amplification and Corrective User Action Against Online Misinformation",
    paper_authors: "García-López, Sofía; Okafor, Chinedu",
    source_title: "New Media & Society",
    paper_doi: "https://doi.org/10.1177/1461444823000002",
    paper_type: "Journal article",
  },
  {
    id: "rec08L8GWCdQx9PII",
    question_id: "NEWS_QUAL_4",
    survey_code: "D0527S1",
    question_text:
      "Algorithmic news recommendations may show me low-quality journalism.",
    response_type: "Likert scale",
    response_choices: "7",
    response_scale: "1 Strongly disagree ... 7 Strongly agree",
    dont_know_option: "No Don't Know / Not Applicable option",
    construct: "Knowledge, understanding, or awareness",
    respondent_group: "Online news consumers",
    setting_target: [
      "Journalism",
      "Online platforms, such as search engines or social media",
    ],
    country: "United Kingdom",
    year: 2022,
    fieldwork_date: "2022-03",
    sample_size: 1200,
    category: "General AI (i.e., AI without mentioning anything)",
    topics: ["Harm, concern", "Bias, discrimination, stereotype, fairness"],
    technology: ["Recommendation systems"],
    paper_id: "recPaperD0527",
    document_id: "D0527",
    paper_title:
      "Public Trust and Perceived Fairness in Algorithmic News Curation",
    paper_authors: "Pew Research Center",
    source_organization: "Pew Research Center",
    paper_link: "https://www.pewresearch.org/internet/",
    paper_type: "Survey report",
  },
  {
    id: "rec09VeJgYC0taHhd",
    question_id: "GENAI_EDU_1",
    survey_code: "D0825S1",
    question_text:
      "On a scale of 1-5 rate your agreement on the following potential educational benefits of Generative AI tools: They provide personalized and immediate learning support.",
    response_type: "Likert scale",
    response_choices: "5",
    response_scale:
      "Strongly disagree, Disagree, Neutral, Agree, Strongly agree",
    dont_know_option: "No Don't Know / Not Applicable option",
    construct: "Belief",
    respondent_group: "University students and instructors",
    setting_target: ["Academia"],
    country: "Canada, United States",
    year: 2024,
    fieldwork_date: "2023-10",
    sample_size: 980,
    category: "General AI (i.e., AI without mentioning anything)",
    topics: ["Benefit", "Ethics"],
    technology: ["Large Language Models (LLMs)", "Chatbots"],
    paper_id: "recPaperD0825",
    document_id: "D0825",
    paper_title:
      "Generative AI in Higher Education: Faculty and Student Attitudes Toward Learning Support and Integrity",
    paper_authors: "Kim, Jisoo; Al-Mansoor, Tariq; Novak, Elena",
    source_title: "Computers & Education: Artificial Intelligence",
    paper_doi: "10.1016/j.caeai.2024.00003",
    paper_type: "Journal article",
  },
  {
    id: "rec07PAkUv0F7Mutu",
    question_id: "AV_LIAB_2",
    survey_code: "D0451S1",
    question_text:
      "Potential Concern – Difficulty in determining who is liable in the event of a crash",
    response_type: "Likert scale",
    response_choices: "5",
    response_scale:
      "Not at all concerned, Slightly concerned, Somewhat concerned, Moderately concerned, Extremely concerned",
    dont_know_option: "No Don't Know / Not Applicable option",
    construct: "Belief",
    respondent_group: "Licensed adult drivers",
    setting_target: ["Transportation (e.g., autonomous vehicles, self-driving cars)"],
    country: "Australia",
    year: 2023,
    fieldwork_date: "2022-06",
    sample_size: 1450,
    category: '"Narrow" AI, or Domain Artificial Intelligence',
    topics: ["Responsibility/Blame attribution", "Harm, concern", "Governance"],
    technology: ["Autonomous vehicles and self-driving cars"],
    paper_id: "recPaperD0451",
    document_id: "D0451",
    paper_title:
      "Liability, Accountability, and Public Governance Expectations for Autonomous Vehicles",
    paper_authors: "OECD",
    source_organization: "Organisation for Economic Co-operation and Development (OECD)",
    paper_link: "https://www.oecd.org/digital/",
    paper_type: "Policy report",
  },
];

export const SAMPLE_CSV_SNIPPET = `id,question_id,survey_code,question_text,response_scale,respondent_group,country,year,category,topics,technology,paper_id,document_id,paper_title,paper_authors,source_title,paper_doi
rec0055zqJPAYrVpG,AV_THREAT_1,D0381S1,"In general, automated vehicles will be threatening to our society.","1 Totally disagree, 2 Disagree, 3 Neutral, 4 Agree, 5 Totally agree",General adult population,"United States, Germany",2021,"""Narrow"" AI, or Domain Artificial Intelligence","Harm, concern; Safety",Autonomous vehicles and self-driving cars,recPaperD0381,D0381,"Cross-National Public Perceptions of Automated Vehicles and Societal Safety","Müller, Lukas; Patel, Ananya; Chen, Wei","Transportation Research Part F: Traffic Psychology and Behaviour",10.1016/j.trf.2021.00001
rec09VeJgYC0taHhd,GENAI_EDU_1,D0825S1,"On a scale of 1-5 rate your agreement on the following potential educational benefits of Generative AI tools: They provide personalized and immediate learning support.","Strongly disagree, Disagree, Neutral, Agree, Strongly agree",University students and instructors,"Canada, United States",2024,"General AI (i.e., AI without mentioning anything)","Benefit; Ethics","Large Language Models (LLMs); Chatbots",recPaperD0825,D0825,"Generative AI in Higher Education: Faculty and Student Attitudes Toward Learning Support and Integrity","Kim, Jisoo; Al-Mansoor, Tariq; Novak, Elena","Computers & Education: Artificial Intelligence",10.1016/j.caeai.2024.00003`;
