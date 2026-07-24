"use client";

import { useEffect } from "react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <h1 className="text-xl font-semibold text-[#111827] dark:text-[#f8fafc]">Something went wrong</h1>
      <p className="mt-3 text-sm text-[#6b7280] dark:text-[#94a3b8]">
        The page hit an unexpected error. You can try again or return home.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-full bg-[#5e5ce6] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#4f4dd4]"
        >
          Try again
        </button>
        <a
          href="/"
          className="rounded-full border border-[#e5e7eb] px-5 py-2.5 text-sm font-medium text-[#374151] hover:bg-[#f9fafb] dark:border-[#334155] dark:text-[#cbd5e1] dark:hover:bg-[#1e293b]"
        >
          Home
        </a>
      </div>
    </div>
  );
}
