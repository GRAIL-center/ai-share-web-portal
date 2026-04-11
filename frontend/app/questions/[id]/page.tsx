import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchQuestion } from "@/lib/api";

export default async function QuestionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let question;
  try {
    question = await fetchQuestion(id);
  } catch {
    notFound();
  }

  return (
    <div className="space-y-6">
      <Link href="/database" className="text-sm text-stone-500 hover:underline">
        ← Back to database
      </Link>
      <article className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-stone-900">Question</h1>
        <p className="mt-2 text-stone-700">
          {question.question_text || question.question_text_snippet || "No text"}
        </p>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          {question.response_scale && (
            <>
              <dt className="text-stone-500">Response scale</dt>
              <dd>{question.response_scale}</dd>
            </>
          )}
          {question.category && (
            <>
              <dt className="text-stone-500">Category / topic</dt>
              <dd>{question.category}</dd>
            </>
          )}
          {question.country && (
            <>
              <dt className="text-stone-500">Country</dt>
              <dd>{question.country}</dd>
            </>
          )}
          {question.fieldwork_date && (
            <>
              <dt className="text-stone-500">Fieldwork date</dt>
              <dd>{question.fieldwork_date}</dd>
            </>
          )}
          {question.sample_size != null && (
            <>
              <dt className="text-stone-500">Sample size</dt>
              <dd>{question.sample_size}</dd>
            </>
          )}
          {question.paper_id && (
            <>
              <dt className="text-stone-500">Source paper</dt>
              <dd>
                <Link
                  href={`/papers/${question.paper_id}`}
                  className="text-blue-600 hover:underline"
                >
                  {question.paper_title || question.paper_id}
                </Link>
                {question.paper_doi && (
                  <a
                    href={`https://doi.org/${question.paper_doi}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-2 text-blue-600 hover:underline"
                  >
                    DOI
                  </a>
                )}
              </dd>
            </>
          )}
        </dl>
      </article>
    </div>
  );
}
