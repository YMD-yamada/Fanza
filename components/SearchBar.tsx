"use client";

import { getCatalog } from "@/lib/catalogs";
import { browsePath } from "@/lib/browse";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ShareSearchLink } from "@/components/ShareSearchLink";
import { TermFavoriteButton } from "@/components/TermFavoriteButton";
import { loadFavoriteTerms } from "@/lib/favorite-terms";
import { rememberRecentQuery } from "@/lib/recent-queries";
import { useFavoriteTerms } from "@/lib/useStorage";

const sortOptions = [
  { value: "rank", label: "人気" },
  { value: "review", label: "高評価" },
  { value: "-date", label: "新着" },
  { value: "date", label: "古い順" },
  { value: "price", label: "安い順" },
  { value: "-price", label: "高い順" },
] as const;

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

const datePresets = [
  { label: "すべて", gte: "" },
  { label: "1週間", gte: () => daysAgo(7) },
  { label: "1ヶ月", gte: () => daysAgo(30) },
  { label: "3ヶ月", gte: () => daysAgo(90) },
  { label: "半年", gte: () => daysAgo(180) },
  { label: "1年", gte: () => daysAgo(365) },
] as const;

const pricePresets = [
  { label: "すべて", min: "", max: "" },
  { label: "〜500円", min: "", max: "500" },
  { label: "〜1000円", min: "", max: "1000" },
  { label: "〜2000円", min: "", max: "2000" },
  { label: "〜3000円", min: "", max: "3000" },
  { label: "3000円〜", min: "3000", max: "" },
] as const;

const videoQuickKeywordGroups = [
  { label: "体型・バスト", keywords: ["巨乳", "美乳", "爆乳", "貧乳・微乳", "スレンダー", "ぽっちゃり", "長身", "ミニ系", "美脚", "美尻"] },
  { label: "タイプ", keywords: ["人妻", "熟女", "素人", "女子大生", "OL", "ギャル", "お姉さん", "痴女", "女教師", "美少女", "若妻"] },
  { label: "見た目", keywords: ["黒髪", "ショートカット", "色白", "日焼け", "メガネ", "ハーフ", "パイパン"] },
  { label: "服装・コスプレ", keywords: ["コスプレ", "水着", "ランジェリー", "ナース", "メイド", "バニーガール", "着物・浴衣", "スーツ"] },
  { label: "プレイ・シチュエーション", keywords: ["中出し", "顔射", "ナンパ", "3P・4P", "潮吹き", "イラマチオ", "寝取り・寝取られ", "逆ナンパ", "露出", "主観", "ハメ撮り"] },
  { label: "場所", keywords: ["温泉", "オフィス", "車内", "ホテル", "野外"] },
  { label: "作品の形", keywords: ["単体作品", "企画", "ベスト・総集編", "4時間以上作品", "ドラマ", "ドキュメンタリー", "デビュー作品", "独占配信"] },
  { label: "画質・形式", keywords: ["VR", "4K", "ハイビジョン", "アイドル・芸能人"] },
] as const;

const reviewPresets = [
  { label: "すべて", value: "" },
  { label: "★3以上", value: "3" },
  { label: "★4以上", value: "4" },
  { label: "★4.5以上", value: "4.5" },
] as const;

const PANEL_KEY = "fanza_search_panels_v1";

type PanelState = { filters: boolean; keywords: boolean; favorites: boolean };

function loadPanels(): PanelState {
  if (typeof window === "undefined") return { filters: false, keywords: false, favorites: true };
  try {
    const v = JSON.parse(localStorage.getItem(PANEL_KEY) ?? "{}") as Partial<PanelState>;
    return { filters: Boolean(v.filters), keywords: Boolean(v.keywords), favorites: v.favorites !== false };
  } catch {
    return { filters: false, keywords: false, favorites: true };
  }
}

function ToggleButton({ open, label, count, onClick }: { open: boolean; label: string; count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
        open || count > 0
          ? "border-sky-500/60 bg-sky-500/10 text-sky-200"
          : "border-neutral-700 text-neutral-300 hover:border-neutral-500"
      }`}
    >
      {label}
      {count > 0 ? <span className="rounded-full bg-sky-600 px-1.5 text-[10px] text-white">{count}</span> : null}
      <span aria-hidden className={`transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
    </button>
  );
}

const doujinQuickKeywordGroups = [
  { label: "形式・媒体", keywords: ["同人誌", "同人ゲーム", "CG集", "ボイス", "ASMR", "マンガ"] },
  { label: "ジャンル", keywords: ["RPG", "SLG", "アクション", "ADV", "シミュレーション", "育成", "乙女向け"] },
  { label: "テーマ", keywords: ["ファンタジー", "学園", "寝取り", "制服", "触手", "オリジナル", "フルカラー"] },
] as const;

const gameQuickKeywordGroups = [
  { label: "ジャンル", keywords: ["RPG", "SLG", "アクション", "ADV", "FPS", "TCG", "格闘"] },
  { label: "プレイ", keywords: ["ターン制", "リアルタイム", "Roguelike", "恋愛シミュ", "育成シム"] },
  { label: "テーマ", keywords: ["学園", "異世界", "同人", "フルボイス", "体験版あり"] },
] as const;

const booksQuickKeywordGroups = [
  { label: "ジャンル", keywords: ["コミック", "単行本", "雑誌", "小説", "写真集"] },
  { label: "テーマ", keywords: ["ラブコメ", "学園", "人妻", "巨乳", "年上", "日常"] },
] as const;

const monoQuickKeywordGroups = [
  { label: "カテゴリ", keywords: ["DVD", "Blu-ray", "グッズ", "アニメ", "PCゲーム"] },
  { label: "探し方", keywords: ["新作", "予約", "限定", "特典", "セット"] },
] as const;

function resolveGte(preset: (typeof datePresets)[number]): string {
  const g = preset.gte;
  if (g === "") return "";
  return typeof g === "function" ? g() : g;
}

function matchDatePreset(gteDate: string): number {
  if (!gteDate) return 0;
  const gte = gteDate.slice(0, 10);
  for (let i = 1; i < datePresets.length; i++) {
    if (resolveGte(datePresets[i]) === gte) return i;
  }
  return -1;
}

function matchPricePreset(pMin: string, pMax: string): number {
  return pricePresets.findIndex((p) => p.min === pMin && p.max === pMax);
}

function parseSelectedChips(q: string, groups: readonly { keywords: readonly string[] }[]): Set<string> {
  const all = groups.flatMap((g) => g.keywords);
  const set = new Set<string>();
  for (const kw of all) {
    if (q.includes(kw)) set.add(kw);
  }
  return set;
}

function buildQuery(selected: Set<string>, freeText: string): string {
  const chips = [...selected].join(" ");
  const free = freeText.trim();
  return [free, chips].filter(Boolean).join(" ");
}

function PillRow({ label, options, activeIdx, color = "sky", onPick }: {
  label: string;
  options: readonly { label: string }[];
  activeIdx: number;
  color?: "sky" | "violet" | "emerald" | "amber";
  onPick: (idx: number) => void;
}) {
  const colors: Record<string, string> = {
    sky: "bg-sky-600 text-white",
    violet: "bg-violet-600 text-white",
    emerald: "bg-emerald-600 text-white",
    amber: "bg-amber-600 text-white",
  };

  return (
    <div className="space-y-1.5">
      <span className="text-[11px] font-medium tracking-wide text-neutral-500">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o, i) => (
          <button
            key={o.label}
            type="button"
            onClick={() => onPick(i)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${activeIdx === i ? colors[color] : "bg-neutral-800 text-neutral-400 hover:bg-neutral-700 hover:text-neutral-200"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export type SearchSourceOption = { id: string; label: string };

export function SearchBar({ sources = [] }: { sources?: SearchSourceOption[] } = {}) {
  const router = useRouter();
  const sp = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const catKey = sp.get("cat") ?? "";
  const catalogSpec = useMemo(() => getCatalog(catKey || null), [catKey]);

  const quickKeywordGroups = catalogSpec.id === "doujin"
    ? doujinQuickKeywordGroups
    : catalogSpec.id === "pcgame"
      ? gameQuickKeywordGroups
      : catalogSpec.id === "books"
        ? booksQuickKeywordGroups
        : catalogSpec.id === "mono"
          ? monoQuickKeywordGroups
          : videoQuickKeywordGroups;

  const initialQ = sp.get("q") ?? "";
  const initialFavoriteKeywords =
    typeof window === "undefined"
      ? []
      : loadFavoriteTerms()
          .filter((term) => term.kind === "keyword")
          .map((term) => term.name);

  const [freeText, setFreeText] = useState(() => {
    const all = [
      ...quickKeywordGroups.flatMap((g) => g.keywords),
      ...initialFavoriteKeywords,
    ];
    let text = initialQ;
    for (const kw of all) text = text.replaceAll(kw, "");
    return text.replace(/\s+/g, " ").trim();
  });
  const [selectedChips, setSelectedChips] = useState(() =>
    parseSelectedChips(initialQ, [
      ...quickKeywordGroups,
      { keywords: initialFavoriteKeywords },
    ]),
  );
  const [sort, setSort] = useState(
    sp.get("sort") ?? (sp.get("view") === "new" ? "-date" : "rank"),
  );
  const [gteDate, setGteDate] = useState(sp.get("gte_date") ?? "");
  const [activeDateIdx, setActiveDateIdx] = useState(() => matchDatePreset(sp.get("gte_date") ?? ""));
  const [priceMin, setPriceMin] = useState(sp.get("price_min") ?? "");
  const [priceMax, setPriceMax] = useState(sp.get("price_max") ?? "");
  const [activePriceIdx, setActivePriceIdx] = useState(() => Math.max(0, matchPricePreset(sp.get("price_min") ?? "", sp.get("price_max") ?? "")));
  const [hasVideo, setHasVideo] = useState(sp.get("has_video") === "1");
  const [minReview, setMinReview] = useState(sp.get("min_review") ?? "");
  const [source, setSource] = useState(sp.get("source") ?? "");
  const [panels, setPanels] = useState<PanelState>(loadPanels);
  const { people: favPeople, keywords: favKeywords } = useFavoriteTerms();

  // DUGA・ソクミルは動画だけ。2つ以上の売り場が使えるときだけ「さがす場所」を出す。
  const showSources = catalogSpec.id === "video" && sources.length > 1;
  const sourceOptions = useMemo(
    () => [{ id: "", label: "すべて" }, ...sources],
    [sources],
  );

  const currentQuery = useMemo(() => buildQuery(selectedChips, freeText), [selectedChips, freeText]);

  const placeholder = catalogSpec.id === "doujin"
    ? "タイトル・サークル名などで検索"
    : catalogSpec.id === "pcgame"
      ? "タイトル・メーカー名などで検索"
      : catalogSpec.id === "books"
        ? "作品名・作者名などで検索"
        : catalogSpec.id === "mono"
          ? "商品名・型番などで検索"
          : "作品名・女優名で検索";

  const navigate = useCallback((overrides: { q?: string; sort?: string; gte?: string; pMin?: string; pMax?: string; video?: boolean; review?: string; source?: string; }) => {
    const q = (overrides.q ?? currentQuery).trim();
    if (!q) {
      router.push(catalogSpec.id === "video" ? "/" : `/?cat=${catalogSpec.id}`);
      return;
    }

    const s = overrides.sort ?? sort;
    const g = overrides.gte ?? gteDate;
    const pmn = overrides.pMin ?? priceMin;
    const pmx = overrides.pMax ?? priceMax;
    const hv = overrides.video ?? hasVideo;
    const rv = overrides.review ?? minReview;
    const src = overrides.source ?? source;

    const params = new URLSearchParams();
    params.set("cat", catalogSpec.id);
    params.set("q", q);
    params.set("sort", s);
    if (g) params.set("gte_date", g.includes("T") ? g : `${g}T00:00:00`);
    if (pmn) params.set("price_min", pmn);
    if (pmx) params.set("price_max", pmx);
    if (hv) params.set("has_video", "1");
    if (rv) params.set("min_review", rv);
    if (src && showSources) params.set("source", src);
    router.push(`/?${params.toString()}`);
    rememberRecentQuery({ q, cat: catalogSpec.id });
  }, [catalogSpec.id, currentQuery, sort, gteDate, priceMin, priceMax, hasVideo, minReview, source, showSources, router]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    navigate({});
  };

  const pickSort = (idx: number) => {
    const value = sortOptions[idx].value;
    setSort(value);
    if (currentQuery.trim()) {
      navigate({ sort: value });
      return;
    }
    if (value === "rank" || value === "-date") {
      const base = browsePath(catalogSpec.id, value === "-date" ? "new" : "rank");
      router.push(source && showSources ? `${base}&source=${encodeURIComponent(source)}` : base);
    }
  };

  const pickDate = (idx: number) => {
    const gte = resolveGte(datePresets[idx]);
    setGteDate(gte);
    setActiveDateIdx(idx);
    if (currentQuery.trim()) navigate({ gte });
  };

  const pickPrice = (idx: number) => {
    const p = pricePresets[idx];
    setPriceMin(p.min);
    setPriceMax(p.max);
    setActivePriceIdx(idx);
    if (currentQuery.trim()) navigate({ pMin: p.min, pMax: p.max });
  };

  const toggleVideo = () => {
    const next = !hasVideo;
    setHasVideo(next);
    if (currentQuery.trim()) navigate({ video: next });
  };

  const pickReview = (idx: number) => {
    const value = reviewPresets[idx].value;
    setMinReview(value);
    if (currentQuery.trim()) navigate({ review: value });
  };

  const pickSource = (idx: number) => {
    const value = sourceOptions[idx]?.id ?? "";
    setSource(value);
    if (currentQuery.trim()) {
      navigate({ source: value });
      return;
    }
    const view = sp.get("view");
    if (view === "new" || view === "rank") {
      const base = browsePath(catalogSpec.id, view);
      router.push(value ? `${base}&source=${encodeURIComponent(value)}` : base);
    }
  };

  const togglePanel = (key: keyof PanelState) => {
    setPanels((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(PANEL_KEY, JSON.stringify(next));
      } catch {
        // 保存できなくても開け閉めはできる
      }
      return next;
    });
  };

  const toggleChip = (kw: string) => {
    const next = new Set(selectedChips);
    if (next.has(kw)) next.delete(kw);
    else next.add(kw);
    setSelectedChips(next);
    navigate({ q: buildQuery(next, freeText) });
  };

  const applyFavoritePerson = (name: string) => {
    setFreeText(name);
    setSelectedChips(new Set());
    navigate({ q: name });
  };

  const applyFavoriteKeyword = (kw: string) => {
    const next = new Set(selectedChips);
    if (next.has(kw)) next.delete(kw);
    else next.add(kw);
    setSelectedChips(next);
    navigate({ q: buildQuery(next, freeText) });
  };

  const favCount = favPeople.length + favKeywords.length;
  const sourceIdx = Math.max(0, sourceOptions.findIndex((o) => o.id === source));
  const sortIdx = sortOptions.findIndex((o) => o.value === sort);
  const reviewIdx = Math.max(0, reviewPresets.findIndex((r) => r.value === minReview));
  const filterCount =
    (gteDate ? 1 : 0) + (priceMin || priceMax ? 1 : 0) + (hasVideo ? 1 : 0) + (minReview ? 1 : 0);
  const keywordCount = [...selectedChips].filter((kw) => quickKeywordGroups.some((g) => (g.keywords as readonly string[]).includes(kw))).length;

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={inputRef}
          value={freeText}
          onChange={(e) => setFreeText(e.target.value)}
          placeholder={placeholder}
          title="キーワード（一覧以外では / キーでもフォーカス）"
          aria-label="検索キーワード"
          className="min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm outline-none transition-colors placeholder:text-neutral-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/30"
        />
        <button type="submit" className="rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-500 active:bg-sky-700 sm:w-auto">検索</button>
      </form>

      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="hidden text-[10px] text-neutral-600 sm:block">フォーカスが他にないとき <kbd className="rounded border border-neutral-600 bg-neutral-900 px-1 font-mono text-[10px]">/</kbd> で検索欄へ。</p>
        <ShareSearchLink />
      </div>

      {showSources && (
        <PillRow label="さがす場所" options={sourceOptions} activeIdx={sourceIdx} color="sky" onPick={pickSource} />
      )}
      <PillRow label="並び替え" options={sortOptions} activeIdx={sortIdx} color="sky" onPick={pickSort} />
      <div className="flex flex-wrap gap-2">
        <ToggleButton open={panels.filters} label="絞り込み" count={filterCount} onClick={() => togglePanel("filters")} />
        <ToggleButton open={panels.keywords} label="キーワードで選ぶ" count={keywordCount} onClick={() => togglePanel("keywords")} />
        {favCount > 0 ? (
          <ToggleButton open={panels.favorites} label={`お気に入り（${favCount}）`} count={0} onClick={() => togglePanel("favorites")} />
        ) : null}
      </div>

      {panels.filters && (
      <div className="space-y-3 rounded-xl border border-neutral-800 bg-neutral-900/50 p-3">
      <PillRow label="公開時期" options={datePresets} activeIdx={activeDateIdx} color="violet" onPick={pickDate} />
      <PillRow label="価格帯" options={pricePresets} activeIdx={activePriceIdx} color="emerald" onPick={pickPrice} />
      <PillRow label="評価" options={reviewPresets} activeIdx={reviewIdx} color="amber" onPick={pickReview} />

      {catalogSpec.supportsSampleVideo && (
        <div className="space-y-1.5">
          <span className="text-[11px] font-medium tracking-wide text-neutral-500">サンプル動画</span>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => { if (hasVideo) toggleVideo(); }} className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${!hasVideo ? "bg-amber-600 text-white" : "bg-neutral-800 text-neutral-400 hover:bg-neutral-700 hover:text-neutral-200"}`}>すべて</button>
            <button type="button" onClick={() => { if (!hasVideo) toggleVideo(); }} className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${hasVideo ? "bg-amber-600 text-white" : "bg-neutral-800 text-neutral-400 hover:bg-neutral-700 hover:text-neutral-200"}`}>動画ありのみ</button>
          </div>
        </div>
      )}
      </div>
      )}

      <div className="space-y-3">
        {panels.favorites && favCount > 0 && (
          <div className="space-y-3 rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-3">
            <span className="text-[11px] font-medium tracking-wide text-red-300/80">お気に入りから検索</span>
            {favPeople.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[10px] text-neutral-500">人</span>
                <div className="flex flex-wrap gap-1.5">
                  {favPeople.map((term) => (
                    <span key={`person:${term.name}`} className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => applyFavoritePerson(term.name)}
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                          freeText === term.name && selectedChips.size === 0
                            ? "border-sky-500/60 bg-sky-500/20 text-sky-200"
                            : "border-neutral-700/60 text-neutral-300 hover:border-sky-500/40 hover:text-white"
                        }`}
                      >
                        {term.name}
                      </button>
                      <TermFavoriteButton kind="person" name={term.name} />
                    </span>
                  ))}
                </div>
              </div>
            )}
            {favKeywords.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[10px] text-neutral-500">項目</span>
                <div className="flex flex-wrap gap-1.5">
                  {favKeywords.map((term) => (
                    <span key={`keyword:${term.name}`} className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => applyFavoriteKeyword(term.name)}
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                          selectedChips.has(term.name)
                            ? "border-pink-500/60 bg-pink-500/20 text-pink-300"
                            : "border-neutral-700/60 text-neutral-300 hover:border-pink-500/40 hover:text-white"
                        }`}
                      >
                        {term.name}
                      </button>
                      <TermFavoriteButton kind="keyword" name={term.name} />
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {panels.keywords && (
        <div className="space-y-1 rounded-xl border border-neutral-800 bg-neutral-900/50 p-3">
        <span className="text-[11px] font-medium tracking-wide text-neutral-500">キーワード（複数選択可・見出しを押すと開きます）</span>
        {quickKeywordGroups.map((group, gi) => {
          const picked = group.keywords.filter((kw) => selectedChips.has(kw)).length;
          return (
          <details key={group.label} open={gi === 0 || picked > 0} className="group rounded-lg py-1">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 py-1 text-xs text-neutral-400 hover:text-neutral-200">
              <span aria-hidden className="text-[10px] transition-transform group-open:rotate-90">▶</span>
              {group.label}
              {picked > 0 ? <span className="rounded-full bg-pink-600/70 px-1.5 text-[10px] text-white">{picked}</span> : null}
            </summary>
            <div className="flex flex-wrap gap-1.5">
              {group.keywords.map((kw) => (
                <span key={kw} className="inline-flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => toggleChip(kw)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                      selectedChips.has(kw)
                        ? "border-pink-500/60 bg-pink-500/20 text-pink-300"
                        : "border-neutral-700/60 text-neutral-500 hover:border-neutral-500 hover:text-neutral-300"
                    }`}
                  >
                    {kw}
                  </button>
                  <TermFavoriteButton kind="keyword" name={kw} />
                </span>
              ))}
            </div>
          </details>
          );
        })}
        </div>
        )}
      </div>
    </div>
  );
}