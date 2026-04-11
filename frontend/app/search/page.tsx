import { Suspense } from "react";
import SearchPageClient from "./SearchPageClient";

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 text-center text-[#6b7280]">
          Loading search…
        </div>
      }
    >
      <SearchPageClient />
    </Suspense>
  );
}
