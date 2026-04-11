"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  API_ERROR_MESSAGE,
  API_TIMEOUT_MESSAGE,
  fetchPapers,
  fetchQuestions,
  exportQuestionsCsv,
  exportQuestionsJsonUrl,
  isApiTimeoutError,
  type PaperSummary,
  type QuestionSummary,
} from "@/lib/api";
import { HomeTopic, homeTopicToSearchParam, isHomeTopic } from "@/lib/topicMapping";
import LoadingSpinner from "@/app/components/LoadingSpinner";

type Tab = "papers" | "questions";

const PAGE_SIZE = 20;

export default function SearchPageClient() {
  const searchParams = useSearchParams();
  const topicParam = searchParams.get("topic");
  const tabParam = searchParams.get("tab");
  const qParam = (searchParams.get("q") || "").trim();
  const initialTopic = isHomeTopic(topicParam) ? topicParam : null;

  const [tab, setTab] = useState<Tab>("papers");
  const [q, setQ] = useState(qParam);
  const [country, setCountry] = useState("");
  const [yearMin, setYearMin] = useState("");
  const [yearMax, setYearMax] = useState("");
  const [category, setCategory] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [page, setPage] = useState(1);
  const [papers, setPapers] = useState<PaperSummary[]>([]);
  const [questions, setQuestions] = useState<QuestionSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [topicFilter, setTopicFilter] = useState<HomeTopic | null>(initialTopic);

  useEffect(() => {
    const nextTab: Tab = tabParam === "questions" ? "questions" : "papers";
    const nextTopic = isHomeTopic(topicParam) ? topicParam : null;
    setTab(nextTab);
    setTopicFilter(nextTab === "questions" ? nextTopic : null);
    setQ(qParam);
    setPage(1);
  }, [tabParam, topicParam, qParam]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    if (tab === "papers") {
      fetchPapers({
        q: q || undefined,
        country: country || undefined,
        year_min: yearMin ? parseInt(yearMin, 10) : undefined,
        year_max: yearMax ? parseInt(yearMax, 10) : undefined,
        source: sourceTitle || undefined,
        page,
        page_size: PAGE_SIZE,
      })
        .then((r) => {
          setPapers(r.papers ?? []);
          setTotal(r.total ?? 0);
        })
        .catch((e) => {
          setPapers([]);
          setTotal(0);
          setError(
            isApiTimeoutError(e) ? API_TIMEOUT_MESSAGE : API_ERROR_MESSAGE
          );
        })
        .finally(() => setLoading(false));
    } else {
      fetchQuestions({
        q: q || undefined,
        country: country || undefined,
        year_min: yearMin ? parseInt(yearMin, 10) : undefined,
        year_max: yearMax ? parseInt(yearMax, 10) : undefined,
        category: category || undefined,
        source: sourceTitle || undefined,
        search: topicFilter ? homeTopicToSearchParam(topicFilter) : undefined,
        page,
        page_size: PAGE_SIZE,
      })
        .then((r) => {
          setQuestions(Array.isArray(r.questions) ? r.questions : []);
          setTotal(typeof r.total === "number" ? r.total : 0);
        })
        .catch((e) => {
          setQuestions([]);
          setTotal(0);
          setError(
            isApiTimeoutError(e) ? API_TIMEOUT_MESSAGE : API_ERROR_MESSAGE
          );
        })
        .finally(() => setLoading(false));
    }
  }, [tab, q, country, yearMin, yearMax, category, sourceTitle, page, topicFilter]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const isEmpty =
    !loading &&
    !error &&
    ((tab === "papers" && papers.length === 0) ||
      (tab === "questions" && questions.length === 0));

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-bold text-[#111827]">Search & Browse</h1>

      <div className="flex gap-2 border-b border-[#e5e7eb]">
        <button
          type="button"
          onClick={() => {
            setTab("papers");
            setPage(1);
            setTopicFilter(null);
          }}
          className={`px-4 py-2 font-medium ${tab === "papers" ? "border-b-2 border-[#4f46e5] text-[#4f46e5]" : "text-[#6b7280] hover:text-[#111827]"}`}
        >
          Browse Papers
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("questions");
            setPage(1);
          }}
          className={`px-4 py-2 font-medium ${tab === "questions" ? "border-b-2 border-[#4f46e5] text-[#4f46e5]" : "text-[#6b7280] hover:text-[#111827]"}`}
        >
          Browse Questions
        </button>
      </div>

      <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-sm">
        <p className="mb-3 text-sm font-medium text-[#374151]">Filters (match Airtable columns)</p>
        {topicFilter && (
          <p className="mb-3 text-xs text-[#6b7280]">
            Topic mode: showing questions matched to <span className="font-medium text-[#111827]">{topicFilter}</span> from homepage mapping.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="search"
            placeholder="Keyword (q)"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none focus:ring-1 focus:ring-[#4f46e5]"
          />
          <input
            type="text"
            placeholder="Respondent country"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none focus:ring-1 focus:ring-[#4f46e5]"
          />
          <input
            type="number"
            placeholder="Year from"
            value={yearMin}
            onChange={(e) => {
              setYearMin(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none focus:ring-1 focus:ring-[#4f46e5]"
          />
          <input
            type="number"
            placeholder="Year to"
            value={yearMax}
            onChange={(e) => {
              setYearMax(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none focus:ring-1 focus:ring-[#4f46e5]"
          />
          <input
            type="text"
            placeholder={tab === "papers" ? "Source title" : "Source (paper)"}
            value={sourceTitle}
            onChange={(e) => {
              setSourceTitle(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none focus:ring-1 focus:ring-[#4f46e5]"
          />
          {tab === "questions" && (
            <input
              type="text"
              placeholder="Category (Question Topic 1)"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm focus:border-[#4f46e5] focus:outline-none focus:ring-1 focus:ring-[#4f46e5]"
            />
          )}
        </div>
      </div>

      {tab === "questions" && (
        <div className="flex gap-2">
          <a
            href={exportQuestionsCsv({
              q,
              country,
              year_min: yearMin,
              year_max: yearMax,
              category,
              source: sourceTitle,
              search: topicFilter
                ? homeTopicToSearchParam(topicFilter)
                : undefined,
            })}
            download="questions.csv"
            className="rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm font-medium text-[#374151] hover:bg-[#f9fafb]"
          >
            Export CSV
          </a>
          <a
            href={exportQuestionsJsonUrl({
              q,
              country,
              year_min: yearMin,
              year_max: yearMax,
              category,
              source: sourceTitle,
              search: topicFilter
                ? homeTopicToSearchParam(topicFilter)
                : undefined,
            })}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm font-medium text-[#374151] hover:bg-[#f9fafb]"
          >
            Export JSON
          </a>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-8">
          <LoadingSpinner />
        </div>
      ) : isEmpty ? (
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-6 text-center shadow-sm">
          <p className="text-sm text-[#6b7280]">No results found</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-[#6b7280]">{total} result(s)</p>

          {tab === "papers" && (
            <ul className="space-y-3">
              {papers.map((p) => (
                <li
                  key={p.id}
                  className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-sm transition hover:border-[#c7d2fe]"
                >
                  <div>
                    <Link
                      href={`/papers/${p.id}`}
                      className="font-semibold text-[#111827] hover:text-[#4f46e5] hover:underline"
                    >
                      {p.title || p.document_id || "Untitled"}
                    </Link>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#6b7280]">
                      {p.document_id && <span>Document ID: {p.document_id}</span>}
                      {p.year != null && <span>Year: {p.year}</span>}
                      {p.source_title && <span>Source: {p.source_title}</span>}
                      {p.authors && <span>Authors: {p.authors}</span>}
                      {p.country && <span>Country: {p.country}</span>}
                    </div>
                    <div className="mt-1 flex gap-2 text-sm">
                      {p.doi && (
                        <a
                          href={p.doi.startsWith("http") ? p.doi : `https://doi.org/${p.doi}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#4f46e5] hover:underline"
                        >
                          DOI/Link
                        </a>
                      )}
                      {p.link && !p.doi && (
                        <a
                          href={p.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#4f46e5] hover:underline"
                        >
                          Link
                        </a>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {tab === "questions" && (
            <ul className="space-y-3">
              {questions.map((qu) => (
                <li
                  key={qu.id}
                  className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-sm transition hover:border-[#c7d2fe]"
                >
                  <div>
                    <Link
                      href={`/questions/${qu.id}`}
                      className="font-medium text-[#111827] hover:text-[#4f46e5] hover:underline"
                    >
                      {qu.question_text_snippet || "No text"}
                    </Link>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#6b7280]">
                      {qu.category && <span>Category (Topic 1): {qu.category}</span>}
                      {qu.country && <span>Respondent country: {qu.country}</span>}
                      {qu.year != null && <span>Year: {qu.year}</span>}
                    </div>
                    {qu.paper_title && (
                      <div className="mt-2 text-sm">
                        Paper:{" "}
                        <Link
                          href={qu.paper_id ? `/papers/${qu.paper_id}` : "#"}
                          className="text-[#4f46e5] hover:underline"
                        >
                          {qu.paper_title}
                        </Link>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {totalPages > 1 && (
            <div className="flex justify-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-[#e5e7eb] bg-white px-3 py-1.5 text-sm font-medium text-[#374151] disabled:opacity-50 hover:bg-[#f9fafb]"
              >
                Previous
              </button>
              <span className="py-1.5 text-sm text-[#6b7280]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-[#e5e7eb] bg-white px-3 py-1.5 text-sm font-medium text-[#374151] disabled:opacity-50 hover:bg-[#f9fafb]"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
