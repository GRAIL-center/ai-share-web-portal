"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function LoginForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const from = searchParams.get("from") || "/";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
      setError("Invalid password");
      return;
    }
    router.push(from);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-sm space-y-4 rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold text-stone-800">Portal access</h1>
      <p className="text-sm text-stone-500">Enter the portal password to continue.</p>
      <form onSubmit={handleSubmit} className="space-y-3">
        <label htmlFor="portal-password" className="sr-only">
          Portal password
        </label>
        <input
          id="portal-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="w-full rounded border border-[#6b7280] px-3 py-2 text-[#1f2937] placeholder:text-[#4b5563] focus:border-[#4f46e5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
          autoFocus
        />
        {error && <p role="alert" className="text-sm text-[#b91c1c]">{error}</p>}
        <button
          type="submit"
          className="w-full rounded bg-stone-800 py-2 font-medium text-white hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
        >
          Continue
        </button>
      </form>
    </div>
  );
}
