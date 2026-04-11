import { Suspense } from "react";
import DatabaseErrorBoundary from "./DatabaseErrorBoundary";
import DatabaseExplorer from "./DatabaseExplorer";
import LoadingSpinner from "../components/LoadingSpinner";

export default function DatabasePage() {
  return (
    <DatabaseErrorBoundary>
      <Suspense
        fallback={
          <div className="mx-auto flex max-w-5xl justify-center px-4 py-16">
            <LoadingSpinner />
          </div>
        }
      >
        <DatabaseExplorer />
      </Suspense>
    </DatabaseErrorBoundary>
  );
}
