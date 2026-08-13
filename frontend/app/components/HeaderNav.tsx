"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

const ACTIVE_CLASS =
  "rounded-full bg-[#5e5ce6] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#4f4dd4]";
const INACTIVE_CLASS =
  "rounded-full px-4 py-2 text-sm font-medium text-[#4b5563] transition-colors hover:bg-[#f3f4f6]";
const SUPABASE_CONFIGURED =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function AuthControl() {
  const [user, setUser] = useState<User | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!SUPABASE_CONFIGURED) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => subscription.unsubscribe();
  }, []);

  if (!user) {
    return (
      <Link href="/account/login?mode=signup" className={ACTIVE_CLASS}>
        Sign up
      </Link>
    );
  }

  const label = (user.user_metadata?.full_name as string | undefined) || user.email || "Account";

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setMenuOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-[#4b5563] transition-colors hover:bg-[#f3f4f6]"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e0e7ff] text-xs font-semibold text-[#4f46e5]">
          {label.slice(0, 1).toUpperCase()}
        </span>
        <span className="max-w-[10rem] truncate">{label}</span>
      </button>
      {menuOpen && (
        <div className="absolute right-0 mt-2 w-40 rounded-xl border border-[#e5e7eb] bg-white py-1 shadow-md">
          <button
            type="button"
            onClick={handleSignOut}
            className="block w-full px-4 py-2 text-left text-sm text-[#374151] hover:bg-[#f9fafb]"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function HeaderNav() {
  const pathname = usePathname();

  const isHome = pathname === "/";
  const isDatabase = pathname === "/database";
  const isResources = pathname === "/resources";
  const isAbout = pathname === "/about";

  return (
    <nav className="flex items-center gap-1">
      <Link href="/" className={isHome ? ACTIVE_CLASS : INACTIVE_CLASS}>
        Home
      </Link>
      <Link
        href="/database"
        className={isDatabase ? ACTIVE_CLASS : INACTIVE_CLASS}
      >
        Database
      </Link>
      <Link href="/resources" className={isResources ? ACTIVE_CLASS : INACTIVE_CLASS}>
        Resources
      </Link>
      <Link href="/about" className={isAbout ? ACTIVE_CLASS : INACTIVE_CLASS}>
        About
      </Link>
      <AuthControl />
    </nav>
  );
}
