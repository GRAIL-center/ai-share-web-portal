import type { QuestionSummary } from "./api";

export type HomeTopic = "Ethics" | "Privacy" | "Bias" | "Governance" | "Safety";

/**
 * UI topic tabs → accepted Airtable Question Topic labels (esp. Topic 3).
 * Kept in sync with `backend/app/utils/topic_category_mapping.py`.
 */
export const HOME_TOPIC_CATEGORY_ALIASES: Record<HomeTopic, string[]> = {
  Ethics: ["Ethics", "AI Ethics", "Ethical Concerns"],
  Privacy: ["Privacy", "Data Privacy", "Safety, privacy, transparency"],
  Bias: [
    "Bias",
    "Fairness and Bias",
    "Algorithmic Bias",
    "Bias, discrimination, stereotype, fairness",
  ],
  Governance: ["Governance", "AI Governance", "Regulation"],
  Safety: [
    "Safety",
    "AI Safety",
    "Risk and Safety",
    "Safety, privacy, transparency",
    "Harm, concern",
  ],
};

/**
 * Client-side classification: question snippet + paper title + Airtable category.
 * Server uses the same lists in `backend/app/utils/home_topic_filter.py`.
 */
export const TOPIC_KEYWORDS: Record<HomeTopic, string[]> = {
  Ethics: ["ethics", "ethical", "moral", "fairness", "accountability"],
  Privacy: [
    "privacy",
    "data",
    "surveillance",
    "personal information",
    "tracking",
  ],
  Bias: [
    "bias",
    "discrimination",
    "fairness",
    "stereotype",
    "race",
    "gender",
  ],
  Governance: [
    "governance",
    "regulation",
    "policy",
    "law",
    "government",
    "oversight",
  ],
  Safety: [
    "safety",
    "risk",
    "harm",
    "dangerous",
    "threat",
    "security",
  ],
};

/** Lowercase API `search` param for GET /api/questions (database topic sidebar). */
export function homeTopicToSearchParam(topic: HomeTopic): string {
  return topic.toLowerCase();
}

/**
 * `category` query for homepage topic tabs.
 * Backend expands the label via HOME_TOPIC_CATEGORY_ALIASES.
 */
export function homeTopicToCategoryParam(topic: HomeTopic): string {
  return topic;
}

export function isHomeTopic(
  value: string | null | undefined
): value is HomeTopic {
  return (
    value === "Ethics" ||
    value === "Privacy" ||
    value === "Bias" ||
    value === "Governance" ||
    value === "Safety"
  );
}

export function categoryAsString(
  category: string | null | undefined | unknown
): string {
  if (typeof category === "string") return category;
  if (category == null) return "";
  if (typeof category === "number" || typeof category === "boolean")
    return String(category);
  if (Array.isArray(category)) {
    return category
      .filter((x) => x != null && String(x).trim())
      .map((x) => String(x).trim())
      .join(", ");
  }
  return "";
}

const CATEGORY_TO_TOPIC: Record<string, HomeTopic | null> = {
  '"Narrow" AI, or Domain Artificial Intelligence': "Ethics",
  "Automation or robots without specific mentions of AI technology": "Governance",
  "General AI (i.e., AI without mentioning anything)": "Ethics",
  '"Strong" AI, or high-level machine intelligence': "Safety",
  "Machine learning": "Bias",
  "Other": null,
};

export function categoryToTags(category: unknown): string[] {
  const s = categoryAsString(category).trim();
  if (!s) return [];

  return s
    .split(",")
    .map((raw) => {
      const trimmed = raw.trim();
      if (trimmed in CATEGORY_TO_TOPIC) {
        return CATEGORY_TO_TOPIC[trimmed];
      }
      return trimmed;
    })
    .filter((t): t is string => t !== null && t !== "");
}

function topicHaystack(question: QuestionSummary): string {
  const q = question as QuestionSummary & { category?: unknown };
  const cat = categoryAsString(q.category);
  return `${question.question_text_snippet || ""} ${question.paper_title || ""} ${cat}`.toLowerCase();
}

export function questionMatchesHomeTopic(
  topic: HomeTopic,
  question: QuestionSummary
): boolean {
  const haystack = topicHaystack(question);
  return TOPIC_KEYWORDS[topic].some((kw) => haystack.includes(kw.toLowerCase()));
}
