"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { TermFavoriteButton } from "@/components/TermFavoriteButton";
import { itemDetailPath } from "@/lib/item-link";
import { useRemembered, useSeen } from "@/lib/personal";
import type { NormalizedItem } from "@/lib/types";
import { useFavoriteTerms } from "@/lib/useStorage";

type Item = NormalizedItem & { matchedBy?: string };

function todayJst(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
}

function dayLabel(date: string, today: string): string {
  if (date === today) return "今日";
  const d = new Date(`${date}T00:00:00+09:00`);
  const t = new Date(`${today}T00:00:00+09:00`);
  const diff = Math.round((d.getTime() - t.getTime()) / 86400_000);
  if (diff === 1) return "明日";
  if (diff === -1) return "昨日";
  const w = "日月火水木金土"[d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()}（${w}）`;
}

/** スマホのカレンダーに入れるための .ics を作る */
function icsHref(item: Item): string {
  const date = (item.releaseDate ?? "").slice(0, 10).replace(/-/g, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//yorunavi//calendar//JA",
    "BEGIN:VEVENT",
    `UID:${item.source}-${item.id}@yorunavi`,
    `DTSTART;VALUE=DATE:${date}`,
    `SUMMARY:発売 ${item.title.replace(/[,;\n]/g, " ").slice(0, 60)}`,
    `URL:${item.affiliateUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join("\r\n"))}`;
}

export function CalendarView() {
  const { people, keywords } = useFavoriteTerms();
  const [filter, setFilter] = useRemembered<string>("calendar_filter", "all");
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState(false);
  const { isNew, remember, ready } = useSeen("calendar");

  const names = useMemo(
    () => [...people, ...keywords].map((t) => t.name).slice(0, 12),
    [people, keywords],
  );
  const namesKey = names.join("|");

  useEffect(() => {
    let cancelled = false;
    setTimeout(() => {
      setItems(null);
      setError(false);
    }, 0);
    fetch(`/api/calendar?names=${encodeURIComponent(namesKey)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { items: Item[] }) => {
        if (!cancelled) setItems(data.items);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [namesKey]);

  // 見終わったら「見た」ことにする（次に開いたとき増えた分だけ NEW になる）
  useEffect(() => {
    if (!items || !ready) return;
    const timer = setTimeout(() => remember(items.map((i) => i.id)), 1500);
    return () => clearTimeout(timer);
  }, [items, ready, remember]);

  const today = todayJst();
  const visible = (items ?? []).filter((i) => filter === "all" || i.matchedBy === filter);
  const upcoming = visible
    .filter((i) => (i.releaseDate ?? "").slice(0, 10) > today)
    .sort((a, b) => (a.releaseDate ?? "").localeCompare(b.releaseDate ?? ""));
  const recent = visible
    .filter((i) => (i.releaseDate ?? "").slice(0, 10) <= today)
    .sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""));

  const personal = names.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-bold">📅 新作カレンダー</h1>
        <p className="text-sm text-neutral-400">
          {personal ? "★を付けた人・キーワードの新作です" : "★を付けると、その人の新作だけがここに並びます"}
        </p>
      </header>

      {personal && (
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {["all", ...names].map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setFilter(name)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs ${
                filter === name ? "bg-pink-600 text-white" : "bg-neutral-800 text-neutral-300"
              }`}
            >
              {name === "all" ? "ぜんぶ" : name}
            </button>
          ))}
        </div>
      )}

      {error && <p className="text-sm text-amber-300">うまく読み込めませんでした。少し待ってから開き直してください。</p>}
      {!items && !error && <p className="text-sm text-neutral-500">読み込み中…</p>}

      {items && (
        <>
          <Section title="これから発売" items={upcoming} today={today} isNew={isNew} showIcs />
          <Section title={personal ? "最近発売（30日）" : ""} items={recent} today={today} isNew={isNew} />
          {visible.length === 0 && (
            <p className="rounded-xl border border-neutral-800 bg-neutral-900 p-4 text-sm text-neutral-300">
              まだ新作はありません。{" "}
              <Link href="/actresses" className="text-sky-400 underline">
                女優をさがして★を付ける
              </Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Section({
  title,
  items,
  today,
  isNew,
  showIcs = false,
}: {
  title: string;
  items: Item[];
  today: string;
  isNew: (id: string) => boolean;
  showIcs?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      {title && <h2 className="text-sm font-semibold text-neutral-300">{title}</h2>}
      <ol className="flex flex-col gap-2">
        {items.map((item, index) => {
          const day = (item.releaseDate ?? "").slice(0, 10);
          const showDay = index === 0 || day !== (items[index - 1].releaseDate ?? "").slice(0, 10);
          return (
            <li key={`${item.source}:${item.id}`} className="flex flex-col gap-1">
              {showDay && (
                <p className={`pt-2 text-xs font-bold ${day === today ? "text-pink-400" : "text-neutral-400"}`}>
                  {day ? dayLabel(day, today) : "発売日未定"}
                </p>
              )}
              <div className="flex gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-2">
                <Link href={itemDetailPath(item.id, "video", item.source)} className="relative h-24 w-[68px] shrink-0 overflow-hidden rounded-md bg-neutral-800">
                  {item.packageImageUrl && (
                    <Image src={item.packageImageUrl} alt={item.title} fill sizes="68px" className="object-cover" />
                  )}
                  {isNew(item.id) && (
                    <span className="absolute left-0 top-0 rounded-br-md bg-pink-600 px-1 text-[10px] font-bold text-white">NEW</span>
                  )}
                </Link>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Link href={itemDetailPath(item.id, "video", item.source)} className="line-clamp-2 text-sm leading-snug text-neutral-100">
                    {item.title}
                  </Link>
                  <div className="flex flex-wrap items-center gap-1">
                    {item.actressNames.slice(0, 3).map((name) => (
                      <span key={name} className="inline-flex items-center gap-1 text-xs text-neutral-400">
                        <Link href={`/actresses/${encodeURIComponent(name)}`} className="hover:text-pink-300">
                          {name}
                        </Link>
                        <TermFavoriteButton kind="person" name={name} />
                      </span>
                    ))}
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <a
                      href={item.affiliateUrl}
                      target="_blank"
                      rel="sponsored noopener noreferrer"
                      className="rounded-md bg-pink-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      広告 · {item.sourceLabel}で見る
                    </a>
                    {showIcs && day && (
                      <a
                        href={icsHref(item)}
                        download={`release-${item.id}.ics`}
                        className="rounded-md border border-neutral-700 px-2.5 py-1 text-xs text-neutral-300"
                      >
                        📅 予定に入れる
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
