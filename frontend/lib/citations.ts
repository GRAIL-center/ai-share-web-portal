/**
 * Academic Citation Export Engine for AI SHARE
 *
 * Pure, strictly typed TypeScript utilities converting AI SHARE study/paper
 * metadata and filtered survey question records into:
 *   - BibTeX (@article / @techreport)
 *   - RIS (TY  - JOUR / RPRT .. ER  - )
 *   - APA 7th edition plain-text references + AI SHARE attribution footer
 *
 * License & Data Rights:
 *   Portal code and documentation are Apache-2.0. Original survey instruments,
 *   question wording, cited papers/reports, and third-party datasets remain
 *   subject to the rights and terms of their respective owners.
 */

export type BibTeXEntryType = "article" | "techreport";

export type CitationFormat = "bibtex" | "ris" | "apa";

export interface PaperCitationInput {
  id: string;
  document_id?: string | null;
  title?: string | null;
  authors?: string | string[] | null;
  year?: number | string | null;
  doi?: string | null;
  link?: string | null;
  source_title?: string | null;
  source_organization?: string | null;
  country?: string | null;
  paper_type?: string | null;
  journal_discipline?: string | null;
}

export interface QuestionPaperRef {
  id: string;
  paper_id?: string | null;
  document_id?: string | null;
  paper_title?: string | null;
  paper_authors?: string | string[] | null;
  source_title?: string | null;
  source_organization?: string | null;
  paper_doi?: string | null;
  paper_link?: string | null;
  paper_type?: string | null;
  country?: string | null;
  year?: number | string | null;
  paper_year?: number | string | null;
  survey_year?: number | string | null;
  display_year?: number | string | null;
}

export interface NormalizedDoiUrl {
  doi: string | null;
  doiUrl: string | null;
  url: string | null;
}

export interface ParsedAuthor {
  family: string;
  given: string;
  literal: string;
  isCorporate: boolean;
}

export interface CitationExportOptions {
  /** Include the AI SHARE portal attribution and data-rights notice. Defaults to true. */
  includeAttribution?: boolean;
  /** Sort entries alphabetically by citation key / APA reference. Defaults to false (preserve order). */
  sortEntries?: boolean;
  /** Optional deterministic ISO date string (YYYY-MM-DD) for export headers/footers. */
  exportDate?: string;
}

export interface CitationEntryRecord {
  key: string;
  entryType: BibTeXEntryType;
  paper: PaperCitationInput;
}

export interface ExtractedPapersResult {
  papers: PaperCitationInput[];
  citationKeysByPaperId: Record<string, string>;
  citationKeysByQuestionId: Record<string, string>;
}

export const AI_SHARE_PORTAL_URL =
  "https://github.com/GRAIL-center/ai-share-web-portal";

export const AI_SHARE_PORTAL_ATTRIBUTION =
  "AI SHARE (AI Survey Hub for Attitudes and Research Exchange), Governance and Responsible AI Lab (GRAIL), Purdue University.";

export const AI_SHARE_DATA_RIGHTS_NOTICE =
  "License & Data Rights: AI SHARE portal source code and original documentation are licensed under the Apache License 2.0. This license does not grant rights to indexed survey instruments or question wording, cited papers or reports, third-party source files or datasets, or other externally sourced content. Those materials remain subject to the rights and terms of their respective owners; availability through the portal or an export does not by itself authorize reuse. Always cite the original source study and verify reuse terms directly.";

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

const TITLE_STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "of",
  "on",
  "in",
  "for",
  "to",
  "and",
  "or",
  "with",
  "from",
  "by",
  "at",
  "as",
  "into",
  "about",
  "toward",
  "towards",
  "how",
  "what",
  "who",
  "why",
  "is",
  "are",
  "do",
  "does",
]);

const CORPORATE_AUTHOR_PATTERNS = [
  /\b(center|centre|institute|institution|university|college|laboratory|lab|council|commission|foundation|organization|organisation|association|society|academy|bureau|department|ministry|agency|office|board|committee|forum|bank|fund|group|partnership|alliance|network|consortium|project|initiative|observatory|program|programme|survey|poll|polls|polling|research|analytics|consulting|partners|corp|corporation|inc|ltd|llc|gmbh)\b/i,
  /^(pew|oecd|unesco|unicef|who|ipsos|gallup|yougov|edelman|eurobarometer|kantar|deloitte|mckinsey|accenture|pwc|kpmg|gartner|forrester|statista|rand|brookings|stanford hai|mit|oxford|purdue|grail|ai share)$/i,
];

const REPORT_TYPE_PATTERN =
  /\b(report|survey report|working paper|policy brief|white paper|technical report|techreport|brief|monograph|poll|polling|discussion paper|issue brief|research note)\b/i;

const REPORT_ORG_PATTERN =
  /\b(pew research|ipsos|gallup|yougov|oecd|eurobarometer|european commission|world economic forum|edelman|rand corporation|brookings|stanford hai|governance and responsible ai|unesco|world bank|kantar|deloitte|mckinsey|accenture|pwc|kpmg|morning consult|kaiser family|ada lovelace|alan turing|oxford internet institute|center for|centre for|institute for)\b/i;

const JOURNAL_HINT_PATTERN =
  /\b(journal|review|proceedings|transactions|letters|quarterly|annals|science|nature|pnas|plos|ieee|acm|frontiers|computers in human behavior|telematics|information|communication|sociology|psychology|politics|policy|governance|ethics|ai & society|ai and society|big data|public opinion)\b/i;

const ACRONYMS_TO_PROTECT = new Set([
  "AI",
  "AGI",
  "LLM",
  "LLMs",
  "GPT",
  "ChatGPT",
  "NLP",
  "ML",
  "AV",
  "AVs",
  "FAV",
  "FAVs",
  "HR",
  "MT",
  "DR",
  "AR",
  "VR",
  "EU",
  "US",
  "USA",
  "UK",
  "UN",
  "OECD",
  "UNESCO",
  "GDPR",
  "NIST",
  "IEEE",
  "ACM",
  "COVID",
  "STEM",
  "DNA",
  "CEO",
  "IT",
  "R&D",
]);

function cleanOptionalText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value)
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text || NA_SENTINELS.has(text.toLowerCase())) {
    return null;
  }
  return text;
}

export function extractYear(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    const y = Math.trunc(value);
    return y >= 1800 && y <= 3000 ? y : null;
  }
  const text = cleanOptionalText(value);
  if (!text) return null;
  const match = text.match(/\b(1[89]\d{2}|2\d{3})\b/);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return parsed >= 1800 && parsed <= 3000 ? parsed : null;
}

function sanitizeHttpUrl(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/[.,;)\]]+$/, "");
  if (!trimmed) return null;

  const candidate = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;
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

function extractBareDoi(raw: string | null): string | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^doi\s*:\s*/i, "");
  cleaned = cleaned.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
  cleaned = cleaned.trim().replace(/[.,;)\]]+$/, "");

  const match = cleaned.match(/\b(10\.\d{4,9}\/[^\s"<>]+)\b/);
  if (!match) return null;
  return match[1].replace(/[.,;)\]]+$/, "");
}

/**
 * Normalize DOI and URL fields, handling Airtable's combined "DOI/Link" pattern
 * where a URL may live in `doi` or a DOI may live in `link`.
 * Blocks non-HTTP(S) schemes such as `javascript:` or `data:`.
 */
export function normalizeDoiAndUrl(
  doiInput?: string | null,
  linkInput?: string | null
): NormalizedDoiUrl {
  const rawDoi = cleanOptionalText(doiInput);
  const rawLink = cleanOptionalText(linkInput);

  const doi = extractBareDoi(rawDoi) ?? extractBareDoi(rawLink);
  const doiUrl = doi ? `https://doi.org/${doi}` : null;

  const explicitLinkUrl = sanitizeHttpUrl(rawLink);
  const fallbackDoiFieldUrl =
    !doi && rawDoi ? sanitizeHttpUrl(rawDoi) : null;

  const url = explicitLinkUrl ?? fallbackDoiFieldUrl ?? doiUrl;
  return { doi, doiUrl, url };
}

function isCorporateAuthorName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  if (CORPORATE_AUTHOR_PATTERNS.some((re) => re.test(trimmed))) {
    return true;
  }
  const words = trimmed.split(/\s+/);
  // Single all-caps token like "OECD" or "UNESCO"
  if (words.length === 1 && /^[A-Z0-9&-]{2,}$/.test(trimmed)) {
    return true;
  }
  return false;
}

function parseSingleAuthor(raw: string): ParsedAuthor | null {
  const literal = cleanOptionalText(raw);
  if (!literal) return null;

  if (isCorporateAuthorName(literal)) {
    return {
      family: literal,
      given: "",
      literal,
      isCorporate: true,
    };
  }

  // "Family, Given" format
  if (literal.includes(",")) {
    const [familyPart, ...rest] = literal.split(",");
    const family = familyPart.trim();
    const given = rest.join(" ").trim();
    if (family) {
      return {
        family,
        given,
        literal,
        isCorporate: false,
      };
    }
  }

  // "Given Middle Family" format
  const tokens = literal.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) {
    return {
      family: tokens[0],
      given: "",
      literal,
      isCorporate: false,
    };
  }

  // Handle common multi-word family particles (van, von, de, del, la, le, di, da)
  const particles = new Set([
    "van",
    "von",
    "de",
    "del",
    "della",
    "der",
    "den",
    "la",
    "le",
    "di",
    "da",
    "dos",
    "das",
    "st.",
    "st",
  ]);
  let familyStart = tokens.length - 1;
  while (
    familyStart > 1 &&
    particles.has(tokens[familyStart - 1].toLowerCase())
  ) {
    familyStart -= 1;
  }

  const family = tokens.slice(familyStart).join(" ");
  const given = tokens.slice(0, familyStart).join(" ");
  return {
    family,
    given,
    literal,
    isCorporate: false,
  };
}

/**
 * Parse author strings or arrays into structured author objects.
 * Supports:
 *   - string[]
 *   - Semicolon-separated ("Zhang, Baobao; Dafoe, Allan")
 *   - "and" / "&" separated ("Baobao Zhang and Allan Dafoe")
 *   - Comma-separated full names ("Baobao Zhang, Allan Dafoe")
 *   - Single "Last, First" ("Zhang, Baobao")
 *   - Corporate / institutional authors ("Pew Research Center")
 */
export function parseAuthors(
  authorsInput?: string | string[] | null
): ParsedAuthor[] {
  if (!authorsInput) return [];

  if (Array.isArray(authorsInput)) {
    return authorsInput
      .flatMap((item) => parseAuthors(item))
      .filter((a): a is ParsedAuthor => Boolean(a));
  }

  const cleaned = cleanOptionalText(authorsInput);
  if (!cleaned) return [];

  // Strip trailing "et al." marker cleanly if attached at the end
  const withoutEtAl = cleaned.replace(/,?\s+et\s+al\.?$/i, "").trim();
  if (!withoutEtAl) return [];

  // Corporate author as the entire field
  if (
    !withoutEtAl.includes(";") &&
    !/\s+(?:and|&)\s+/i.test(withoutEtAl) &&
    isCorporateAuthorName(withoutEtAl)
  ) {
    return [
      {
        family: withoutEtAl,
        given: "",
        literal: withoutEtAl,
        isCorporate: true,
      },
    ];
  }

  let segments: string[];
  if (withoutEtAl.includes(";")) {
    segments = withoutEtAl
      .split(/\s*;\s*/)
      .flatMap((seg) => seg.split(/\s+(?:and|&)\s+/i));
  } else if (/\s+and\s+|\s*&\s*/i.test(withoutEtAl)) {
    // Check for "Last, F., & Last2, G." pattern (each person has a comma)
    const ampersandParts = withoutEtAl.split(/\s*(?:,\s*)?(?:&|\band\b)\s+/i);
    segments = [];
    for (const part of ampersandParts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      // Split comma-separated "Last, F., Last2, G." or "First Last, First2 Last2"
      const commaTokens = trimmed.split(/\s*,\s*/).filter(Boolean);
      const looksLikeInvertedPairs =
        commaTokens.length >= 2 &&
        commaTokens.length % 2 === 0 &&
        commaTokens.every((t, idx) =>
          idx % 2 === 1 ? /^[A-Z]\.?(\s*[A-Z]\.?)*$|^\S+$/.test(t) : !/\s/.test(t) || /^[A-Za-zÀ-ÖØ-öø-ÿ'-]+\s+[A-Za-zÀ-ÖØ-öø-ÿ'-]+$/.test(t)
        );
      if (commaTokens.length === 2 && !/\s/.test(commaTokens[0])) {
        // Likely single "Last, First"
        segments.push(trimmed);
      } else if (
        commaTokens.length > 2 &&
        commaTokens.every((t) => t.includes(" "))
      ) {
        segments.push(...commaTokens);
      } else if (looksLikeInvertedPairs && commaTokens.length >= 4) {
        for (let i = 0; i < commaTokens.length; i += 2) {
          segments.push(`${commaTokens[i]}, ${commaTokens[i + 1]}`);
        }
      } else if (
        commaTokens.length === 2 &&
        commaTokens[0].includes(" ") &&
        commaTokens[1].includes(" ")
      ) {
        segments.push(...commaTokens);
      } else {
        segments.push(trimmed);
      }
    }
  } else if (withoutEtAl.includes(",")) {
    const commaTokens = withoutEtAl.split(/\s*,\s*/).filter(Boolean);
    if (
      commaTokens.length === 2 &&
      !commaTokens[0].includes(" ") &&
      !isCorporateAuthorName(commaTokens[0])
    ) {
      // Single "Last, First"
      segments = [withoutEtAl];
    } else if (commaTokens.every((t) => t.includes(" ") || isCorporateAuthorName(t))) {
      // Comma-separated list of full names: "Alice Smith, Bob Jones"
      segments = commaTokens;
    } else {
      segments = [withoutEtAl];
    }
  } else {
    segments = [withoutEtAl];
  }

  return segments
    .map((seg) => parseSingleAuthor(seg))
    .filter((a): a is ParsedAuthor => a !== null);
}

/**
 * Infer whether a study should be exported as a journal article (`@article` / `JOUR`)
 * or a technical/survey report (`@techreport` / `RPRT`).
 */
export function inferBibTeXEntryType(
  paper: PaperCitationInput
): BibTeXEntryType {
  const paperType = cleanOptionalText(paper.paper_type);
  if (paperType) {
    if (REPORT_TYPE_PATTERN.test(paperType)) return "techreport";
    if (/\b(article|journal|conference|proceedings)\b/i.test(paperType)) {
      return "article";
    }
  }

  const sourceTitle = cleanOptionalText(paper.source_title);
  const sourceOrg = cleanOptionalText(paper.source_organization);
  const authors = parseAuthors(paper.authors);

  if (sourceTitle && JOURNAL_HINT_PATTERN.test(sourceTitle)) {
    return "article";
  }

  if (
    (sourceTitle && REPORT_ORG_PATTERN.test(sourceTitle)) ||
    (sourceOrg && REPORT_ORG_PATTERN.test(sourceOrg))
  ) {
    return "techreport";
  }

  if (
    authors.length > 0 &&
    authors.every((a) => a.isCorporate) &&
    !sourceTitle
  ) {
    return "techreport";
  }

  if (!sourceTitle && sourceOrg) {
    return "techreport";
  }

  return "article";
}

function toAsciiSlug(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "")
    .toLowerCase();
}

/**
 * Generate a deterministic, ASCII-safe BibTeX/Pandoc citation key
 * (e.g., `zhang2019artificial`, `pewresearchcenter2023public`).
 * When `usedKeys` is supplied, collisions receive deterministic `a`, `b`, `c` suffixes.
 */
export function generateCitationKey(
  paper: PaperCitationInput,
  usedKeys?: Set<string>
): string {
  const authors = parseAuthors(paper.authors);
  let authorPart = "";
  if (authors.length > 0) {
    const first = authors[0];
    authorPart = toAsciiSlug(first.isCorporate ? first.literal : first.family);
  } else {
    const org =
      cleanOptionalText(paper.source_organization) ??
      cleanOptionalText(paper.source_title);
    if (org) {
      authorPart = toAsciiSlug(org.split(/\s+/).slice(0, 2).join(""));
    }
  }
  if (authorPart.length > 20) {
    authorPart = authorPart.slice(0, 20);
  }

  const year = extractYear(paper.year);
  const yearPart = year ? String(year) : "nd";

  const title = cleanOptionalText(paper.title) ?? "";
  const titleWords = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .map((w) => w.toLowerCase())
    .filter((w) => w.length >= 2);

  const significantWord =
    titleWords.find((w) => !TITLE_STOPWORDS.has(w)) ?? titleWords[0] ?? "";
  const titlePart = significantWord.slice(0, 14);

  let baseKey = "";
  if (authorPart) {
    baseKey = `${authorPart}${yearPart}${titlePart}`;
  } else {
    const docSlug = toAsciiSlug(
      cleanOptionalText(paper.document_id) ?? cleanOptionalText(paper.id) ?? "study"
    );
    baseKey = `aishare${docSlug}${year ? yearPart : ""}`;
  }

  // Ensure key starts with an ASCII letter for strict BibTeX compatibility
  if (!/^[a-z]/.test(baseKey)) {
    baseKey = `ref${baseKey}`;
  }

  if (!usedKeys) return baseKey;

  if (!usedKeys.has(baseKey)) {
    usedKeys.add(baseKey);
    return baseKey;
  }

  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  for (let i = 0; i < alphabet.length; i += 1) {
    const candidate = `${baseKey}${alphabet[i]}`;
    if (!usedKeys.has(candidate)) {
      usedKeys.add(candidate);
      return candidate;
    }
  }

  let suffix = 2;
  while (usedKeys.has(`${baseKey}_${suffix}`)) {
    suffix += 1;
  }
  const candidate = `${baseKey}_${suffix}`;
  usedKeys.add(candidate);
  return candidate;
}

/**
 * Escape LaTeX / BibTeX special characters and normalize whitespace/quotes
 * so arbitrary paper titles or notes never corrupt BibTeX syntax.
 */
export function escapeBibTeX(value: string): string {
  const normalized = value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2013/g, "--")
    .replace(/\u2014/g, "---")
    .trim();

  let escaped = "";
  for (const ch of normalized) {
    switch (ch) {
      case "\\":
        escaped += "\\textbackslash{}";
        break;
      case "{":
        escaped += "\\{";
        break;
      case "}":
        escaped += "\\}";
        break;
      case "&":
        escaped += "\\&";
        break;
      case "%":
        escaped += "\\%";
        break;
      case "$":
        escaped += "\\$";
        break;
      case "#":
        escaped += "\\#";
        break;
      case "_":
        escaped += "\\_";
        break;
      case "~":
        escaped += "\\textasciitilde{}";
        break;
      case "^":
        escaped += "\\textasciicircum{}";
        break;
      default:
        escaped += ch;
        break;
    }
  }
  return escaped;
}

/**
 * Escape a BibTeX title and preserve uppercase capitalization of known
 * technical/geographic acronyms (e.g., {AI}, {LLMs}, {EU}, {GDPR}).
 */
export function formatBibTeXTitle(title: string): string {
  const escaped = escapeBibTeX(title);
  return escaped.replace(/\b([A-Za-z][A-Za-z0-9&]{1,7})\b/g, (token) => {
    if (ACRONYMS_TO_PROTECT.has(token)) {
      return `{${token}}`;
    }
    return token;
  });
}

function formatBibTeXAuthors(authors: ParsedAuthor[]): string | null {
  if (authors.length === 0) return null;
  return authors
    .map((author) => {
      if (author.isCorporate) {
        return `{${escapeBibTeX(author.literal)}}`;
      }
      if (author.given) {
        return `${escapeBibTeX(author.family)}, ${escapeBibTeX(author.given)}`;
      }
      return escapeBibTeX(author.family);
    })
    .join(" and ");
}

/**
 * Format a single study/paper as a BibTeX `@article` or `@techreport` entry.
 */
export function formatBibTeXEntry(
  paper: PaperCitationInput,
  citationKey?: string,
  options?: Pick<CitationExportOptions, "includeAttribution">
): string {
  const includeAttribution = options?.includeAttribution ?? true;
  const key = citationKey ?? generateCitationKey(paper);
  const entryType = inferBibTeXEntryType(paper);
  const authors = parseAuthors(paper.authors);
  const year = extractYear(paper.year);
  const title = cleanOptionalText(paper.title) ?? "Untitled Study";
  const sourceTitle = cleanOptionalText(paper.source_title);
  const sourceOrg = cleanOptionalText(paper.source_organization);
  const docId = cleanOptionalText(paper.document_id);
  const { doi, url } = normalizeDoiAndUrl(paper.doi, paper.link);

  const fields: Array<[string, string]> = [];

  const formattedAuthors = formatBibTeXAuthors(authors);
  if (formattedAuthors) {
    fields.push(["author", formattedAuthors]);
  } else if (sourceOrg) {
    fields.push(["author", `{${escapeBibTeX(sourceOrg)}}`]);
  }

  fields.push(["title", formatBibTeXTitle(title)]);

  if (entryType === "article") {
    if (sourceTitle) {
      fields.push(["journal", escapeBibTeX(sourceTitle)]);
    } else if (sourceOrg) {
      fields.push(["journal", escapeBibTeX(sourceOrg)]);
    }
  } else {
    const institution = sourceOrg ?? sourceTitle;
    if (institution) {
      fields.push(["institution", escapeBibTeX(institution)]);
    }
  }

  if (year !== null) {
    fields.push(["year", String(year)]);
  }

  if (doi) {
    fields.push(["doi", escapeBibTeX(doi)]);
  }

  if (url) {
    fields.push(["url", escapeBibTeX(url)]);
  }

  if (includeAttribution) {
    const docSuffix = docId ? ` (Document ID: ${docId})` : "";
    fields.push([
      "note",
      escapeBibTeX(
        `Indexed via AI SHARE${docSuffix}, GRAIL, Purdue University. Original study rights remain with respective owners.`
      ),
    ]);
  }

  const lines = fields.map(
    ([field, val], idx) =>
      `  ${field} = {${val}}${idx < fields.length - 1 ? "," : ""}`
  );
  return `@${entryType}{${key},\n${lines.join("\n")}\n}`;
}

/**
 * Format multiple papers into a complete `.bib` file with deterministic keys
 * and an AI SHARE attribution + data-rights comment header.
 */
export function formatBibTeXBibliography(
  papers: PaperCitationInput[],
  options?: CitationExportOptions
): string {
  const includeAttribution = options?.includeAttribution ?? true;
  const usedKeys = new Set<string>();
  const entries = papers.map((paper) => {
    const key = generateCitationKey(paper, usedKeys);
    return { key, entry: formatBibTeXEntry(paper, key, { includeAttribution }) };
  });

  if (options?.sortEntries) {
    entries.sort((a, b) => a.key.localeCompare(b.key));
  }

  const headerLines: string[] = [];
  if (includeAttribution) {
    headerLines.push(`% Generated from ${AI_SHARE_PORTAL_ATTRIBUTION}`);
    if (options?.exportDate) {
      headerLines.push(`% Export date: ${options.exportDate}`);
    }
    headerLines.push(`% Portal repository: ${AI_SHARE_PORTAL_URL}`);
    headerLines.push(`% ${AI_SHARE_DATA_RIGHTS_NOTICE}`);
    headerLines.push("");
  }

  return `${headerLines.join("\n")}${entries.map((e) => e.entry).join("\n\n")}\n`;
}

function sanitizeRisValue(value: string): string {
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Format a single study/paper as an RIS record (`TY  - JOUR` or `RPRT` .. `ER  - `).
 */
export function formatRISEntry(
  paper: PaperCitationInput,
  citationKey?: string,
  options?: Pick<CitationExportOptions, "includeAttribution">
): string {
  const includeAttribution = options?.includeAttribution ?? true;
  const key = citationKey ?? generateCitationKey(paper);
  const entryType = inferBibTeXEntryType(paper);
  const risType = entryType === "techreport" ? "RPRT" : "JOUR";
  const authors = parseAuthors(paper.authors);
  const year = extractYear(paper.year);
  const title = cleanOptionalText(paper.title) ?? "Untitled Study";
  const sourceTitle = cleanOptionalText(paper.source_title);
  const sourceOrg = cleanOptionalText(paper.source_organization);
  const country = cleanOptionalText(paper.country);
  const docId = cleanOptionalText(paper.document_id);
  const { doi, url } = normalizeDoiAndUrl(paper.doi, paper.link);

  const lines: string[] = [`TY  - ${risType}`, `ID  - ${sanitizeRisValue(key)}`];

  if (authors.length > 0) {
    for (const author of authors) {
      const formatted = author.isCorporate
        ? author.literal
        : author.given
          ? `${author.family}, ${author.given}`
          : author.family;
      lines.push(`AU  - ${sanitizeRisValue(formatted)}`);
    }
  } else if (sourceOrg) {
    lines.push(`AU  - ${sanitizeRisValue(sourceOrg)}`);
  }

  lines.push(`TI  - ${sanitizeRisValue(title)}`);

  if (year !== null) {
    lines.push(`PY  - ${year}`);
  }

  if (entryType === "article") {
    if (sourceTitle) {
      lines.push(`JO  - ${sanitizeRisValue(sourceTitle)}`);
    }
    if (sourceOrg && sourceOrg !== sourceTitle) {
      lines.push(`PB  - ${sanitizeRisValue(sourceOrg)}`);
    }
  } else {
    const publisher = sourceOrg ?? sourceTitle;
    if (publisher) {
      lines.push(`PB  - ${sanitizeRisValue(publisher)}`);
    }
    if (sourceTitle && sourceTitle !== publisher) {
      lines.push(`T2  - ${sanitizeRisValue(sourceTitle)}`);
    }
  }

  if (country) {
    lines.push(`CY  - ${sanitizeRisValue(country)}`);
  }

  if (doi) {
    lines.push(`DO  - ${sanitizeRisValue(doi)}`);
  }

  if (url) {
    lines.push(`UR  - ${sanitizeRisValue(url)}`);
  }

  if (includeAttribution) {
    const docNote = docId ? ` Document ID: ${docId}.` : "";
    lines.push(
      `N1  - ${sanitizeRisValue(
        `Indexed via ${AI_SHARE_PORTAL_ATTRIBUTION}${docNote} Portal metadata schema is Apache-2.0; original study and survey instrument rights remain with respective owners.`
      )}`
    );
  }

  // Standard RIS terminator requires a trailing space after the hyphen
  lines.push("ER  - ");
  return lines.join("\n");
}

/**
 * Format multiple studies into an RIS bibliography file (`.ris`).
 */
export function formatRISBibliography(
  papers: PaperCitationInput[],
  options?: CitationExportOptions
): string {
  const includeAttribution = options?.includeAttribution ?? true;
  const usedKeys = new Set<string>();
  const records = papers.map((paper) => {
    const key = generateCitationKey(paper, usedKeys);
    return { key, text: formatRISEntry(paper, key, { includeAttribution }) };
  });

  if (options?.sortEntries) {
    records.sort((a, b) => a.key.localeCompare(b.key));
  }

  return `${records.map((r) => r.text).join("\n\n")}\n`;
}

function formatGivenInitials(given: string): string {
  const tokens = given
    .replace(/\./g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  return tokens
    .map((token) => {
      if (token.includes("-")) {
        return token
          .split("-")
          .filter(Boolean)
          .map((part) => `${part[0].toUpperCase()}.`)
          .join("-");
      }
      return `${token[0].toUpperCase()}.`;
    })
    .join(" ");
}

function formatSingleApaAuthor(author: ParsedAuthor): string {
  if (author.isCorporate) {
    return author.literal;
  }
  const initials = author.given ? formatGivenInitials(author.given) : "";
  return initials ? `${author.family}, ${initials}` : author.family;
}

function formatApaAuthorList(authors: ParsedAuthor[]): string | null {
  if (authors.length === 0) return null;
  const formatted = authors.map(formatSingleApaAuthor);
  if (formatted.length === 1) {
    return formatted[0];
  }
  if (formatted.length === 2) {
    return `${formatted[0]}, & ${formatted[1]}`;
  }
  if (formatted.length <= 20) {
    return `${formatted.slice(0, -1).join(", ")}, & ${formatted[formatted.length - 1]}`;
  }
  // APA 7th rule for 21+ authors: list first 19, ellipsis, then final author
  return `${formatted.slice(0, 19).join(", ")}, ... ${formatted[formatted.length - 1]}`;
}

function ensureTerminalPunctuation(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (/[.!?]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

/**
 * Format a single study/paper as an APA 7th edition plain-text reference.
 */
export function formatAPAReference(paper: PaperCitationInput): string {
  const authors = parseAuthors(paper.authors);
  const year = extractYear(paper.year);
  const yearToken = year !== null ? `(${year}).` : "(n.d.).";
  const title = cleanOptionalText(paper.title) ?? "Untitled study";
  const sourceTitle = cleanOptionalText(paper.source_title);
  const sourceOrg = cleanOptionalText(paper.source_organization);
  const { doiUrl, url } = normalizeDoiAndUrl(paper.doi, paper.link);

  const authorText =
    formatApaAuthorList(authors) ??
    sourceOrg ??
    sourceTitle ??
    "Unknown Author";

  const parts: string[] = [
    ensureTerminalPunctuation(authorText),
    yearToken,
    ensureTerminalPunctuation(title),
  ];

  const venue = sourceTitle ?? sourceOrg;
  if (venue && venue.toLowerCase() !== authorText.toLowerCase()) {
    parts.push(ensureTerminalPunctuation(venue));
  }

  const finalLink = doiUrl ?? url;
  if (finalLink) {
    parts.push(finalLink);
  }

  return parts.join(" ");
}

/**
 * Format an APA 7th plain-text reference list with the standard AI SHARE
 * portal attribution & data-rights footer.
 */
export function formatAPABibliography(
  papers: PaperCitationInput[],
  options?: CitationExportOptions
): string {
  const includeAttribution = options?.includeAttribution ?? true;
  const references = papers.map((paper) => formatAPAReference(paper));

  if (options?.sortEntries) {
    references.sort((a, b) => a.localeCompare(b));
  }

  const sections: string[] = [references.join("\n\n")];

  if (includeAttribution) {
    const dateLine = options?.exportDate
      ? `Exported on ${options.exportDate} via `
      : "Exported via ";
    sections.push(
      [
        "---",
        "AI SHARE Portal Attribution & Data Rights",
        `${dateLine}${AI_SHARE_PORTAL_ATTRIBUTION} (${AI_SHARE_PORTAL_URL})`,
        AI_SHARE_DATA_RIGHTS_NOTICE,
      ].join("\n")
    );
  }

  return `${sections.join("\n\n")}\n`;
}

/**
 * Deduplicate studies/papers from a set of survey questions and assign a single
 * consistent citation key map shared across BibTeX, RIS, APA, and Markdown codebooks.
 */
export function extractUniquePapersFromQuestions(
  questions: QuestionPaperRef[]
): ExtractedPapersResult {
  const paperMap = new Map<string, PaperCitationInput>();
  const questionToGroupId = new Map<string, string>();

  for (const q of questions) {
    const docId = cleanOptionalText(q.document_id);
    const paperId = cleanOptionalText(q.paper_id);
    const { doi } = normalizeDoiAndUrl(q.paper_doi, q.paper_link);
    const title = cleanOptionalText(q.paper_title);
    const year =
      extractYear(q.paper_year) ??
      extractYear(q.year) ??
      extractYear(q.display_year) ??
      extractYear(q.survey_year);

    const groupKey =
      (paperId ? `id:${paperId}` : null) ??
      (docId ? `doc:${docId}` : null) ??
      (doi ? `doi:${doi.toLowerCase()}` : null) ??
      (title ? `title:${title.toLowerCase()}::${year ?? "nd"}` : null) ??
      `question:${q.id}`;

    questionToGroupId.set(q.id, groupKey);

    const existing = paperMap.get(groupKey);
    if (!existing) {
      paperMap.set(groupKey, {
        id: paperId ?? docId ?? q.id,
        document_id: docId,
        title: title ?? (docId ? `AI SHARE Study ${docId}` : "Untitled Study"),
        authors: q.paper_authors ?? null,
        year,
        doi: q.paper_doi ?? null,
        link: q.paper_link ?? null,
        source_title: q.source_title ?? null,
        source_organization: q.source_organization ?? null,
        country: q.country ?? null,
        paper_type: q.paper_type ?? null,
      });
    } else {
      // Backfill any richer fields seen on subsequent questions from the same study
      if (!existing.document_id && docId) existing.document_id = docId;
      if (!existing.authors && q.paper_authors) existing.authors = q.paper_authors;
      if (!existing.year && year !== null) existing.year = year;
      if (!existing.doi && q.paper_doi) existing.doi = q.paper_doi;
      if (!existing.link && q.paper_link) existing.link = q.paper_link;
      if (!existing.source_title && q.source_title) existing.source_title = q.source_title;
      if (!existing.source_organization && q.source_organization) {
        existing.source_organization = q.source_organization;
      }
      if (!existing.country && q.country) existing.country = q.country;
      if (!existing.paper_type && q.paper_type) existing.paper_type = q.paper_type;
    }
  }

  const usedKeys = new Set<string>();
  const papers: PaperCitationInput[] = [];
  const groupToKey = new Map<string, string>();
  const citationKeysByPaperId: Record<string, string> = {};

  paperMap.forEach((paper, groupKey) => {
    const key = generateCitationKey(paper, usedKeys);
    papers.push(paper);
    groupToKey.set(groupKey, key);
    citationKeysByPaperId[paper.id] = key;
  });

  const citationKeysByQuestionId: Record<string, string> = {};
  questionToGroupId.forEach((groupKey, questionId) => {
    const key = groupToKey.get(groupKey);
    if (key) {
      citationKeysByQuestionId[questionId] = key;
    }
  });

  return {
    papers,
    citationKeysByPaperId,
    citationKeysByQuestionId,
  };
}
