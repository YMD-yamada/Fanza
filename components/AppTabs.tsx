"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "さがす", icon: "🔍", match: (p: string) => p === "/" || p.startsWith("/items") },
  { href: "/calendar", label: "新作", icon: "📅", match: (p: string) => p.startsWith("/calendar") },
  { href: "/actresses", label: "女優", icon: "👤", match: (p: string) => p.startsWith("/actresses") },
  { href: "/doujin", label: "同人・ボイス", icon: "🎧", match: (p: string) => p.startsWith("/doujin") },
  { href: "/sale", label: "10円ベル", icon: "🔔", match: (p: string) => p.startsWith("/sale") },
  { href: "/shirouto", label: "出演者チェッカー", icon: "🔎", match: (p: string) => p.startsWith("/shirouto") },
];

/** 画面上部の切り替えタブ。今いる場所が一目で分かるように色を変える。 */
export function AppTabs() {
  const pathname = usePathname() ?? "/";
  return (
    <nav aria-label="アプリの切り替え" className="border-b border-neutral-800/80 bg-neutral-950/90">
      <div className="mx-auto flex w-full max-w-5xl gap-1 overflow-x-auto px-2 py-1.5 [scrollbar-width:none]">
        {TABS.map((tab) => {
          const active = tab.match(pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                active ? "bg-pink-600 text-white" : "text-neutral-300 hover:bg-neutral-800"
              }`}
            >
              <span aria-hidden>{tab.icon}</span>
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
