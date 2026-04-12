import { redirect } from "next/navigation";

export default function SearchPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      for (const item of v) q.append(k, item);
    } else {
      q.set(k, v);
    }
  }
  const qs = q.toString();
  redirect(qs ? `/database?${qs}` : "/database");
}
