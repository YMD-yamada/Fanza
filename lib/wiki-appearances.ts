/**
 * テレビ・映画などの出演歴を、Wikipedia（日本語版）の公開記事から調べる。
 * - 「AV女優」のカテゴリに入っている記事だけを対象にする
 * - 表示するのは「出演」まわりの節だけ。本名・出身などの個人情報の節は読まない
 * - 顔や画像から人を推測することはしない
 * 出典として記事へのリンクを必ず出す（CC BY-SA）。結果は1日キャッシュ。
 */
const API = "https://ja.wikipedia.org/w/api.php";
const CATEGORY = "日本のAV女優";
const UA = "yorunavi/1.0 (+https://fanza-nine.vercel.app)";
const CACHE = { next: { revalidate: 86400 } } as const;

export type AppearanceKind = "late" | "variety" | "drama" | "movie" | "vcinema" | "net" | "radio" | "stage" | "other";

export const APPEARANCE_KINDS: { key: AppearanceKind | "all"; label: string; word?: string }[] = [
  { key: "all", label: "すべて" },
  { key: "late", label: "深夜番組", word: "深夜" },
  { key: "variety", label: "バラエティ", word: "バラエティ" },
  { key: "drama", label: "ドラマ", word: "ドラマ" },
  { key: "movie", label: "映画", word: "映画" },
  { key: "vcinema", label: "Vシネマ", word: "Vシネマ" },
  { key: "net", label: "ネット配信", word: "配信" },
];

export type AppearanceHit = { name: string; pageTitle: string; snippet: string; url: string };

export type AppearanceSection = { heading: string; kind: AppearanceKind; lines: string[] };

export type AppearanceProfile = { pageTitle: string; url: string; sections: AppearanceSection[] };

/** 本名・出身・家族・学歴など、出演と関係ない個人情報の文は見せない */
const PRIVATE = /本名|出身|生まれ|実家|家族|父|母|兄|姉|弟|妹|夫|妻|結婚|離婚|学歴|大学|高校|中学|中退|卒業|宗教|病|逮捕|事故/;

export function sanitizeSnippet(text: string): string {
  return text
    .split(/(?<=[。．])/)
    .filter((part) => !PRIVATE.test(part))
    .join("")
    .trim();
}

function pageUrl(title: string) {
  return `https://ja.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
}

/** 「〇〇 (AV女優)」のような曖昧さ回避の括弧を外す */
export function stageName(pageTitle: string): string {
  return pageTitle.replace(/\s*[（(][^）)]*[）)]\s*$/, "").trim();
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

async function wiki(params: Record<string, string>): Promise<Record<string, unknown>> {
  const qs = new URLSearchParams({ format: "json", formatversion: "2", ...params });
  const res = await fetch(`${API}?${qs.toString()}`, { headers: { "User-Agent": UA }, ...CACHE });
  if (!res.ok) throw new Error(`Wikipedia API failed (${res.status})`);
  return (await res.json()) as Record<string, unknown>;
}

/** 番組名・映画名などから、その名前が記事に出てくるAV女優を探す（作品→女優の逆引き） */
export async function searchByAppearance(
  title: string,
  kind: AppearanceKind | "all" = "all",
  page = 1,
): Promise<{ hits: AppearanceHit[]; hasNext: boolean }> {
  const words: string[] = [];
  const t = title.replace(/["\\]/g, "").trim().slice(0, 60);
  if (t) words.push(`"${t}"`);
  const k = APPEARANCE_KINDS.find((x) => x.key === kind);
  if (k?.word) words.push(k.word);
  if (words.length === 0) return { hits: [], hasNext: false };
  const limit = 30;
  const json = await wiki({
    action: "query",
    list: "search",
    srsearch: `${words.join(" ")} incategory:${CATEGORY}`,
    srlimit: String(limit),
    sroffset: String((page - 1) * limit),
    srprop: "snippet",
  });
  const query = (json.query ?? {}) as { search?: { title: string; snippet?: string }[] };
  const hits = (query.search ?? []).map((r) => ({
    name: stageName(r.title),
    pageTitle: r.title,
    snippet: sanitizeSnippet(stripHtml(r.snippet ?? "")),
    url: pageUrl(r.title),
  }));
  return { hits, hasNext: Boolean(json.continue) };
}

const APPEARANCE_HEADING = /出演|テレビ|番組|映画|ドラマ|バラエティ|Vシネ|ＶＶシネ|ラジオ|配信|ウェブ|舞台|ミュージック|CM|イベント/;
const SKIP_HEADING = /アダルト|AV|ＡＶ|DVD|イメージ|写真集|作品一覧|書籍|脚注|出典|参考|関連項目|外部リンク|人物|来歴|経歴|プロフィール/;

function kindOf(text: string): AppearanceKind {
  if (/深夜/.test(text)) return "late";
  if (/Vシネ|オリジナルビデオ/.test(text)) return "vcinema";
  if (/映画/.test(text)) return "movie";
  if (/ドラマ/.test(text)) return "drama";
  if (/バラエティ|テレビ|番組/.test(text)) return "variety";
  if (/配信|ウェブ|YouTube|ABEMA|ネット/.test(text)) return "net";
  if (/ラジオ/.test(text)) return "radio";
  if (/舞台/.test(text)) return "stage";
  return "other";
}

/** 記事の本文から「出演」まわりの節だけを取り出す */
export function extractAppearanceSections(text: string): AppearanceSection[] {
  const lines = text.split("\n");
  const sections: AppearanceSection[] = [];
  let current: AppearanceSection | null = null;
  let parentAppearance = false;
  let parentLevel = 0;

  for (const raw of lines) {
    const heading = raw.match(/^(=+)\s*(.+?)\s*=+\s*$/);
    if (heading) {
      const level = heading[1].length;
      const name = heading[2];
      if (level <= parentLevel) parentAppearance = false;
      const isAppearance = APPEARANCE_HEADING.test(name) && !SKIP_HEADING.test(name);
      const skip = SKIP_HEADING.test(name);
      if (isAppearance && !parentAppearance) {
        parentAppearance = true;
        parentLevel = level;
      }
      if ((isAppearance || parentAppearance) && !skip) {
        current = { heading: name, kind: kindOf(name), lines: [] };
        sections.push(current);
      } else {
        current = null;
      }
      continue;
    }
    if (!current) continue;
    const line = raw.trim();
    if (!line || line.length > 160) continue;
    if (current.lines.length < 60) current.lines.push(line);
  }
  return sections.filter((s) => s.lines.length > 0);
}

/** 女優名から、その人の記事の出演歴（女優→番組・映画の逆引き） */
export async function getAppearances(name: string): Promise<AppearanceProfile | null> {
  const clean = name.replace(/["\\]/g, "").trim().slice(0, 40);
  if (!clean) return null;
  const found = await wiki({
    action: "query",
    list: "search",
    srsearch: `intitle:"${clean}" incategory:${CATEGORY}`,
    srlimit: "5",
    srprop: "",
  });
  const results = ((found.query ?? {}) as { search?: { title: string }[] }).search ?? [];
  const page = results.find((r) => stageName(r.title) === clean) ?? null;
  if (!page) return null;

  const json = await wiki({
    action: "query",
    prop: "extracts",
    explaintext: "1",
    exsectionformat: "wiki",
    titles: page.title,
  });
  const pages = ((json.query ?? {}) as { pages?: { title: string; extract?: string }[] }).pages ?? [];
  const extract = pages[0]?.extract ?? "";
  return { pageTitle: page.title, url: pageUrl(page.title), sections: extractAppearanceSections(extract) };
}
