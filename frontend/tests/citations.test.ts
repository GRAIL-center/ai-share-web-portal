import test from "node:test";
import assert from "node:assert/strict";
import {
  AI_SHARE_DATA_RIGHTS_NOTICE,
  AI_SHARE_PORTAL_ATTRIBUTION,
  escapeBibTeX,
  extractUniquePapersFromQuestions,
  formatAPABibliography,
  formatAPAReference,
  formatBibTeXBibliography,
  formatBibTeXEntry,
  formatBibTeXTitle,
  formatRISBibliography,
  formatRISEntry,
  generateCitationKey,
  inferBibTeXEntryType,
  normalizeDoiAndUrl,
  parseAuthors,
  type PaperCitationInput,
} from "../lib/citations.ts";

test("normalizeDoiAndUrl normalizes bare DOIs, doi: prefixes, dx.doi.org URLs, and blocks unsafe schemes", () => {
  assert.deepEqual(normalizeDoiAndUrl("10.1038/s41586-023-00001-x."), {
    doi: "10.1038/s41586-023-00001-x",
    doiUrl: "https://doi.org/10.1038/s41586-023-00001-x",
    url: "https://doi.org/10.1038/s41586-023-00001-x",
  });

  assert.deepEqual(
    normalizeDoiAndUrl("DOI: 10.1177/1461444823000002", "https://example.org/paper"),
    {
      doi: "10.1177/1461444823000002",
      doiUrl: "https://doi.org/10.1177/1461444823000002",
      url: "https://example.org/paper",
    }
  );

  assert.deepEqual(
    normalizeDoiAndUrl("http://dx.doi.org/10.1016/j.trf.2021.00001;"),
    {
      doi: "10.1016/j.trf.2021.00001",
      doiUrl: "https://doi.org/10.1016/j.trf.2021.00001",
      url: "https://doi.org/10.1016/j.trf.2021.00001",
    }
  );

  // Airtable DOI/Link column containing a non-DOI URL
  assert.deepEqual(
    normalizeDoiAndUrl("https://www.pewresearch.org/internet/2023/ai-report/"),
    {
      doi: null,
      doiUrl: null,
      url: "https://www.pewresearch.org/internet/2023/ai-report/",
    }
  );

  // Unsafe URI schemes must be rejected
  assert.deepEqual(
    normalizeDoiAndUrl("javascript:alert(1)", "data:text/html,<script>x</script>"),
    {
      doi: null,
      doiUrl: null,
      url: null,
    }
  );
});

test("parseAuthors handles semicolon lists, 'and'/'&', diacritics, particles, and corporate authors", () => {
  const semi = parseAuthors("Müller, Lukas; García-López, Sofía; van der Berg, Jan");
  assert.equal(semi.length, 3);
  assert.deepEqual(
    semi.map((a) => [a.family, a.given, a.isCorporate]),
    [
      ["Müller", "Lukas", false],
      ["García-López", "Sofía", false],
      ["van der Berg", "Jan", false],
    ]
  );

  const andList = parseAuthors("Baobao Zhang and Allan Dafoe");
  assert.equal(andList.length, 2);
  assert.equal(andList[0].family, "Zhang");
  assert.equal(andList[0].given, "Baobao");
  assert.equal(andList[1].family, "Dafoe");
  assert.equal(andList[1].given, "Allan");

  const corp = parseAuthors("Pew Research Center");
  assert.equal(corp.length, 1);
  assert.equal(corp[0].isCorporate, true);
  assert.equal(corp[0].literal, "Pew Research Center");

  const oecd = parseAuthors("OECD");
  assert.equal(oecd.length, 1);
  assert.equal(oecd[0].isCorporate, true);
});

test("generateCitationKey is deterministic, ASCII-folds diacritics, skips stopwords, and disambiguates collisions", () => {
  const used = new Set<string>();
  const p1: PaperCitationInput = {
    id: "rec1",
    authors: "Müller, Lukas; Chen, Wei",
    year: 2023,
    title: "The Future of AI Governance in Europe",
  };
  const p2: PaperCitationInput = {
    id: "rec2",
    authors: "Müller, Lukas",
    year: 2023,
    title: "A Future Perspective on Robotics",
  };
  const p3: PaperCitationInput = {
    id: "rec3",
    authors: "García-López, Sofía",
    year: null,
    title: "On Public Trust in Algorithms",
  };

  assert.equal(generateCitationKey(p1, used), "muller2023future");
  assert.equal(generateCitationKey(p2, used), "muller2023futurea");
  assert.equal(generateCitationKey(p3, used), "garcialopezndpublic");
});

test("escapeBibTeX and formatBibTeXTitle safely escape LaTeX specials and protect acronyms", () => {
  const escaped = escapeBibTeX(
    '100% of $AI & #ML_models {test} ~ ^ \\ \n"smart" — dash'
  );
  assert.ok(escaped.includes("\\%"));
  assert.ok(escaped.includes("\\$"));
  assert.ok(escaped.includes("\\&"));
  assert.ok(escaped.includes("\\#"));
  assert.ok(escaped.includes("\\_"));
  assert.ok(escaped.includes("\\{test\\}"));
  assert.ok(escaped.includes("\\textasciitilde{}"));
  assert.ok(escaped.includes("\\textasciicircum{}"));
  assert.ok(escaped.includes("\\textbackslash{}"));
  assert.ok(!escaped.includes("\n"));
  assert.ok(escaped.includes("---"));

  const protectedTitle = formatBibTeXTitle(
    "Public Attitudes Toward AI and LLMs Under EU GDPR"
  );
  assert.equal(
    protectedTitle,
    "Public Attitudes Toward {AI} and {LLMs} Under {EU} {GDPR}"
  );
});

test("inferBibTeXEntryType and formatBibTeXEntry produce valid @article and @techreport entries", () => {
  const article: PaperCitationInput = {
    id: "recArt1",
    document_id: "D0381",
    title: "Public Trust in AI & Automation (50% Threshold)",
    authors: "Müller, Lukas; Patel, Ananya",
    year: 2022,
    source_title: "Public Opinion Quarterly",
    doi: "10.1093/poq/nfac001",
    paper_type: "Journal article",
  };
  assert.equal(inferBibTeXEntryType(article), "article");

  const bibArticle = formatBibTeXEntry(article, "muller2022public");
  assert.ok(bibArticle.startsWith("@article{muller2022public,"));
  assert.ok(bibArticle.includes("author = {Müller, Lukas and Patel, Ananya}"));
  assert.ok(
    bibArticle.includes("title = {Public Trust in {AI} \\& Automation (50\\% Threshold)}")
  );
  assert.ok(bibArticle.includes("journal = {Public Opinion Quarterly}"));
  assert.ok(bibArticle.includes("year = {2022}"));
  assert.ok(bibArticle.includes("doi = {10.1093/poq/nfac001}"));
  assert.ok(bibArticle.includes("url = {https://doi.org/10.1093/poq/nfac001}"));
  assert.ok(bibArticle.includes("Document ID: D0381"));

  const report: PaperCitationInput = {
    id: "recRep1",
    document_id: "D0527",
    title: "Americans' Views of AI in Daily Life",
    authors: "Pew Research Center",
    year: 2023,
    source_organization: "Pew Research Center",
    link: "https://www.pewresearch.org/internet/",
    paper_type: "Survey report",
  };
  assert.equal(inferBibTeXEntryType(report), "techreport");

  const bibReport = formatBibTeXEntry(report, "pewresearchcenter2023americans");
  assert.ok(bibReport.startsWith("@techreport{pewresearchcenter2023americans,"));
  assert.ok(bibReport.includes("author = {{Pew Research Center}}"));
  assert.ok(bibReport.includes("institution = {Pew Research Center}"));
  assert.ok(!bibReport.includes("journal ="));
});

test("formatBibTeXBibliography includes Apache-2.0 vs original-rights notice in header", () => {
  const out = formatBibTeXBibliography(
    [
      {
        id: "rec1",
        title: "AI Perceptions",
        authors: "Chen, Wei",
        year: 2024,
        source_title: "AI & Society",
      },
    ],
    { exportDate: "2026-12-19" }
  );
  assert.ok(out.includes("% Generated from"));
  assert.ok(out.includes("% Export date: 2026-12-19"));
  assert.ok(out.includes("Apache License 2.0"));
  assert.ok(out.includes("does not grant rights to indexed survey instruments"));
});

test("formatRISEntry and formatRISBibliography follow strict RIS tag formatting", () => {
  const article: PaperCitationInput = {
    id: "recArt1",
    document_id: "D0607",
    title: "Algorithmic News\nTrust Across Borders",
    authors: "García-López, Sofía; Okafor, Chinedu",
    year: 2023,
    source_title: "New Media & Society",
    doi: "https://doi.org/10.1177/1461444823000002",
    country: "United States",
  };
  const report: PaperCitationInput = {
    id: "recRep1",
    document_id: "D0451",
    title: "Governance of Autonomous Vehicles",
    authors: "OECD",
    year: 2023,
    source_organization: "OECD",
    paper_type: "Policy report",
  };

  const ris = formatRISBibliography([article, report]);
  assert.ok(ris.includes("TY  - JOUR\n"));
  assert.ok(ris.includes("TY  - RPRT\n"));
  assert.ok(ris.includes("AU  - García-López, Sofía\n"));
  assert.ok(ris.includes("AU  - Okafor, Chinedu\n"));
  assert.ok(ris.includes("TI  - Algorithmic News Trust Across Borders\n"));
  assert.ok(ris.includes("JO  - New Media & Society\n"));
  assert.ok(ris.includes("PB  - OECD\n"));
  assert.ok(ris.includes("DO  - 10.1177/1461444823000002\n"));
  assert.ok(ris.includes("ER  - \n"));
  assert.ok(ris.includes("Apache-2.0"));

  const single = formatRISEntry(article, "garcialopez2023algorithmic", {
    includeAttribution: false,
  });
  assert.ok(!single.includes("N1  - "));
  assert.ok(single.endsWith("ER  - "));
});

test("formatAPAReference handles 1, 2, 3+, 21+ authors, corporate authors, and missing years", () => {
  const single = formatAPAReference({
    id: "1",
    authors: "Baobao Zhang",
    year: 2020,
    title: "Public opinion on AI governance",
    source_title: "Journal of AI Research",
    doi: "10.1613/jair.1.12345",
  });
  assert.equal(
    single,
    "Zhang, B. (2020). Public opinion on AI governance. Journal of AI Research. https://doi.org/10.1613/jair.1.12345"
  );

  const two = formatAPAReference({
    id: "2",
    authors: "Zhang, Baobao; Dafoe, Allan",
    year: 2019,
    title: "Artificial intelligence: American attitudes and trends",
    source_organization: "Oxford Internet Institute",
  });
  assert.equal(
    two,
    "Zhang, B., & Dafoe, A. (2019). Artificial intelligence: American attitudes and trends. Oxford Internet Institute."
  );

  const corp = formatAPAReference({
    id: "3",
    authors: "Pew Research Center",
    year: null,
    title: "Public views on AI?",
    source_organization: "Pew Research Center",
    link: "https://www.pewresearch.org/internet/",
  });
  assert.equal(
    corp,
    "Pew Research Center. (n.d.). Public views on AI? https://www.pewresearch.org/internet/"
  );

  // 22 authors triggers APA 7th ellipsis rule (first 19, ..., last author)
  const manyAuthors = Array.from(
    { length: 22 },
    (_, i) => `Author${i + 1}, Given${i + 1}`
  ).join("; ");
  const apaMany = formatAPAReference({
    id: "4",
    authors: manyAuthors,
    year: 2024,
    title: "Global AI Attitudes Consortium Survey",
    source_title: "Nature Human Behaviour",
  });
  assert.ok(apaMany.includes("Author19, G., ... Author22, G."));
  assert.ok(!apaMany.includes("Author20"));
});

test("formatAPABibliography appends AI SHARE attribution & Apache-2.0 vs original-rights footer", () => {
  const apa = formatAPABibliography(
    [
      {
        id: "1",
        authors: "Kim, Jisoo",
        year: 2024,
        title: "Generative AI in classrooms",
        source_title: "Computers & Education",
      },
    ],
    { exportDate: "2026-12-19" }
  );
  assert.ok(apa.includes("Kim, J. (2024)."));
  assert.ok(apa.includes(AI_SHARE_PORTAL_ATTRIBUTION));
  assert.ok(apa.includes(AI_SHARE_DATA_RIGHTS_NOTICE));
  assert.ok(apa.includes("Exported on 2026-12-19"));
});

test("extractUniquePapersFromQuestions deduplicates papers and maps consistent citation keys", () => {
  const extracted = extractUniquePapersFromQuestions([
    {
      id: "q1",
      paper_id: "recP1",
      document_id: "D0381",
      paper_title: "Public Views on Automated Vehicles",
      paper_authors: "Müller, Lukas",
      year: 2021,
      paper_doi: "10.1016/j.trf.2021.00001",
    },
    {
      id: "q2",
      paper_id: "recP1",
      document_id: "D0381",
      paper_title: "Public Views on Automated Vehicles",
      year: 2021,
    },
    {
      id: "q3",
      paper_id: "recP2",
      document_id: "D0527",
      paper_title: "Algorithmic News Curation",
      paper_authors: "Pew Research Center",
      year: 2022,
    },
  ]);

  assert.equal(extracted.papers.length, 2);
  assert.equal(
    extracted.citationKeysByQuestionId.q1,
    extracted.citationKeysByQuestionId.q2
  );
  assert.equal(extracted.citationKeysByQuestionId.q1, "muller2021public");
  assert.equal(
    extracted.citationKeysByQuestionId.q3,
    "pewresearchcenter2022algorithmic"
  );
});
