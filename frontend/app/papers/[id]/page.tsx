"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchPaper, type PaperDetail } from "@/lib/api";

function Skeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="h-4 w-36 rounded bg-[#e5e7eb] dark:bg-[#334155]" />
      <div className="rounded-lg border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-[#334155] dark:bg-[#1e293b]">
        <div className="h-7 w-2/3 rounded bg-[#e5e7eb] dark:bg-[#334155]" />
        <div className="mt-4 space-y-3">
          {[70, 55, 80, 45].map((w, i) => (
            <div key={i} className="h-4 rounded bg-[#e5e7eb] dark:bg-[#334155]" style={{ width: `${w}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function PaperDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const [paper, setPaper] = useState<PaperDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchPaper(params.id)
      .then((data) => { if (!cancelled) setPaper(data); })
      .catch(() => { if (!cancelled) setError("Paper not found or unavailable."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [params.id]);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        href="/database"
        className="text-sm text-[#6b7280] hover:underline dark:text-[#94a3b8]"
      >
        ← Back to database
      </Link>

      {loading ? (
        <Skeleton />
      ) : error || !paper ? (
        <div className="rounded-lg border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-[#334155] dark:bg-[#1e293b]">
          <p className="text-[#b45309] dark:text-[#fbbf24]">{error ?? "Paper not found."}</p>
          <Link
            href="/database"
            className="mt-3 inline-block text-sm text-[#5e5ce6] hover:underline dark:text-[#7c7af0]"
          >
            Browse all papers
          </Link>
        </div>
      ) : (
        <article className="rounded-lg border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-[#334155] dark:bg-[#1e293b]">
          <h1 className="text-2xl font-bold text-[#111827] dark:text-[#f8fafc]">
            {paper.title || paper.document_id || "Untitled"}
          </h1>
          {paper.document_id && (
            <p className="mt-1 text-sm text-[#6b7280] dark:text-[#94a3b8]">
              Document ID: {paper.document_id}
            </p>
          )}

          <dl className="mt-4 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
            {paper.year != null && (
              <>
                <dt className="font-medium text-[#6b7280] dark:text-[#94a3b8]">Year</dt>
                <dd className="text-[#111827] dark:text-[#f1f5f9]">{paper.year}</dd>
              </>
            )}
            {paper.doi && (
              <>
                <dt className="font-medium text-[#6b7280] dark:text-[#94a3b8]">DOI</dt>
                <dd>
                  <a
                    href={`https://doi.org/${paper.doi}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#5e5ce6] hover:underline dark:text-[#7c7af0]"
                  >
                    {paper.doi}
                  </a>
                </dd>
              </>
            )}
            {paper.link && paper.link !== paper.doi && (
              <>
                <dt className="font-medium text-[#6b7280] dark:text-[#94a3b8]">Link</dt>
                <dd>
                  <a
                    href={paper.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-[#5e5ce6] hover:underline dark:text-[#7c7af0]"
                  >
                    {paper.link}
                  </a>
                </dd>
              </>
            )}
            {paper.authors && (
              <>
                <dt className="font-medium text-[#6b7280] dark:text-[#94a3b8]">Authors</dt>
                <dd className="text-[#111827] dark:text-[#f1f5f9]">{paper.authors}</dd>
              </>
            )}
            {paper.source_organization && (
              <>
                <dt className="font-medium text-[#6b7280] dark:text-[#94a3b8]">Source</dt>
                <dd className="text-[#111827] dark:text-[#f1f5f9]">{paper.source_organization}</dd>
              </>
            )}
            {paper.country && (
              <>
                <dt className="font-medium text-[#6b7280] dark:text-[#94a3b8]">Country</dt>
                <dd className="text-[#111827] dark:text-[#f1f5f9]">{paper.country}</dd>
              </>
            )}
          </dl>

          {paper.surveys.length > 0 && (
            <section className="mt-6 border-t border-[#f3f4f6] pt-5 dark:border-[#334155]">
              <h2 className="text-lg font-semibold text-[#111827] dark:text-[#f1f5f9]">
                Surveys ({paper.surveys.length})
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                {paper.surveys.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap gap-3 text-[#4b5563] dark:text-[#cbd5e1]"
                  >
                    <span className="font-medium">{s.country || "—"}</span>
                    {s.fieldwork_date && <span>{s.fieldwork_date}</span>}
                    {s.sample_size != null && (
                      <span className="text-[#6b7280] dark:text-[#94a3b8]">
                        n={s.sample_size.toLocaleString()}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {paper.questions.length > 0 && (
            <section className="mt-6 border-t border-[#f3f4f6] pt-5 dark:border-[#334155]">
              <h2 className="text-lg font-semibold text-[#111827] dark:text-[#f1f5f9]">
                Questions ({paper.questions.length})
              </h2>
              <ul className="mt-3 space-y-3">
                {paper.questions.map((q) => (
                  <li key={q.id} className="flex flex-col gap-0.5 sm:flex-row sm:items-start sm:gap-3">
                    <Link
                      href={`/questions/${encodeURIComponent(q.id)}`}
                      className="text-sm text-[#5e5ce6] hover:underline dark:text-[#7c7af0]"
                    >
                      {q.question_text_snippet || q.id}
                    </Link>
                    {q.category && (
                      <span className="shrink-0 rounded-full bg-[#e0e7ff] px-2 py-0.5 text-xs text-[#4f46e5] dark:bg-[#1e1b4b] dark:text-[#a5b4fc]">
                        {q.category}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-[#6b7280] dark:text-[#94a3b8]">
                Export all questions from the{" "}
                <Link href="/database" className="text-[#5e5ce6] hover:underline dark:text-[#7c7af0]">
                  Database
                </Link>{" "}
                with filters.
              </p>
            </section>
          )}

          {paper.surveys.length === 0 && paper.questions.length === 0 && (
            <p className="mt-6 text-sm text-[#6b7280] dark:text-[#94a3b8]">
              No surveys or questions are linked to this paper yet.
            </p>
          )}
        </article>
      )}
    </div>
  );
}
