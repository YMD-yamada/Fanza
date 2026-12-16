"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { TermFavoriteButton } from "@/components/TermFavoriteButton";
import { useRemembered } from "@/lib/personal";
import { APPEARANCE_KINDS, type AppearanceHit } from "@/lib/wiki-appearances";

/** 番組名・映画名から、出演したAV女優を探す */
export function AppearanceSearch({ initialQuery = "" }: { initialQuery?: string }) {
  const [recent, setRecent] = useRemembered<string[]>("tv_recent", []);
  const [kind, setKind] = useRemembered<string>("tv_kind", "all");
  const [query, setQuery] = useState(initialQuery);
  const [draft, setDraft] = useState(initialQuery);
  const [hits, setHits] = useState<AppearanceHit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const run = useCallback(async (q: string, k: string) => {
    if (!q && k === "all") {
      setHits(null);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(`/api/appearances?q=${encodeURIComponent(q)}&kind=${encodeURIComponent(k)}`);
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { hits: AppearanceHit[] };
      setHits(data.hits);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setTimeout(() => void run(query, kind), 0);
  }, [query, kind, run]);

  const submit = (q: string) => {
    const t = q.trim();
    setDraft(t);
    setQuery(t);
    if (t) setRecent([t, ...recent.filter((r) => r !== t)].slice(0, 8));
  };

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(draft);
        }}
        className="flex gap-2"
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="番組名・映画名（例：ゴッドタン）"
          enterKeyHint="search"
          className="min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm outline-none focus:border-pink-500"
        />
        <button type="submit" className="rounded-lg bg-pink-600 px-4 text-sm font-semibold text-white">
          探す
        </button>
      </form>

      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
        {APPEARANCE_KINDS.map((k) => (
          <button
            key={k.key}
            type="button"
            onClick={() => setKind(k.key)}
            aria-pressed={kind === k.key}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs ${kind === k.key ? "bg-pink-600 text-white" : "bg-neutral-800 text-neutral-300"}`}
          >
            {k.label}
          </button>
        ))}
      </div>

      {recent.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {recent.map((r) => (
            <button key={r} type="button" onClick={() => submit(r)} className="shrink-0 rounded-full border border-neutral-700 px-3 py-1 text-xs text-neutral-400">
              {r}
            </button>
          ))}
        </div>
      )}

      {error && <p className="text-sm text-amber-300">うまく読み込めませんでした。少し待ってからもう一度どうぞ。</p>}
      {loading && <p className="text-sm text-neutral-500">さがしています…</p>}

      {hits && !loading && (
        hits.length === 0 ? (
          <p className="text-sm text-neutral-400">見つかりませんでした。番組名を短くするか、分類を「すべて」にしてみてください。</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {hits.map((h) => (
              <li key={h.pageTitle} className="flex items-start gap-2 rounded-xl border border-neutral-800 bg-neutral-900 p-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/actresses/${encodeURIComponent(h.name)}`} className="text-sm font-semibold text-pink-200 hover:underline">
                    {h.name}
                  </Link>
                  {h.snippet && <p className="mt-0.5 line-clamp-2 text-xs text-neutral-400">…{h.snippet}…</p>}
                </div>
                <TermFavoriteButton kind="person" name={h.name} size="sm" />
              </li>
            ))}
          </ul>
        )
      )}

      <p className="text-[11px] text-neutral-600">出演歴は Wikipedia の公開記事（CC BY-SA）から調べています。</p>
    </div>
  );
}
