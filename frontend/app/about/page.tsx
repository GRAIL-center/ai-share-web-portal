import Link from "next/link";

export const metadata = {
  title: "About — AI SHARE",
  description: "About AI SHARE and GRAIL.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold text-slate-900">About AI SHARE</h1>
      <p className="mt-4 text-slate-600">
        AI SHARE (AI Survey Hub for Attitudes and Research Exchange) is a curated collection of survey questions
        related to AI safety, ethics, and governance. It is developed by the Governance and Responsible AI Lab (GRAIL).
      </p>
      <p className="mt-4 text-slate-600">
        <Link href="/" className="font-medium text-[#2563eb] hover:underline">← Back to Home</Link>
      </p>
    </div>
  );
}
