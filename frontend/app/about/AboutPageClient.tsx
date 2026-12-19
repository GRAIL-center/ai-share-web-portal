"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

const CONTACT_SECTION_ID = "contact-section";

function scrollToContact() {
  document.getElementById(CONTACT_SECTION_ID)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function TargetIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="4" />
    </svg>
  );
}

function PeopleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" strokeLinecap="round" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" strokeLinecap="round" />
    </svg>
  );
}

function RibbonIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path d="M12 15c-1.66 0-3-1.34-3-3V6c0-1.66 1.34-3 3-3s3 1.34 3 3v6c0 1.66-1.34 3-3 3z" strokeLinecap="round" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8" strokeLinecap="round" />
    </svg>
  );
}

function QuestionCircleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01" strokeLinecap="round" />
    </svg>
  );
}

function MailIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <path d="m22 6-10 7L2 6" strokeLinecap="round" />
    </svg>
  );
}

function MessageIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const FAQ_ITEMS: { q: string; a: string; linkResources?: boolean }[] = [
  {
    q: "What is AI SHARE?",
    a: "AI SHARE is a comprehensive database of survey questions related to AI safety, ethics, and governance. Our goal is to make AI research more accessible and foster collaboration across disciplines.",
  },
  {
    q: "Who can use this database?",
    a: "AI SHARE is free and open to everyone including researchers, policymakers, journalists, students, and the general public interested in AI survey research.",
  },
  {
    q: "How is the data collected and verified?",
    a: "Our team systematically reviews published academic papers, reports, and surveys. Each entry is verified for accuracy and includes complete metadata and source attribution.",
  },
  {
    q: "Can I contribute to the database?",
    a: "Yes! We welcome contributions from the research community. Please contact us to learn more about our submission process and quality standards.",
  },
  {
    q: "How should I cite AI SHARE in my research?",
    a: "Please use the following citation: AI SHARE Database, Online Policy & AI Lab (OPAL), Purdue University, [Year]. Available at: https://aishare.org",
  },
  {
    q: "Can I export the data?",
    a: "",
    linkResources: true,
  },
];

function FaqAccordion() {
  /** -1 = all panels closed; click a row to expand (chevron down → answer drops down). */
  const [openIndex, setOpenIndex] = useState(-1);

  const toggle = useCallback((i: number) => {
    setOpenIndex((prev) => (prev === i ? -1 : i));
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {FAQ_ITEMS.map((item, i) => {
        const open = openIndex === i;
        const buttonId = `faq-button-${i}`;
        const panelId = `faq-panel-${i}`;
        return (
          <div
            key={item.q}
            className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-sm"
          >
            <button
              id={buttonId}
              type="button"
              onClick={() => toggle(i)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-[#fafafa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4f46e5]"
              aria-expanded={open}
              aria-controls={panelId}
            >
              <span className="font-semibold text-[#111827]">{item.q}</span>
              <span
                className={`shrink-0 text-[#4b5563] transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                aria-hidden="true"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>
            {open ? (
              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className="border-t border-[#f3f4f6] px-5 pb-5 pt-3"
              >
                <p className="text-sm leading-relaxed text-[#4b5563]">
                  {item.linkResources ? (
                    <>
                      Yes! Filtered questions can be downloaded as CSV or JSON from the Database page. Visit our{" "}
                      <Link href="/resources?tab=export" className="font-medium text-[#4338ca] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]">
                        Resources page
                      </Link>{" "}
                      for export details.
                    </>
                  ) : (
                    item.a
                  )}
                </p>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export default function AboutPageClient() {
  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="border-b border-[#e5e7eb] bg-gradient-to-b from-[#eef2ff] to-white px-4 py-14 sm:py-20">
        <div className="mx-auto max-w-4xl text-center">
          <h1 className="text-3xl font-bold tracking-tight text-[#1f2937] sm:text-4xl">About AI SHARE</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[#4b5563] sm:text-lg">
            AI SHARE is a volunteer-run research project through the Governance and Responsible AI Lab (GRAIL),
            dedicated to advancing AI research through open access to survey data.
          </p>
        </div>
      </section>

      {/* Mission / Vision / Values */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:py-16">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="flex flex-col items-center rounded-2xl border border-[#e5e7eb] bg-white p-8 text-center shadow-sm">
            <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#e9e8fd] text-[#3730a3]">
              <TargetIcon className="h-7 w-7" />
            </span>
            <h2 className="mt-5 text-lg font-bold text-[#111827]">Our Mission</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#4b5563]">
              To democratize access to AI survey research and enable evidence-based decision making in AI policy
              and governance.
            </p>
          </div>
          <div className="flex flex-col items-center rounded-2xl border border-[#e5e7eb] bg-white p-8 text-center shadow-sm">
            <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#d1fae5] text-[#047857]">
              <PeopleIcon className="h-7 w-7" />
            </span>
            <h2 className="mt-5 text-lg font-bold text-[#111827]">Our Vision</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#4b5563]">
              A world where AI research is collaborative, transparent, and accessible to all stakeholders shaping
              the future of AI.
            </p>
          </div>
          <div className="flex flex-col items-center rounded-2xl border border-[#e5e7eb] bg-white p-8 text-center shadow-sm">
            <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#fef3c7] text-[#b45309]">
              <RibbonIcon className="h-7 w-7" />
            </span>
            <h2 className="mt-5 text-lg font-bold text-[#111827]">Our Values</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#4b5563]">
              Open science, academic rigor, inclusivity, and commitment to advancing responsible AI development.
            </p>
          </div>
        </div>
      </section>

      {/* What We Do */}
      <section className="border-t border-[#e5e7eb] bg-[#f9fafb] px-4 py-14 sm:py-16">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-2xl font-bold text-[#111827] sm:text-3xl">What We Do</h2>
          <div className="mt-10 space-y-5">
            {[
              {
                title: "Curate Survey Data",
                body: "We systematically collect, verify, and organize survey questions from academic research, policy reports, and industry studies related to AI safety, ethics, and governance.",
              },
              {
                title: "Enable Research Discovery",
                body: "Our advanced search and filtering tools help researchers quickly find relevant questions, identify research gaps, and discover trends across different studies and populations.",
              },
              {
                title: "Foster Collaboration",
                body: "We bridge communities by making it easy to compare how different groups approach similar research questions, promoting cross-pollination of ideas and methodologies.",
              },
              {
                title: "Support Open Science",
                body: "All our data is freely available with proper attribution. We provide APIs, export tools, and documentation to support reproducible research and transparent science.",
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm sm:p-8"
              >
                <h3 className="text-lg font-bold text-[#111827]">{card.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#4b5563]">{card.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Our Team */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:py-16">
        <h2 className="text-center text-2xl font-bold text-[#111827] sm:text-3xl">Our Team</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-[#4b5563]">
          AI SHARE is maintained by a dedicated team of researchers, students, and volunteers
        </p>
        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          {[
            { n: "12+", title: "Research Team", sub: "Core Contributors" },
            { n: "8+", title: "Student Researchers", sub: "Data Collection & Analysis" },
            { n: "5+", title: "Advisory Board", sub: "Strategic Guidance" },
          ].map((s) => (
            <div
              key={s.title}
              className="rounded-2xl border border-[#c7d2fe] bg-[#e9e8fd]/60 px-6 py-8 text-center"
            >
              <p className="text-3xl font-bold text-[#4338ca] sm:text-4xl">{s.n}</p>
              <p className="mt-2 font-semibold text-[#111827]">{s.title}</p>
              <p className="mt-1 text-sm text-[#4b5563]">{s.sub}</p>
            </div>
          ))}
        </div>
        <p className="mt-10 text-center text-sm text-[#4b5563]">
          Interested in joining our team or contributing to the project?
        </p>
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={scrollToContact}
            className="inline-flex items-center gap-2 rounded-xl bg-[#4f46e5] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#4338ca] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
          >
            <MailIcon className="h-5 w-5" />
            Get in Touch
          </button>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq-section" className="scroll-mt-24 border-t border-[#e5e7eb] bg-white px-4 py-14 sm:py-16">
        <div className="mx-auto mb-10 flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e9e8fd] text-[#3730a3]">
            <QuestionCircleIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-2xl font-bold text-[#111827] sm:text-3xl">Frequently Asked Questions</h2>
          <p className="mt-2 text-[#6b7280]">Find answers to common questions about AI SHARE</p>
        </div>
        <FaqAccordion />
      </section>

      {/* Get in Touch */}
      <section
        id={CONTACT_SECTION_ID}
        className="scroll-mt-24 border-t border-[#e5e7eb] bg-[#f9fafb] px-4 py-14 sm:py-20"
      >
        <div className="mx-auto max-w-3xl text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#e5e7eb] bg-white text-[#5e5ce6] shadow-sm">
            <MessageIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-5 text-2xl font-bold text-[#111827] sm:text-3xl">Get in Touch</h2>
          <p className="mx-auto mt-3 max-w-lg text-[#4b5563]">
            Have questions, suggestions, or want to contribute? We&apos;d love to hear from you.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 text-left shadow-sm">
              <h3 className="font-semibold text-[#111827]">General Inquiries</h3>
              <a href="mailto:contact@aishare.org" className="mt-2 inline-block text-sm font-medium text-[#5e5ce6] hover:underline">
                contact@aishare.org
              </a>
            </div>
            <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 text-left shadow-sm">
              <h3 className="font-semibold text-[#111827]">Research Collaborations</h3>
              <a href="mailto:research@aishare.org" className="mt-2 inline-block text-sm font-medium text-[#5e5ce6] hover:underline">
                research@aishare.org
              </a>
            </div>
          </div>
          <a
            href="mailto:contact@aishare.org?subject=AI%20SHARE%20inquiry"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#5e5ce6] px-8 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#4f4dd4]"
          >
            <MailIcon className="h-5 w-5" />
            Send Us a Message
          </a>
        </div>
      </section>
    </div>
  );
}
