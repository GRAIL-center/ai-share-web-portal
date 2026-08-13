import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { fetchPaper, fetchQuestion, type QuestionDetail } from "@/lib/api";
import { questionHomeTopics } from "@/lib/topicMapping";
import { formatCountryDisplay } from "@/lib/countryNames";

/** paper_doi in this base is sometimes already a full URL, sometimes a bare DOI. */
function resolveExternalLink(raw: string): string {
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://doi.org/${trimmed}`;
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <path d="M16 2v4M8 2v4M3 10h18" strokeLinecap="round" />
    </svg>
  );
}

function UsersIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" strokeLinecap="round" />
      <circle cx="9" cy="7" r="4" />
    </svg>
  );
}

function GlobeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" strokeLinecap="round" />
    </svg>
  );
}

function ExternalLinkIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M15 3h6v6M10 14 21 3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronLeftIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[#9ca3af] ring-1 ring-[#e5e7eb]">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-[#9ca3af]">{label}</p>
        <p className="mt-0.5 text-sm font-medium text-[#111827]">{value}</p>
      </div>
    </div>
  );
}

export default async function QuestionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let question: QuestionDetail;
  try {
    question = await fetchQuestion(id);
  } catch {
    notFound();
  }

  const paper = question.paper_id
    ? await fetchPaper(question.paper_id).catch(() => null)
    : null;
  const relatedQuestions = (paper?.questions || [])
    .filter((q) => q.id !== id)
    .slice(0, 4);

  const tags = questionHomeTopics(question.topics);
  const paperTitle = paper?.title || question.paper_title || null;
  const sourceLink = question.paper_doi ? resolveExternalLink(question.paper_doi) : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <Link
        href="/database"
        className="inline-flex items-center gap-1 text-sm font-medium text-[#6b7280] transition hover:text-[#111827]"
      >
        <ChevronLeftIcon />
        Back to Database
      </Link>

      <article className="mt-6 rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm sm:p-8">
        {tags.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-[#e0e7ff] px-3 py-1 text-xs font-medium text-[#4f46e5]"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        <h1 className="text-2xl font-bold leading-snug text-[#111827] sm:text-3xl">
          {question.question_text || question.question_text_snippet || "Untitled question"}
        </h1>

        {paperTitle && (
          <p className="mt-3 text-sm text-[#6b7280]">
            Source:{" "}
            {question.paper_id ? (
              <Link
                href={`/papers/${question.paper_id}`}
                className="font-medium text-[#4f46e5] hover:underline"
              >
                {paperTitle}
              </Link>
            ) : (
              <span className="font-medium text-[#374151]">{paperTitle}</span>
            )}
            {question.year != null && <span className="text-[#9ca3af]"> · {question.year}</span>}
          </p>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] p-5">
            <h2 className="text-sm font-semibold text-[#111827]">Question details</h2>
            <div className="mt-4 space-y-4">
              <InfoRow
                icon={
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                    <path d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                }
                label="Response scale"
                value={question.response_scale || "Not specified"}
              />
            </div>
          </div>
          <div className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] p-5">
            <h2 className="text-sm font-semibold text-[#111827]">Study details</h2>
            <div className="mt-4 space-y-4">
              <InfoRow icon={<GlobeIcon />} label="Country" value={formatCountryDisplay(question.country) || "Not available"} />
              <InfoRow
                icon={<UsersIcon />}
                label="Sample size"
                value={question.sample_size != null ? question.sample_size.toLocaleString() : "Not available"}
              />
              <InfoRow
                icon={<CalendarIcon />}
                label="Fieldwork date"
                value={question.fieldwork_date || "Not available"}
              />
            </div>
          </div>
        </div>

        {(paperTitle || sourceLink) && (
          <div className="mt-6 flex flex-col gap-3 rounded-xl border border-[#e5e7eb] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111827]">Source paper</h2>
              <p className="mt-1 truncate text-sm text-[#4b5563]">
                {paperTitle || "Untitled paper"}
                {question.year != null ? ` (${question.year})` : ""}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              {question.paper_id && (
                <Link
                  href={`/papers/${question.paper_id}`}
                  className="rounded-full border border-[#e5e7eb] px-4 py-2 text-sm font-medium text-[#374151] transition hover:bg-[#f9fafb]"
                >
                  View paper
                </Link>
              )}
              {sourceLink && (
                <a
                  href={sourceLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#5e5ce6] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#4f4dd4]"
                >
                  View source
                  <ExternalLinkIcon />
                </a>
              )}
            </div>
          </div>
        )}
      </article>

      {relatedQuestions.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-[#111827]">More questions from this study</h2>
          <ul className="mt-4 grid list-none grid-cols-1 gap-4 sm:grid-cols-2">
            {relatedQuestions.map((rq) => {
              const rqTags = questionHomeTopics(rq.topics);
              return (
                <li key={rq.id}>
                  <Link
                    href={`/questions/${rq.id}`}
                    className="block rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    {rqTags.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {rqTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-[#e0e7ff] px-2 py-0.5 text-[11px] font-medium text-[#4f46e5]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="line-clamp-3 text-sm font-medium leading-snug text-[#111827]">
                      {rq.question_text_snippet || rq.id}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
