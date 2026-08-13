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

const HOME_TOPIC_ORDER: HomeTopic[] = ["Ethics", "Privacy", "Bias", "Governance", "Safety"];

/**
 * Real ethics/privacy/bias/governance/safety tag(s) for a question, matched
 * against its Airtable "Question Topic 2/3" values (the `topics` array from
 * the API — see backend/app/utils/normalize.py extract_topic_strings) using
 * the same aliases as HOME_TOPIC_CATEGORY_ALIASES. This intentionally does
 * NOT fall back to the raw "Question Topic 1" AI-type category (e.g. `"Narrow"
 * AI, or Domain Artificial Intelligence`) — that field describes what kind of
 * AI the question is about, not an ethics/governance theme, so a question
 * with no home-topic match returns [] and should render no tag.
 */
export function questionHomeTopics(topics: unknown): HomeTopic[] {
  const list = Array.isArray(topics)
    ? topics.filter((t): t is string => typeof t === "string" && t.trim() !== "")
    : [];
  if (list.length === 0) return [];
  const haystacks = list.map((t) => t.toLowerCase());

  return HOME_TOPIC_ORDER.filter((topic) =>
    HOME_TOPIC_CATEGORY_ALIASES[topic].some((alias) => {
      const a = alias.toLowerCase();
      return haystacks.some((h) => h.includes(a) || a.includes(h));
    })
  );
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
