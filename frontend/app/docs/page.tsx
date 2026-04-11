import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Documentation — AI SHARE",
  description: "Metadata schema, coding procedures, and contribution guidelines.",
};

export default function DocsPage() {
  return (
    <div className="prose prose-stone mx-auto max-w-3xl">
      <h1>Documentation</h1>
      <p>
        This page provides the metadata schema (codebook), coding procedures, and
        best practices for contributing new studies to AI SHARE. For beta, content
        is embedded here; it can later be sourced from <code>docs/schema.md</code> and{" "}
        <code>docs/contributing.md</code>.
      </p>

      <h2>Metadata schema</h2>
      <p>
        AI SHARE organizes data at three levels: <strong>Paper</strong>,{" "}
        <strong>Survey</strong>, and <strong>Question</strong>.
      </p>
      <ul>
        <li>
          <strong>Paper / Study</strong>: Document ID, DOI, title, authors, year,
          source organization, region/country (if at paper level). Internal
          status fields are not exposed on the public portal.
        </li>
        <li>
          <strong>Survey</strong>: Linked to a paper. Country, fieldwork date,
          sample size.
        </li>
        <li>
          <strong>Question</strong>: Linked to a survey or paper. Question text,
          response options/scale, category/topic tags, and percentages
          (agreement/neutral/disagreement) when available.
        </li>
      </ul>
      <p>
        The portal normalizes Airtable field names into stable API fields (e.g.{" "}
        <code>question_text</code>, <code>country</code>, <code>year</code>) so
        that consumers get a consistent schema regardless of base column names.
      </p>

      <h2>Coding procedures</h2>
      <p>
        Coders read papers and survey documents and enter structured information
        into Airtable. Decisions about how to map free-text (e.g. response
        scales, topics) into categories follow project-specific coding guidelines
        maintained by the research team. The web portal is read-only and does not
        alter coding procedures.
      </p>

      <h2>Best practices for contributing new studies</h2>
      <p>To add a new paper to AI SHARE:</p>
      <ol>
        <li>Obtain access to the project Airtable base (contact the team).</li>
        <li>Create a record in the Paper-level table with DOI, title, authors,
            year, source, and country/region as applicable.</li>
        <li>Add Survey-level records linked to the paper (country, fieldwork
            date, sample size).</li>
        <li>Add Question-level records linked to the survey or paper (question
            text, scale, category/topic, and any percentage breakdowns).</li>
        <li>Do not expose internal fields (coder names, status, deadlines) in
            any public-facing export.</li>
      </ol>

      <h2>Data limitations & quality notes</h2>
      <p>
        The dataset is curated by humans and may have gaps, delays, or
        inconsistencies. Country and year are derived from paper or survey
        metadata where available. Categories and topics may vary across studies.
        The portal is provided as a beta for exploration and export; always
        verify critical values against original sources when citing.
      </p>
    </div>
  );
}
