import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchPaper } from "@/lib/api";
import { formatCountryDisplay } from "@/lib/countryNames";

export default async function PaperDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let paper;
  try {
    paper = await fetchPaper(id);
  } catch {
    notFound();
  }

  return (
    <div className="space-y-6">
      <Link href="/database" className="text-sm text-stone-500 hover:underline">
        ← Back to database
      </Link>
      <article className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-stone-900">{paper.title || paper.document_id || "Untitled"}</h1>
        {paper.document_id && (
          <p className="mt-1 text-sm text-stone-500">Document ID: {paper.document_id}</p>
        )}
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          {paper.year != null && (
            <>
              <dt className="text-stone-500">Year</dt>
              <dd>{paper.year}</dd>
            </>
          )}
          {paper.doi && (
            <>
              <dt className="text-stone-500">DOI</dt>
              <dd>
                <a
                  href={`https://doi.org/${paper.doi}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  {paper.doi}
                </a>
              </dd>
            </>
          )}
          {paper.authors && (
            <>
              <dt className="text-stone-500">Authors</dt>
              <dd>{paper.authors}</dd>
            </>
          )}
          {paper.source_organization && (
            <>
              <dt className="text-stone-500">Source</dt>
              <dd>{paper.source_organization}</dd>
            </>
          )}
          {formatCountryDisplay(paper.country) && (
            <>
              <dt className="text-stone-500">Country</dt>
              <dd>{formatCountryDisplay(paper.country)}</dd>
            </>
          )}
        </dl>

        {paper.surveys.length > 0 && (
          <section className="mt-6">
            <h2 className="text-lg font-semibold text-stone-800">Surveys</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {paper.surveys.map((s) => (
                <li key={s.id} className="flex gap-2 text-stone-600">
                  <span>{formatCountryDisplay(s.country) || "—"}</span>
                  <span>{s.fieldwork_date || ""}</span>
                  {s.sample_size != null && <span>n={s.sample_size}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {paper.questions.length > 0 && (
          <section className="mt-6">
            <h2 className="text-lg font-semibold text-stone-800">Questions</h2>
            <ul className="mt-2 space-y-2">
              {paper.questions.map((q) => (
                <li key={q.id}>
                  <Link
                    href={`/questions/${q.id}`}
                    className="text-blue-600 hover:underline"
                  >
                    {q.question_text_snippet || q.id}
                  </Link>
                  {q.category && (
                    <span className="ml-2 text-sm text-stone-500">{q.category}</span>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-stone-500">
              Export all questions for this paper from the{" "}
              <Link href="/database" className="text-blue-600 hover:underline">Database</Link> with filters.
            </p>
          </section>
        )}
      </article>
    </div>
  );
}
