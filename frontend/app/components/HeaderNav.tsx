"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ACTIVE_CLASS =
  "rounded-full bg-[#5e5ce6] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#4f4dd4]";
const INACTIVE_CLASS =
  "rounded-full px-4 py-2 text-sm font-medium text-[#4b5563] transition-colors hover:bg-[#f3f4f6] dark:text-[#94a3b8] dark:hover:bg-[#1e293b]";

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
    </nav>
  );
}
