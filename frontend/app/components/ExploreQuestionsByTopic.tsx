"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  API_TEMPORARY_FAILURE_MESSAGE,
  API_TIMEOUT_MESSAGE,
  API_WARMING_MESSAGE,
  fetchQuestions,
  fetchReady,
  isRetryableApiError,
  isWarmingError,
  type QuestionListResponse,
  type QuestionSummary,
} from "@/lib/api";
import {
  categoryAsString,
  categoryToTags,
  homeTopicToCategoryParam,
  type HomeTopic,
} from "@/lib/topicMapping";

function ChevronRight({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  );
}

type CardData = {
  id: string;
  tags: string[];
  rawCategory: string;
  question: string;
  source: string | null;
  paperId: string | null;
  year: string | null;
};

type UiPhase = "warming" | "loading" | "slow" | "ready" | "empty" | "error";

/** Session-scoped cache: survives remounts when navigating away and back. */
const topicCache = new Map<string, CardData[]>();

/** Deduplicate concurrent fetches for the same topic. */
const inflightTopicFetches = new Map<string, Promise<CardData[]>>();

const HOMEPAGE_TOPICS: HomeTopic[] = [
  "Ethics",
  "Privacy",
  "Bias",
  "Governance",
  "Safety",
];

const PREVIEW_LIMIT = 3;
const FETCH_TIMEOUT_MS = 25_000;
const READY_POLL_MS = 2_000;
const WARMUP_RETRY_BUDGET_MS = 60_000;
const BACKOFF_MS = [1_000, 2_000, 4_000, 8_000];
const SLOW_HINT_AFTER_MS = 12_000;
const DEFAULT_HOMEPAGE_TOPIC: HomeTopic = "Ethics";

function waitForRetry(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const id = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(id);
      signal.removeEventListener("abort", onAbort);
      resolve();
    };
    signal.addEventListener("abort", onAbort);
  });
}

function mapQuestionToCard(question: QuestionSummary): CardData | null {
  const id = String(question.id ?? "").trim();
  if (!id) return null;

  const cat = (question as QuestionSummary & { category?: unknown }).category;
  const tags = categoryToTags(cat);
  const rawCategory = categoryAsString(cat).trim();
  const year = question.display_year ?? question.year ?? null;
  const source = question.paper_title || question.source_title || null;

  return {
    id,
    tags,
    rawCategory,
    question: question.question_text_snippet || "",
    source,
    paperId: question.paper_id || null,
    year: year != null ? String(year) : null,
  };
}

function truncateCategoryLabel(raw: string, maxLen: number): string {
  if (!raw) return "";
  return raw.length > maxLen ? `${raw.slice(0, maxLen)}…` : raw;
}

function cardsFromRows(rows: QuestionSummary[]): CardData[] {
  const list = Array.isArray(rows) ? rows : [];
  return list
    .map(mapQuestionToCard)
    .filter((c): c is CardData => c != null);
}

function questionsFromResponse(res: QuestionListResponse | null | undefined): QuestionSummary[] {
  if (!res || typeof res !== "object") return [];
  return Array.isArray(res.questions) ? res.questions : [];
}

function topicFetchParams(topic: HomeTopic) {
  return {
    category: homeTopicToCategoryParam(topic),
    limit: PREVIEW_LIMIT,
    page: 1,
  };
}

function TopicCardSkeleton() {
  return (
    <div className="flex h-full min-h-[280px] flex-col rounded-3xl border border-[#e5e7eb] bg-white p-7 shadow-sm animate-pulse md:p-8">
      <div className="mb-3 flex gap-2">
        <div className="h-6 w-16 rounded-full bg-[#e5e7eb]" />
        <div className="h-6 w-20 rounded-full bg-[#e5e7eb]" />
      </div>
      <div className="mb-2 h-4 w-full rounded bg-[#e5e7eb]" />
      <div className="mb-2 h-4 w-5/6 rounded bg-[#e5e7eb]" />
      <div className="mb-4 h-4 w-2/3 rounded bg-[#e5e7eb]" />
      <div className="mt-auto border-t border-[#f3f4f6] pt-3">
        <div className="h-3 w-24 rounded bg-[#e5e7eb]" />
        <div className="mt-2 h-4 w-3/4 rounded bg-[#e5e7eb]" />
      </div>
    </div>
  );
}

/**
 * Fetch one topic with warmup-aware retries (1s, 2s, 4s, 8s) for up to 60s.
 * Deduplicates concurrent callers for the same topic key.
 */
async function fetchTopicCards(
  topic: HomeTopic,
  signal: AbortSignal
): Promise<CardData[]> {
  const cached = topicCache.get(topic);
  if (cached) return [...cached];

  const existing = inflightTopicFetches.get(topic);
  if (existing) {
    return existing.then((cards) => {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      return cards;
    });
  }

  const run = (async () => {
    const started = Date.now();
    let attempt = 0;
    let lastError: unknown = null;

    while (!signal.aborted) {
      attempt += 1;
      try {
        const params = topicFetchParams(topic);
        if (process.env.NODE_ENV === "development") {
          console.info("[ExploreQuestionsByTopic] fetch", {
            topic,
            attempt,
            request: `/api/questions?category=${encodeURIComponent(params.category)}&limit=${params.limit}&page=${params.page}`,
          });
        }
        const res = await fetchQuestions(params, {
          signal,
          timeoutMs: FETCH_TIMEOUT_MS,
        });
        const rows = questionsFromResponse(res);
        const nextCards = cardsFromRows(rows);
        topicCache.set(topic, nextCards);
        return nextCards;
      } catch (e: unknown) {
        if (e instanceof DOMException && e.name === "AbortError") throw e;
        lastError = e;
        if (process.env.NODE_ENV === "development") {
          console.error("[ExploreQuestionsByTopic] fetch error", { topic, attempt, error: e });
        }
        if (!isRetryableApiError(e) && !isWarmingError(e)) {
          throw e;
        }
        const elapsed = Date.now() - started;
        if (elapsed >= WARMUP_RETRY_BUDGET_MS) {
          throw lastError instanceof Error
            ? lastError
            : new Error(API_TEMPORARY_FAILURE_MESSAGE);
        }
        const delay = BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)];
        await waitForRetry(delay, signal);
        if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      }
    }
    throw new DOMException("Aborted", "AbortError");
  })();

  inflightTopicFetches.set(topic, run);
  try {
    return await run;
  } finally {
    inflightTopicFetches.delete(topic);
  }
}

export default function ExploreQuestionsByTopic() {
  const [activeTopic, setActiveTopic] = useState<HomeTopic>(DEFAULT_HOMEPAGE_TOPIC);
  const [cards, setCards] = useState<CardData[]>(() => {
    const c = topicCache.get(DEFAULT_HOMEPAGE_TOPIC);
    return c ? [...c] : [];
  });
  const [phase, setPhase] = useState<UiPhase>(() =>
    topicCache.has(DEFAULT_HOMEPAGE_TOPIC) ? "ready" : "warming"
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(
    topicCache.has(DEFAULT_HOMEPAGE_TOPIC) ? null : API_WARMING_MESSAGE
  );
  const [retryToken, setRetryToken] = useState(0);
  const fetchGenerationRef = useRef(0);
  const readyRef = useRef(false);

  const loadTopic = useCallback(
    async (topic: HomeTopic, signal: AbortSignal, gen: number) => {
      const hasCached = topicCache.has(topic);
      if (hasCached) {
        setCards([...(topicCache.get(topic) || [])]);
        setPhase("ready");
        setStatusMessage(null);
      } else {
        setCards([]);
        setPhase(readyRef.current ? "loading" : "warming");
        setStatusMessage(readyRef.current ? null : API_WARMING_MESSAGE);
      }

      const slowTimer = window.setTimeout(() => {
        if (gen === fetchGenerationRef.current && !topicCache.has(topic)) {
          setPhase("slow");
          setStatusMessage(API_TIMEOUT_MESSAGE);
        }
      }, SLOW_HINT_AFTER_MS);

      try {
        // Wait for readiness when cold (poll /ready every 2s, up to warmup budget)
        if (!readyRef.current && !topicCache.has(topic)) {
          const readyDeadline = Date.now() + WARMUP_RETRY_BUDGET_MS;
          while (!signal.aborted && Date.now() < readyDeadline) {
            try {
              const ready = await fetchReady({ signal, timeoutMs: 8_000 });
              if (process.env.NODE_ENV === "development") {
                console.info("[ExploreQuestionsByTopic] /ready", ready);
              }
              if (ready.has_data || ready.cache_status === "ready" || ready.cache_status === "stale") {
                readyRef.current = true;
                break;
              }
              setPhase("warming");
              setStatusMessage(API_WARMING_MESSAGE);
            } catch (e) {
              if (e instanceof DOMException && e.name === "AbortError") return;
              // Backend may be starting — keep warming UI
              setPhase("warming");
              setStatusMessage(API_WARMING_MESSAGE);
            }
            await waitForRetry(READY_POLL_MS, signal);
          }
        }

        if (signal.aborted || gen !== fetchGenerationRef.current) return;

        const nextCards = await fetchTopicCards(topic, signal);
        if (gen !== fetchGenerationRef.current) return;
        setCards([...nextCards]);
        setPhase(nextCards.length === 0 ? "empty" : "ready");
        setStatusMessage(null);
        readyRef.current = true;
      } catch (e: unknown) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        if (gen !== fetchGenerationRef.current) return;
        if (topicCache.has(topic)) {
          // Keep showing stale cards
          setCards([...(topicCache.get(topic) || [])]);
          setPhase("ready");
          setStatusMessage(null);
          return;
        }
        setPhase("error");
        setStatusMessage(API_TEMPORARY_FAILURE_MESSAGE);
      } finally {
        window.clearTimeout(slowTimer);
      }
    },
    []
  );

  useEffect(() => {
    const ac = new AbortController();
    const topic = activeTopic;
    const gen = ++fetchGenerationRef.current;
    void loadTopic(topic, ac.signal, gen);
    return () => ac.abort();
  }, [activeTopic, retryToken, loadTopic]);

  // Background prefetch of other topics once ready
  useEffect(() => {
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        if (!readyRef.current && !topicCache.size) return;
        for (const topic of HOMEPAGE_TOPICS) {
          if (ac.signal.aborted) return;
          if (topicCache.has(topic)) continue;
          if (topic === activeTopic) continue;
          try {
            await fetchTopicCards(topic, ac.signal);
          } catch {
            /* ignore prefetch failures */
          }
        }
      })();
    }, 800);
    return () => {
      window.clearTimeout(timer);
      ac.abort();
    };
  }, [activeTopic, phase]);

  const showSkeletons = phase === "warming" || phase === "loading" || phase === "slow";
  const showError = phase === "error";
  const showEmpty = phase === "empty";
  const showCards = phase === "ready" && cards.length > 0;

  return (
    <section
      className="px-4 py-[72px] sm:px-6 md:py-24 lg:px-8"
      aria-label="Explore questions by topic"
    >
      <div className="mx-auto max-w-6xl">
      <h2 className="text-center text-xl font-semibold tracking-wide text-[#111827] md:text-2xl">
        Explore Questions by Topic
      </h2>
      <p className="mx-auto mt-3 max-w-2xl text-center text-sm text-[#6b7280] md:text-base">
        Browse real survey questions from the AI SHARE research database, organized by theme.
      </p>

      <div className="mt-10 flex justify-center md:mt-12" role="tablist" aria-label="Topics">
        <div className="no-scrollbar md:no-scrollbar flex max-w-[calc(100vw-2rem)] gap-2 overflow-x-auto rounded-full bg-[#e0e7ff] p-1 md:max-w-none md:flex-wrap md:justify-center">
          {HOMEPAGE_TOPICS.map((topic) => {
            const isActive = activeTopic === topic;
            return (
              <button
                key={topic}
                type="button"
                role="tab"
                id={`explore-tab-${topic}`}
                tabIndex={isActive ? 0 : -1}
                aria-selected={isActive}
                aria-controls={`explore-panel-${topic}`}
                data-state={isActive ? "active" : "inactive"}
                onClick={() => setActiveTopic(topic)}
                className={
                  `relative shrink-0 rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#e0e7ff] ` +
                  (isActive
                    ? "z-10 bg-white text-[#111827] shadow-md ring-2 ring-[#4f46e5] ring-offset-1 ring-offset-[#e0e7ff]"
                    : "z-0 bg-transparent text-[#4b5563] hover:bg-white/80 hover:text-[#111827]")
                }
              >
                {topic}
              </button>
            );
          })}
        </div>
      </div>

      <div
        id={`explore-panel-${activeTopic}`}
        role="tabpanel"
        aria-labelledby={`explore-tab-${activeTopic}`}
      >
        {showSkeletons && (
          <div className="mt-12 md:mt-14">
            {statusMessage && (
              <p className="mb-4 text-center text-sm text-[#6b7280]" aria-live="polite">
                {statusMessage}
              </p>
            )}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-8">
              {[0, 1, 2].map((i) => (
                <TopicCardSkeleton key={i} />
              ))}
            </div>
          </div>
        )}

        {showError && (
          <div className="mt-10 text-center">
            <p className="text-sm text-[#b45309]">{statusMessage || API_TEMPORARY_FAILURE_MESSAGE}</p>
            <button
              type="button"
              onClick={() => {
                topicCache.delete(activeTopic);
                readyRef.current = false;
                setRetryToken((n) => n + 1);
              }}
              className="mt-3 inline-flex rounded-full border border-[#4f46e5] px-5 py-2 text-sm font-semibold text-[#4f46e5] transition hover:bg-[#eef2ff]"
            >
              Retry
            </button>
          </div>
        )}

        {showEmpty && (
          <p className="mt-10 text-center text-sm text-[#6b7280]">
            No questions found for this topic.
          </p>
        )}

        {showCards && (
          <div className="mt-12 md:mt-14">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-8">
              {cards.map((card, index) => (
                <div
                  key={`${card.id}-${index}`}
                  className="group relative flex h-full min-h-[280px] flex-col rounded-3xl border border-[#e5e7eb] bg-white p-7 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:p-8"
                >
                  {(card.tags.length > 0 || card.rawCategory) && (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {card.tags.length > 0
                        ? card.tags.map((tag, ti) => (
                            <span
                              key={`${tag}-${ti}`}
                              className="rounded-full bg-[#e0e7ff] px-2.5 py-1 text-xs font-medium text-[#4f46e5]"
                            >
                              {tag}
                            </span>
                          ))
                        : (
                            <span className="rounded-full bg-[#f3f4f6] px-2.5 py-1 text-xs text-[#6b7280]">
                              {truncateCategoryLabel(card.rawCategory, 30)}
                            </span>
                          )}
                    </div>
                  )}
                  {/* Stretched link: whole card opens the question; source link sits above it */}
                  <Link
                    href={`/questions/${encodeURIComponent(card.id)}`}
                    className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
                    aria-label={`Read question: ${card.question.slice(0, 80)}`}
                  >
                    <p className="mb-4 line-clamp-4 flex-1 text-[15px] leading-snug font-semibold text-[#111827]">
                      {card.question}
                    </p>
                  </Link>
                  <div className="mt-auto border-t border-[#f3f4f6] pt-3">
                    <p className="text-xs text-[#6b7280]">Source / study</p>
                    {card.source && card.paperId ? (
                      <Link
                        href={`/papers/${encodeURIComponent(card.paperId)}`}
                        className="relative z-10 mt-1 block text-sm font-medium text-[#4f46e5] line-clamp-2 hover:underline"
                      >
                        {card.source}
                      </Link>
                    ) : (
                      <p className={`mt-1 text-sm line-clamp-2 ${card.source ? "font-medium text-[#111827]" : "italic text-[#9ca3af]"}`}>
                        {card.source || "Source unavailable"}
                      </p>
                    )}
                    <p className="mt-2 text-xs text-[#6b7280]">
                      {card.year ? `Year: ${card.year}` : "Year unavailable"}
                    </p>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#4f46e5]">
                    Read question
                    <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-10 text-center md:mt-12">
              <Link
                href={`/database?topic=${encodeURIComponent(activeTopic)}`}
                className="inline-flex items-center gap-2 rounded-full border border-[#4f46e5] px-5 py-2 text-sm font-semibold text-[#4f46e5] transition hover:bg-[#eef2ff]"
              >
                Browse all questions in {activeTopic}
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}
      </div>
      </div>
    </section>
  );
}
