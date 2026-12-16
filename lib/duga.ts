import type { NormalizedItem, SearchFilters, SearchResponse } from "@/lib/types";

/**
 * DUGA ウェブサービス（APEXアフィリエイト）。
 * 利用制限：1アプリケーションIDにつき60秒間60回まで。結果は1時間キャッシュして呼び出し回数を抑える。
 * 環境変数：DUGA_APP_ID（アプリケーションID）、DUGA_AGENT_ID（代理店ID）、DUGA_BANNER_ID（省略時 01）。
 */
const API_ENDPOINT = "https://affapi.duga.jp/search";
const HITS = 8;
const REVALIDATE_SECONDS = 3600;

export function isDugaConfigured(): boolean {
  return Boolean(process.env.DUGA_APP_ID && process.env.DUGA_AGENT_ID);
}

/** FANZA の並び順を DUGA の並び順に置き換える */
function toDugaSort(sort?: string): string {
  switch (sort) {
    case "date":
      return "release";
    case "price":
    case "-price":
      return "price";
    case "review":
      return "rating";
    default:
      return "favorite";
  }
}

type Json = unknown;

/** 画像・動画は https にそろえる（http のままだとブラウザが止めることがある） */
function toHttps(url: string): string {
  return url.replace(/^http:\/\//, "https://");
}

/** API が返す &#039; や &amp; などを元の文字に戻す */
function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function asString(value: Json): string | undefined {
  if (typeof value === "string" && value.trim()) return decodeEntities(value.trim());
  if (typeof value === "number") return String(value);
  return undefined;
}

/** [{small:url},{midium:url},{large:url}] のような形を1つのオブジェクトにまとめる */
function flattenRecords(value: Json): Record<string, Json> {
  if (Array.isArray(value)) {
    return Object.assign({}, ...value.filter((v) => v && typeof v === "object")) as Record<string, Json>;
  }
  if (value && typeof value === "object") return value as Record<string, Json>;
  return {};
}

function pickImage(value: Json, order: string[]): string | undefined {
  const flat = flattenRecords(value);
  for (const key of order) {
    const v = asString(flat[key]);
    if (v) return toHttps(v);
  }
  return undefined;
}

/** 入れ子の中から条件に合う URL を集める（形が多少違っても拾えるように） */
function collectUrls(value: Json, test: RegExp, out: string[] = []): string[] {
  if (typeof value === "string") {
    if (/^https?:\/\//.test(value) && test.test(value) && !out.includes(toHttps(value))) out.push(toHttps(value));
  } else if (Array.isArray(value)) {
    for (const v of value) collectUrls(v, test, out);
  } else if (value && typeof value === "object") {
    for (const v of Object.values(value)) collectUrls(v, test, out);
  }
  return out;
}

/** [{data:{id,name}}] や [{name}] の形から名前を取り出す */
function collectNames(value: Json): string[] {
  if (!Array.isArray(value)) {
    const single = value && typeof value === "object" ? asString((value as Record<string, Json>).name) : undefined;
    return single ? [single] : [];
  }
  const names: string[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, Json>;
    const data = (rec.data && typeof rec.data === "object" ? rec.data : rec) as Record<string, Json>;
    const name = asString(data.name);
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

function parsePrice(value: Json): number | undefined {
  const s = asString(value);
  if (!s) return undefined;
  const n = parseInt(s.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function parseReview(value: Json): { average?: number; count?: number } {
  const flat = flattenRecords(value);
  const average = Number(flat.rating ?? flat.average);
  const count = Number(flat.reviewer ?? flat.count);
  return {
    ...(Number.isFinite(average) && average > 0 ? { average } : {}),
    ...(Number.isFinite(count) && count > 0 ? { count } : {}),
  };
}

function toDate(value: Json): string | undefined {
  const s = asString(value);
  if (!s) return undefined;
  const m = s.replace(/\//g, "-").match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : undefined;
}

export function normalizeDugaItem(raw: Record<string, Json>): NormalizedItem | null {
  const id = asString(raw.productid);
  const title = asString(raw.title);
  const affiliateUrl = asString(raw.affiliateurl);
  if (!id || !title || !affiliateUrl) return null;

  const price = parsePrice(raw.price);
  const review = parseReview(raw.review);
  const sampleVideo = collectUrls(raw.samplemovie, /\.mp4(\?|$)/i)[0];
  const sampleImages = collectUrls(raw.thumbnail, /\.(jpe?g|png|webp)(\?|$)/i).slice(0, 20);

  return {
    id,
    source: "duga",
    sourceLabel: "DUGA",
    title,
    description: asString(raw.caption),
    actressNames: collectNames(raw.performer),
    genres: collectNames(raw.category),
    makerNames: asString(raw.makername) ? [asString(raw.makername)!] : [],
    seriesNames: collectNames(raw.series),
    volume: asString(raw.volume),
    packageImageUrl: pickImage(raw.jacketimage, ["midium", "medium", "large", "small"]) ??
      pickImage(raw.posterimage, ["midium", "medium", "large", "small"]),
    largeImageUrl: pickImage(raw.jacketimage, ["large", "midium", "medium"]) ??
      pickImage(raw.posterimage, ["large", "midium", "medium"]),
    ...(sampleVideo ? { sampleVideoUrl: sampleVideo } : {}),
    sampleImages,
    ...(price ? { listPrice: `${price.toLocaleString("ja-JP")}円〜`, priceMin: price } : {}),
    releaseDate: toDate(raw.releasedate) ?? toDate(raw.opendate),
    ...(review.average ? { reviewAverage: review.average } : {}),
    ...(review.count ? { reviewCount: review.count } : {}),
    productUrl: asString(raw.url),
    affiliateUrl,
  };
}

export async function searchDuga(
  filters: SearchFilters,
  options?: { signal?: AbortSignal },
): Promise<SearchResponse> {
  if (!isDugaConfigured()) throw new Error("DUGA is not configured.");

  const params = new URLSearchParams({
    version: "1.2",
    appid: process.env.DUGA_APP_ID ?? "",
    agentid: process.env.DUGA_AGENT_ID ?? "",
    bannerid: process.env.DUGA_BANNER_ID || "01",
    format: "json",
    adult: "1",
    sort: toDugaSort(filters.sort),
    hits: String(HITS),
    offset: String((filters.page - 1) * HITS + 1),
  });
  const keyword = filters.keyword.trim();
  if (keyword) params.set("keyword", keyword);

  const response = await fetch(`${API_ENDPOINT}?${params.toString()}`, {
    signal: options?.signal,
    next: { revalidate: REVALIDATE_SECONDS },
  });
  if (!response.ok) {
    throw new Error(`DUGA API request failed (${response.status})`);
  }

  const json = (await response.json()) as { count?: Json; items?: Array<{ item?: Record<string, Json> }> };
  const items = (json.items ?? [])
    .map((entry) => normalizeDugaItem(entry.item ?? {}))
    .filter((item): item is NormalizedItem => item !== null);
  const totalCount = Number(json.count) || items.length;
  const page = filters.page;

  return { items, totalCount, page, hasNext: page * HITS < totalCount };
}

export async function getDugaItemById(
  productId: string,
  options?: { signal?: AbortSignal },
): Promise<NormalizedItem | null> {
  const result = await searchDuga({ keyword: productId, page: 1 }, options);
  return result.items.find((item) => item.id === productId) ?? null;
}
