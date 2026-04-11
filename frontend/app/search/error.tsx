"use client";

import Link from "next/link";

export default function SearchError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-12">
      <h1 className="text-xl font-semibold text-[#111827]">Something went wrong</h1>
      <p className="text-sm text-[#6b7280]">
        {error.message || "Search could not load. Try again or go back home."}
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-lg bg-[#5e5ce6] px-4 py-2 text-sm font-medium text-white hover:bg-[#4f4dd4]"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-lg border border-[#e5e7eb] px-4 py-2 text-sm font-medium text-[#374151] hover:bg-[#f9fafb]"
        >
          Home
        </Link>
      </div>
    </div>
  );
}
