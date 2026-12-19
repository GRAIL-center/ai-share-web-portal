"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup";

const SUPABASE_CONFIGURED =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const NOT_CONFIGURED_MESSAGE =
  "Sign-in isn't set up yet on this deployment. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to enable it.";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
      <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
      <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
      <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
    </svg>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>(searchParams.get("mode") === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    SUPABASE_CONFIGURED ? null : NOT_CONFIGURED_MESSAGE
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const router = useRouter();
  const next = searchParams.get("next") || "/";

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!SUPABASE_CONFIGURED) {
      setError(NOT_CONFIGURED_MESSAGE);
      return;
    }
    setError(null);
    setNotice(null);
    setLoading(true);
    const supabase = createClient();
    try {
      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        router.push(next);
        router.refresh();
      } else {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        setNotice("Check your email to confirm your account before signing in.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    if (!SUPABASE_CONFIGURED) {
      setError(NOT_CONFIGURED_MESSAGE);
      return;
    }
    setError(null);
    setGoogleLoading(true);
    const supabase = createClient();
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (oauthError) {
      setError(oauthError.message);
      setGoogleLoading(false);
    }
    // On success the browser is redirected to Google, so no further state change here.
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#5e5ce6] text-sm font-semibold text-white shadow-sm">
            AI
          </span>
          <h1 className="mt-4 text-2xl font-bold text-[#1f2937]">
            {mode === "signin" ? "Welcome back" : "Create an account"}
          </h1>
          <p className="mt-1 text-sm text-[#6b7280]">
            {mode === "signin" ? "Sign in to your AI SHARE account" : "Sign up to get started with AI SHARE"}
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={googleLoading}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-[#6b7280] bg-white py-2.5 text-sm font-medium text-[#374151] transition hover:bg-[#f9fafb] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
        >
          <GoogleIcon />
          {googleLoading ? "Redirecting…" : "Continue with Google"}
        </button>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#d1d5db]" />
          <span className="text-xs font-medium uppercase tracking-wide text-[#4b5563]">or</span>
          <div className="h-px flex-1 bg-[#d1d5db]" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-3">
          <label className="block text-sm font-medium text-[#374151]">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm text-[#111827] focus:border-[#5e5ce6] focus:outline-none focus:ring-2 focus:ring-[#5e5ce6]/20"
            />
          </label>
          <label className="block text-sm font-medium text-[#374151]">
            Password
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm text-[#111827] focus:border-[#5e5ce6] focus:outline-none focus:ring-2 focus:ring-[#5e5ce6]/20"
            />
          </label>

          {error && <p role="alert" className="text-sm text-[#b91c1c]">{error}</p>}
          {notice && <p role="status" aria-live="polite" className="text-sm text-[#047857]">{notice}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#4f46e5] py-2.5 text-sm font-medium text-white transition hover:bg-[#4338ca] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] focus-visible:ring-offset-2"
          >
            {loading ? "Please wait…" : mode === "signin" ? "Sign in" : "Sign up"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#4b5563]">
          {mode === "signin" ? "Don't have an account?" : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError(null);
              setNotice(null);
            }}
            className="font-medium text-[#4338ca] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]"
          >
            {mode === "signin" ? "Sign up" : "Sign in"}
          </button>
        </p>
      </div>

      <p className="mt-4 text-center text-xs text-[#4b5563]">
        <Link href="/" className="hover:text-[#1f2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5]">
          ← Back to AI SHARE
        </Link>
      </p>
    </div>
  );
}
