"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { TermFavoriteButton } from "@/components/TermFavoriteButton";
import type { DoujinFormat } from "@/lib/dmm-genre";
import { itemDetailPath } from "@/lib/item-link";
import { useRemembered, useSeen } from "@/lib/personal";
import type { NormalizedItem } from "@/lib/types";
import { useFavoriteTerms } from "@/lib/useStorage";

const SORTS = [
  ["人気", "rank"],
  ["新着", "date"],
  ["評価", "review"],
  ["安い順", "price"],
] as const;

type Prefs = { format: string; sort: string; word: string };

export function DoujinBrowser({ formats }: { formats: DoujinFormat[] }) {
  const [prefs, setPrefs, ready] = useRemembered<Prefs>("doujin_prefs", { format: "all", sort: "rank", word: "" });
  const [items, setItems] = useState<NormalizedItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState("");
  const { keywords } = useFavoriteTerms();
  const { isNew, remember } = useSeen(`doujin_${prefs.format}_${prefs.sort}`);

  const load = useCallback(
    async (p: Prefs, pageNo: number) => {
      setLoading(true);
      setError(false);
      const format = formats.find((f) => f.key === p.format);
      const words = [format?.keyword, p.word].filter(Boolean).join(" ");
      const params = new URLSearchParams({ cat: "doujin", source: "fanza", sort: p.sort, page: String(pageNo) });
      if (words) params.set("q", words);
      if (format?.genreId) {
        params.set("article", "genre");
        params.set("article_id", format.genreId);
      }
      try {
        const res = await fetch(`/api/search?${params.toString()}`);
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { items: NormalizedItem[]; hasNext: boolean };
        setItems((prev) => (pageNo === 1 ? data.items : [...prev, ...data.items]));
        setHasNext(data.hasNext);
        setPage(pageNo);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [formats],
  );

  useEffect(() => {
    if (!ready) return;
    setTimeout(() => {
      setDraft(prefs.word);
      void load(prefs, 1);
    }, 0);
  }, [prefs, ready, load]);

  useEffect(() => {
    if (items.length === 0) return;
    const t = setTimeout(() => remember(items.map((i) => i.id)), 1500);
    return () => clearTimeout(t);
  }, [items, remember]);

  const set = (patch: Partial<Prefs>) => setPrefs({ ...prefs, ...patch });

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-bold">🎧 同人・ボイス</h1>
      </header>

      <div className="grid grid-cols-5 gap-1.5">
        {[{ key: "all", label: "すべて" }, ...formats].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => set({ format: f.key })}
            aria-pressed={prefs.format === f.key}
            className={`rounded-xl px-1 py-2.5 text-xs font-semibold transition-colors ${
              prefs.format === f.key ? "bg-pink-600 text-white" : "bg-neutral-800 text-neutral-300"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {SORTS.map(([label, v]) => (
          <button
            key={v}
            type="button"
            onClick={() => set({ sort: v })}
            className={`rounded-full px-3 py-1.5 text-xs ${prefs.sort === v ? "bg-neutral-100 text-neutral-900" : "bg-neutral-800 text-neutral-300"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          set({ word: draft.trim() });
        }}
        className="flex gap-2"
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="作品名・サークル・好きなジャンル"
          enterKeyHint="search"
          className="min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm outline-none focus:border-pink-500"
        />
        {prefs.word && <TermFavoriteButton kind="keyword" name={prefs.word} size="sm" />}
        <button type="submit" className="rounded-lg bg-pink-600 px-4 text-sm font-semibold text-white">
          探す
        </button>
      </form>

      {(keywords.length > 0 || prefs.word) && (
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {prefs.word && (
            <button type="button" onClick={() => set({ word: "" })} className="shrink-0 rounded-full bg-neutral-700 px-3 py-1.5 text-xs text-white">
              「{prefs.word}」を外す ×
            </button>
          )}
          {keywords
            .filter((k) => k.name !== prefs.word)
            .map((k) => (
              <button key={k.name} type="button" onClick={() => set({ word: k.name })} className="shrink-0 rounded-full bg-neutral-800 px-3 py-1.5 text-xs text-neutral-300">
                ★ {k.name}
              </button>
            ))}
        </div>
      )}

      {error && <p className="text-sm text-amber-300">うまく読み込めませんでした。少し待ってからもう一度どうぞ。</p>}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900">
            <Link href={itemDetailPath(item.id, "doujin", item.source)} className="relative aspect-[4/3] bg-neutral-800">
              {item.packageImageUrl && <Image src={item.packageImageUrl} alt={item.title} fill sizes="(max-width: 640px) 50vw, 240px" className="object-cover" />}
              {isNew(item.id) && <span className="absolute left-1 top-1 rounded bg-pink-600 px-1 text-[10px] font-bold text-white">NEW</span>}
            </Link>
            <div className="flex flex-1 flex-col gap-1 p-2">
              <Link href={itemDetailPath(item.id, "doujin", item.source)} className="line-clamp-2 text-xs leading-snug text-neutral-100">
                {item.title}
              </Link>
              <p className="text-[11px] text-neutral-500">
                {[item.makerNames?.[0], item.listPrice, item.reviewAverage ? `★${item.reviewAverage.toFixed(1)}` : null].filter(Boolean).join(" · ")}
              </p>
              <a href={item.affiliateUrl} target="_blank" rel="sponsored noopener noreferrer" className="mt-auto text-[11px] text-pink-400">
                広告 · FANZAで見る
              </a>
            </div>
          </li>
        ))}
      </ul>

      {!loading && !error && items.length === 0 && ready && (
        <p className="text-sm text-neutral-400">見つかりませんでした。形式を「すべて」にするか、言葉を短くしてみてください。</p>
      )}
      {loading && <p className="text-sm text-neutral-500">読み込み中…</p>}
      {hasNext && !loading && (
        <button type="button" onClick={() => void load(prefs, page + 1)} className="rounded-lg border border-neutral-700 py-2 text-sm text-neutral-200">
          もっと見る
        </button>
      )}
    </div>
  );
}
