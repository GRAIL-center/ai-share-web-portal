"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  API_ERROR_MESSAGE,
  API_TIMEOUT_MESSAGE,
  fetchQuestions,
  isApiTimeoutError,
  type QuestionSummary,
} from "@/lib/api";
import { categoryToTags, homeTopicToSearchParam, type HomeTopic } from "@/lib/topicMapping";
import LoadingSpinner from "./LoadingSpinner";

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
  question: string;
  source: string;
  year: string;
};

const HOMEPAGE_TOPICS: HomeTopic[] = [
  "Ethics",
  "Privacy",
  "Bias",
  "Governance",
  "Safety",
];

const PREVIEW_LIMIT = 3;
const FETCH_RETRY_ATTEMPTS = 3;
const FETCH_RETRY_DELAY_MS = 2_000;

function waitForRetry(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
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

  const tags = categoryToTags(
    (question as QuestionSummary & { category?: unknown }).category
  );

  return {
    id,
    tags,
    question: question.question_text_snippet || "",
    source: question.paper_title || "Source not linked",
    year: question.year != null ? String(question.year) : "—",
  };
}

function cardsFromRows(rows: QuestionSummary[]): CardData[] {
  const list = Array.isArray(rows) ? rows : [];
  return list
    .map(mapQuestionToCard)
    .filter((c): c is CardData => c != null);
}

export default function ExploreQuestionsByTopic() {
  const [activeTopic, setActiveTopic] = useState<HomeTopic>("Ethics");
  const [cards, setCards] = useState<CardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const fetchGenerationRef = useRef(0);

  useEffect(() => {
    const ac = new AbortController();
    const topic = activeTopic;
    const gen = ++fetchGenerationRef.current;

    setLoading(true);
    setLoadError(null);

    void (async () => {
      try {
        let lastError: unknown = null;
        for (let attempt = 1; attempt <= FETCH_RETRY_ATTEMPTS; attempt += 1) {
          try {
            const res = await fetchQuestions(
              {
                search: homeTopicToSearchParam(topic),
                limit: PREVIEW_LIMIT,
                page: 1,
              },
              { signal: ac.signal }
            );
            if (gen !== fetchGenerationRef.current) return;
            const rows = Array.isArray(res?.questions) ? res.questions : [];
            setCards(cardsFromRows(rows));
            return;
          } catch (e: unknown) {
            if (e instanceof DOMException && e.name === "AbortError") return;
            if (gen !== fetchGenerationRef.current) return;
            lastError = e;
            if (attempt < FETCH_RETRY_ATTEMPTS) {
              await waitForRetry(FETCH_RETRY_DELAY_MS, ac.signal);
              if (ac.signal.aborted) return;
            }
          }
        }

        if (gen !== fetchGenerationRef.current) return;
        if (isApiTimeoutError(lastError)) {
          setLoadError(API_TIMEOUT_MESSAGE);
        } else {
          setLoadError(API_ERROR_MESSAGE);
        }
      } finally {
        if (gen === fetchGenerationRef.current) setLoading(false);
      }
    })();

    return () => ac.abort();
  }, [activeTopic]);

  return (
    <section className="py-12 md:py-16" aria-label="Explore questions by topic">
      <h2 className="px-4 text-center text-xl font-semibold tracking-wide text-[#111827] md:text-2xl">
        Explore Questions by Topic
      </h2>

      <div className="mt-4 flex justify-center" role="tablist" aria-label="Topics">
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
        {loading && (
          <div className="mt-8 flex justify-center px-4">
            <LoadingSpinner />
          </div>
        )}
        {!loading && loadError && (
          <p className="mt-6 px-4 text-center text-sm text-[#b45309]">{loadError}</p>
        )}
        {!loading && !loadError && cards.length === 0 && (
          <p className="mt-6 px-4 text-center text-sm text-[#6b7280]">
            No questions found for this topic
          </p>
        )}

        {!loading && !loadError && cards.length > 0 && (
          <div className="mt-8">
            <div className="grid grid-cols-1 gap-5 px-4 md:grid-cols-3">
              {cards.map((card, index) => (
                <Link
                  key={`${card.id}-${index}`}
                  href={`/questions/${encodeURIComponent(card.id)}`}
                  className="group flex h-full flex-col rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  {card.tags.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {card.tags.map((tag, ti) => (
                        <span
                          key={`${tag}-${ti}`}
                          className="rounded-full bg-[#f3f4f6] px-2.5 py-1 text-xs text-[#4b5563]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="mb-4 line-clamp-4 flex-1 text-[15px] leading-snug font-semibold text-[#111827]">
                    {card.question}
                  </p>
                  <div className="mt-auto border-t border-[#f3f4f6] pt-3">
                    <p className="text-xs text-[#6b7280]">Source / study</p>
                    <p className="mt-1 text-sm font-medium text-[#111827] line-clamp-2">
                      {card.source}
                    </p>
                    <p className="mt-2 text-xs text-[#6b7280]">
                      Year: {card.year}
                    </p>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#4f46e5]">
                    Read question
                    <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  </span>
                </Link>
              ))}
            </div>
            <div className="mt-8 text-center">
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
    </section>
  );
}
