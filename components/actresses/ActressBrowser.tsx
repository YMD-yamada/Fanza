"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { AppearanceSearch } from "@/components/actresses/AppearanceSearch";
import { TermFavoriteButton } from "@/components/TermFavoriteButton";
import type { Actress } from "@/lib/dmm-actress";
import { useRemembered } from "@/lib/personal";
import { useFavoriteTerms } from "@/lib/useStorage";

type Filters = { q: string; initial: string; height: string; age: string; cup: string; sort: string };
const EMPTY: Filters = { q: "", initial: "", height: "", age: "", cup: "", sort: "-id" };

const ROWS: Record<string, string> = {
  あ: "あいうえお", か: "かきくけこ", さ: "さしすせそ", た: "たちつてと", な: "なにぬねの",
  は: "はひふへほ", ま: "まみむめも", や: "やゆよ", ら: "らりるれろ", わ: "わ",
};
const HEIGHTS = [["〜149", "100-149"], ["150台", "150-159"], ["160台", "160-169"], ["170〜", "170-199"]];
const AGES = [["〜24歳", "18-24"], ["25〜29", "25-29"], ["30〜34", "30-34"], ["35〜39", "35-39"], ["40〜", "40-70"]];
const CUPS = [["A〜B", "A-B"], ["C〜D", "C-D"], ["E〜F", "E-F"], ["G〜H", "G-H"], ["I〜", "I-Z"]];
const SORTS = [["新しい人", "-id"], ["若い順", "-birthday"], ["名前順", "name"], ["背が高い順", "-height"]];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition-colors ${
        active ? "bg-pink-600 text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
      }`}
    >
      {children}
    </button>
  );
}

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-10 shrink-0 text-[11px] text-neutral-500">{label}</span>
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">{children}</div>
    </div>
  );
}

export function ActressBrowser({ initialTv }: { initialTv?: string } = {}) {
  const [mode, setMode] = useRemembered<"profile" | "tv">("actress_mode", "profile");
  const [forceTv, setForceTv] = useState(initialTv !== undefined);
  const activeMode = forceTv ? "tv" : mode;
  const [filters, setFilters, ready] = useRemembered<Filters>("actress_filters", EMPTY);
  const [recent, setRecent] = useRemembered<string[]>("actress_recent", []);
  const [draft, setDraft] = useState("");
  const [row, setRow] = useState<string>("");
  const [list, setList] = useState<Actress[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const { people } = useFavoriteTerms();

  const load = useCallback(async (f: Filters, p: number) => {
    setLoading(true);
    setError(false);
    const params = new URLSearchParams({ page: String(p), sort: f.sort });
    if (f.q) params.set("q", f.q);
    if (f.initial) params.set("initial", f.initial);
    if (f.height) params.set("height", f.height);
    if (f.age) params.set("age", f.age);
    if (f.cup) params.set("cup", f.cup);
    try {
      const res = await fetch(`/api/actresses?${params.toString()}`);
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { actresses: Actress[]; hasNext: boolean };
      setList((prev) => (p === 1 ? data.actresses : [...prev, ...data.actresses]));
      setHasNext(data.hasNext);
      setPage(p);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    setTimeout(() => {
      setDraft(filters.q);
      void load(filters, 1);
    }, 0);
  }, [filters, ready, load]);

  const set = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch });
  const toggle = (key: keyof Filters, value: string) => set({ [key]: filters[key] === value ? "" : value } as Partial<Filters>);
  const anyFilter = Boolean(filters.q || filters.initial || filters.height || filters.age || filters.cup);

  const openActress = (name: string) => setRecent([name, ...recent.filter((n) => n !== name)].slice(0, 10));

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-bold">👤 女優図鑑</h1>
      </header>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-neutral-900 p-1">
        {([["profile", "プロフィールで探す"], ["tv", "📺 番組・映画で探す"]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setForceTv(false);
              setMode(key);
            }}
            aria-pressed={activeMode === key}
            className={`rounded-lg py-2 text-xs font-semibold ${activeMode === key ? "bg-pink-600 text-white" : "text-neutral-300"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeMode === "tv" ? (
        <AppearanceSearch initialQuery={initialTv} />
      ) : (
      <>

      {(people.length > 0 || recent.length > 0) && (
        <section className="flex flex-col gap-2 rounded-xl border border-neutral-800 bg-neutral-900 p-3">
          {people.length > 0 && (
            <ChipRow label="★">
              {people.map((p) => (
                <Link key={p.name} href={`/actresses/${encodeURIComponent(p.name)}`} onClick={() => openActress(p.name)} className="shrink-0 rounded-full bg-neutral-800 px-3 py-1.5 text-xs text-neutral-200">
                  {p.name}
                </Link>
              ))}
            </ChipRow>
          )}
          {recent.length > 0 && (
            <ChipRow label="最近">
              {recent.map((name) => (
                <Link key={name} href={`/actresses/${encodeURIComponent(name)}`} className="shrink-0 rounded-full bg-neutral-800 px-3 py-1.5 text-xs text-neutral-400">
                  {name}
                </Link>
              ))}
            </ChipRow>
          )}
        </section>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: draft.trim() });
        }}
        className="flex gap-2"
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="名前で探す"
          enterKeyHint="search"
          className="min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm outline-none focus:border-pink-500"
        />
        <button type="submit" className="rounded-lg bg-pink-600 px-4 text-sm font-semibold text-white">
          探す
        </button>
      </form>

      <div className="flex flex-col gap-2">
        <ChipRow label="頭文字">
          {Object.keys(ROWS).map((r) => (
            <Chip key={r} active={row === r || (filters.initial !== "" && ROWS[r].includes(filters.initial))} onClick={() => setRow(row === r ? "" : r)}>
              {r}
            </Chip>
          ))}
        </ChipRow>
        {row && (
          <ChipRow label="">
            {ROWS[row].split("").map((c) => (
              <Chip key={c} active={filters.initial === c} onClick={() => toggle("initial", c)}>
                {c}
              </Chip>
            ))}
          </ChipRow>
        )}
        <ChipRow label="身長">
          {HEIGHTS.map(([label, v]) => (
            <Chip key={v} active={filters.height === v} onClick={() => toggle("height", v)}>{label}</Chip>
          ))}
        </ChipRow>
        <ChipRow label="年齢">
          {AGES.map(([label, v]) => (
            <Chip key={v} active={filters.age === v} onClick={() => toggle("age", v)}>{label}</Chip>
          ))}
        </ChipRow>
        <ChipRow label="カップ">
          {CUPS.map(([label, v]) => (
            <Chip key={v} active={filters.cup === v} onClick={() => toggle("cup", v)}>{label}</Chip>
          ))}
        </ChipRow>
        <ChipRow label="並び">
          {SORTS.map(([label, v]) => (
            <Chip key={v} active={filters.sort === v} onClick={() => set({ sort: v })}>{label}</Chip>
          ))}
        </ChipRow>
        {anyFilter && (
          <button
            type="button"
            onClick={() => {
              setRow("");
              setFilters({ ...EMPTY, sort: filters.sort });
            }}
            className="self-start text-xs text-sky-400 underline"
          >
            条件をクリア
          </button>
        )}
      </div>

      {error && <p className="text-sm text-amber-300">うまく読み込めませんでした。少し待ってからもう一度どうぞ。</p>}

      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
        {list.map((a) => (
          <li key={a.id} className="flex flex-col gap-1">
            <Link href={`/actresses/${encodeURIComponent(a.name)}`} onClick={() => openActress(a.name)} className="relative aspect-square overflow-hidden rounded-xl bg-neutral-800">
              {a.imageUrl && <Image src={a.imageUrl} alt={a.name} fill sizes="(max-width: 640px) 33vw, 160px" className="object-cover object-top" />}
            </Link>
            <div className="flex items-center justify-between gap-1">
              <Link href={`/actresses/${encodeURIComponent(a.name)}`} onClick={() => openActress(a.name)} className="truncate text-xs font-semibold text-neutral-100">
                {a.name}
              </Link>
              <TermFavoriteButton kind="person" name={a.name} />
            </div>
            <p className="text-[11px] text-neutral-500">
              {[a.age ? `${a.age}歳` : null, a.height ? `${a.height}cm` : null, a.cup ? `${a.cup}カップ` : null].filter(Boolean).join(" · ")}
            </p>
          </li>
        ))}
      </ul>

      {!loading && list.length === 0 && !error && ready && (
        <p className="text-sm text-neutral-400">見つかりませんでした。条件を1つ外してみてください。</p>
      )}
      {loading && <p className="text-sm text-neutral-500">読み込み中…</p>}
      {hasNext && !loading && (
        <button type="button" onClick={() => void load(filters, page + 1)} className="rounded-lg border border-neutral-700 py-2 text-sm text-neutral-200">
          もっと見る
        </button>
      )}
      </>
      )}
    </div>
  );
}
