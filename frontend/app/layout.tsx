import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import HeaderNav from "./components/HeaderNav";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "AI SHARE — Discover AI Survey Research",
  description: "A curated collection of survey questions related to AI safety, ethics, and governance. Search through 1000+ questions from 200+ studies.",
};

function HeaderSearchIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
    </svg>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-50 border-b border-[#e5e7eb] bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 transition-transform duration-200 hover:opacity-90"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#5e5ce6] text-sm font-semibold text-white shadow-sm">
              AI
            </span>
            <span className="text-xl font-semibold text-[#1f2937]">AI SHARE</span>
          </Link>
          <form action="/database" method="get" className="hidden sm:block">
            <label className="sr-only" htmlFor="header-search">
              Search
            </label>
            <div className="relative">
              <HeaderSearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
              <input
                id="header-search"
                name="q"
                type="search"
                placeholder="Search..."
                className="w-52 rounded-full border border-[#e5e7eb] bg-[#f3f4f6] py-2 pl-9 pr-4 text-sm text-[#1f2937] placeholder:text-[#6b7280] focus:border-[#5e5ce6] focus:outline-none focus:ring-2 focus:ring-[#5e5ce6]/20"
              />
            </div>
          </form>
        </div>
        <HeaderNav />
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="border-t border-[#e5e7eb] bg-white">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-8 sm:grid-cols-3">
          <div>
            <h3 className="font-semibold text-[#1f2937]">AI SHARE</h3>
            <p className="mt-2 text-sm text-[#4b5563]">
              Advancing AI research through open access to survey data. A project by GRAIL.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#1f2937]">Navigate</h3>
            <ul className="mt-2 space-y-1 text-sm text-[#4b5563]">
              <li><Link href="/" className="hover:text-[#5e5ce6]">Home</Link></li>
              <li><Link href="/database" className="hover:text-[#5e5ce6]">Database</Link></li>
              <li><Link href="/resources" className="hover:text-[#5e5ce6]">Resources</Link></li>
              <li><Link href="/about" className="hover:text-[#5e5ce6]">About</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-[#1f2937]">Support</h3>
            <ul className="mt-2 space-y-1 text-sm text-[#4b5563]">
              <li><Link href="/about#faq-section" className="hover:text-[#5e5ce6]">FAQ</Link></li>
              <li><Link href="/about#contact-section" className="hover:text-[#5e5ce6]">Contact</Link></li>
              <li><Link href="/resources?tab=export" className="hover:text-[#5e5ce6]">Data Export</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-[#e5e7eb] pt-8 text-sm text-[#6b7280]">
          <p>
            Portal code and original documentation are licensed under the{" "}
            <a
              href="https://github.com/GRAIL-center/ai-share-web-portal/blob/main/LICENSE"
              className="underline decoration-[#9ca3af] underline-offset-2 hover:text-[#374151]"
            >
              Apache License 2.0
            </a>
            ; indexed survey content, source files, and third-party materials retain their own terms.{" "}
            <a
              href="https://github.com/GRAIL-center/ai-share-web-portal"
              className="underline decoration-[#9ca3af] underline-offset-2 hover:text-[#374151]"
            >
              View repository
            </a>
            .
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <span>© 2026 AI SHARE.</span>
            <div className="flex gap-4">
              <Link href="/privacy" className="hover:text-[#374151]">Privacy</Link>
              <Link href="/terms" className="hover:text-[#374151]">Terms</Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-white text-slate-900 antialiased">
        <Header />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
