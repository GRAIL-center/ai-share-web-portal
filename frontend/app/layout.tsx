import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import HeaderNav from "./components/HeaderNav";
import ThemeProvider from "./components/ThemeProvider";
import ThemeToggle from "./components/ThemeToggle";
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
    <header className="sticky top-0 z-50 border-b border-[#e5e7eb] bg-white dark:border-[#334155] dark:bg-[#0f172a]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 transition-transform duration-200 hover:opacity-90"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#5e5ce6] text-sm font-semibold text-white shadow-sm">
              AI
            </span>
            <span className="text-xl font-semibold text-[#1f2937] dark:text-[#f8fafc]">AI SHARE</span>
          </Link>
          <form action="/database" method="get" className="hidden sm:block">
            <label className="sr-only" htmlFor="header-search">
              Search
            </label>
            <div className="relative">
              <HeaderSearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280] dark:text-[#94a3b8]" />
              <input
                id="header-search"
                name="q"
                type="search"
                placeholder="Search..."
                className="w-52 rounded-full border border-[#e5e7eb] bg-[#f3f4f6] py-2 pl-9 pr-4 text-sm text-[#1f2937] placeholder:text-[#6b7280] focus:border-[#5e5ce6] focus:outline-none focus:ring-2 focus:ring-[#5e5ce6]/20 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f1f5f9] dark:placeholder:text-[#64748b]"
              />
            </div>
          </form>
        </div>
        <div className="flex items-center gap-1">
          <HeaderNav />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="border-t border-[#e5e7eb] bg-white dark:border-[#334155] dark:bg-[#0f172a]">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-8 sm:grid-cols-3">
          <div>
            <h3 className="font-semibold text-[#1f2937] dark:text-[#f8fafc]">AI SHARE</h3>
            <p className="mt-2 text-sm text-[#4b5563] dark:text-[#94a3b8]">
              Advancing AI research through open access to survey data. A project by GRAIL.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#1f2937] dark:text-[#f8fafc]">Navigate</h3>
            <ul className="mt-2 space-y-1 text-sm text-[#4b5563] dark:text-[#94a3b8]">
              <li><Link href="/" className="hover:text-[#5e5ce6]">Home</Link></li>
              <li><Link href="/database" className="hover:text-[#5e5ce6]">Database</Link></li>
              <li><Link href="/resources" className="hover:text-[#5e5ce6]">Resources</Link></li>
              <li><Link href="/about" className="hover:text-[#5e5ce6]">About</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-[#1f2937] dark:text-[#f8fafc]">Support</h3>
            <ul className="mt-2 space-y-1 text-sm text-[#4b5563] dark:text-[#94a3b8]">
              <li><Link href="/about#faq-section" className="hover:text-[#5e5ce6]">FAQ</Link></li>
              <li><Link href="/about#contact-section" className="hover:text-[#5e5ce6]">Contact</Link></li>
              <li><Link href="/resources?tab=api" className="hover:text-[#5e5ce6]">API Docs</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#e5e7eb] pt-8 text-sm text-[#6b7280] dark:border-[#334155] dark:text-[#94a3b8]">
          <span>© 2026 AI SHARE. All rights reserved.</span>
          <div className="flex gap-4">
            <Link href="/privacy" className="hover:text-[#374151] dark:hover:text-[#f1f5f9]">Privacy</Link>
            <Link href="/terms" className="hover:text-[#374151] dark:hover:text-[#f1f5f9]">Terms</Link>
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
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-[var(--background)] text-[var(--foreground)] antialiased">
        <ThemeProvider>
          <Header />
          <main>{children}</main>
          <Footer />
        </ThemeProvider>
      </body>
    </html>
  );
}
