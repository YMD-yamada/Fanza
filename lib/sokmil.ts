import type { NormalizedItem, SearchFilters, SearchResponse } from "@/lib/types";

/**
 * ソクミル（SOKMIL アフィリエイト WEBサービス）。
 * エンドポイント: https://sokmil-ad.com/api/v1/Item（api_key・affiliate_id・output=json が必須）。
 * 応答は FANZA（DMM ItemList）とほぼ同じ形と案内されているが、詳しい仕様はログイン後にしか見られないため、
 * 項目名が多少違っても拾えるように、FANZA 型の名前を中心に候補を広めに見る。結果は1時間キャッシュ。
 * 環境変数：SOKMIL_API_KEY（APIキー）、SOKMIL_AFFILIATE_ID（アフィリエイトID）。
 */
const API_ENDPOINT = "https://sokmil-ad.com/api/v1/Item";
const HITS = 8;
const REVALIDATE_SECONDS = 3600;

export function isSokmilConfigured(): boolean {
  return Boolean(process.env.SOKMIL_API_KEY && process.env.SOKMIL_AFFILIATE_ID);
}

type Json = unknown;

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

function rec(value: Json): Record<string, Json> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, Json>) : {};
}

/** 最初に値がある項目を返す（大文字小文字・書き方の揺れに備える） */
function first(raw: Record<string, Json>, keys: string[]): Json {
  for (const key of keys) {
    if (raw[key] != null && raw[key] !== "") return raw[key];
  }
  return undefined;
}

function pickImage(value: Json, order: string[]): string | undefined {
  if (typeof value === "string") return /^https?:\/\//.test(value) ? toHttps(value) : undefined;
  const flat = rec(value);
  for (const key of order) {
    const v = asString(flat[key]);
    if (v && /^https?:\/\//.test(v)) return toHttps(v);
  }
  return undefined;
}

/** 入れ子の中から条件に合う URL を集める */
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

/** [{id,name}] / [{data:{name}}] / "名前" / {name} から名前を取り出す */
function collectNames(value: Json): string[] {
  if (typeof value === "string") return value.trim() ? [value.trim()] : [];
  const list = Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
  const names: string[] = [];
  for (const entry of list) {
    if (typeof entry === "string") {
      if (entry.trim() && !names.includes(entry.trim())) names.push(entry.trim());
      continue;
    }
    const r = rec(entry);
    const data = rec(r.data).name != null ? rec(r.data) : r;
    const name = asString(data.name);
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

function parsePrice(value: Json): number | undefined {
  if (value && typeof value === "object") {
    const r = rec(value);
    return parsePrice(first(r, ["price", "list_price", "listprice", "min"]));
  }
  const s = asString(value);
  if (!s) return undefined;
  const n = parseInt(s.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function toDate(value: Json): string | undefined {
  const s = asString(value);
  if (!s) return undefined;
  const m = s.replace(/\//g, "-").match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : undefined;
}

export function normalizeSokmilItem(raw: Record<string, Json>): NormalizedItem | null {
  const id = asString(first(raw, ["id", "item_id", "content_id", "product_id", "cid"]));
  const title = asString(first(raw, ["title", "name"]));
  const affiliateUrl = asString(first(raw, ["affiliateURL", "affiliateUrl", "affiliate_url", "affiliateurl"]));
  if (!id || !title || !affiliateUrl) return null;

  const info = rec(first(raw, ["iteminfo", "itemInfo", "item_info"]));
  const pick = (keys: string[]) => first(info, keys) ?? first(raw, keys);

  const image = first(raw, ["imageURL", "imageUrl", "image_url", "image"]);
  const price = parsePrice(first(raw, ["prices", "price"]));
  const review = rec(first(raw, ["review"]));
  const reviewAverage = Number(review.average ?? review.rating);
  const reviewCount = Number(review.count);
  const sampleVideo = collectUrls(first(raw, ["sampleMovieURL", "sampleMovieUrl", "sample_movie", "samplemovie"]), /\.mp4(\?|$)/i)[0];
  const sampleImages = collectUrls(
    first(raw, ["sampleImageURL", "sampleImageUrl", "sample_image", "sampleimage"]),
    /\.(jpe?g|png|webp)(\?|$)/i,
  ).slice(0, 20);
  const makers = collectNames(pick(["maker", "makers"]));

  return {
    id,
    source: "sokmil",
    sourceLabel: "ソクミル",
    title,
    description: asString(first(raw, ["comment", "description", "caption"])),
    actressNames: collectNames(pick(["actress", "actresses", "performer"])),
    genres: collectNames(pick(["genre", "genres", "category"])),
    makerNames: makers,
    seriesNames: collectNames(pick(["series"])),
    volume: asString(first(raw, ["volume", "duration"])),
    packageImageUrl: pickImage(image, ["list", "small", "medium", "large"]),
    largeImageUrl: pickImage(image, ["large", "medium", "list", "small"]),
    ...(sampleVideo ? { sampleVideoUrl: sampleVideo } : {}),
    sampleImages,
    ...(price ? { listPrice: `${price.toLocaleString("ja-JP")}円〜`, priceMin: price } : {}),
    releaseDate: toDate(first(raw, ["date", "release_date", "releasedate", "sale_date"])),
    ...(Number.isFinite(reviewAverage) && reviewAverage > 0 ? { reviewAverage } : {}),
    ...(Number.isFinite(reviewCount) && reviewCount > 0 ? { reviewCount } : {}),
    productUrl: asString(first(raw, ["URL", "url"])),
    affiliateUrl,
  };
}

export async function searchSokmil(
  filters: SearchFilters,
  options?: { signal?: AbortSignal },
): Promise<SearchResponse> {
  if (!isSokmilConfigured()) throw new Error("SOKMIL is not configured.");

  const params = new URLSearchParams({
    api_key: process.env.SOKMIL_API_KEY ?? "",
    affiliate_id: process.env.SOKMIL_AFFILIATE_ID ?? "",
    output: "json",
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
    throw new Error(`SOKMIL API request failed (${response.status})`);
  }

  const json = (await response.json()) as { result?: Record<string, Json> };
  const result = rec(json.result);
  const rawItems = Array.isArray(result.items) ? (result.items as Json[]) : [];
  const items = rawItems
    .map((entry) => normalizeSokmilItem(rec(entry)))
    .filter((item): item is NormalizedItem => item !== null);
  const totalCount = Number(result.total_count ?? result.totalCount ?? result.result_count) || items.length;
  const page = filters.page;

  return { items, totalCount, page, hasNext: page * HITS < totalCount };
}

export async function getSokmilItemById(
  id: string,
  options?: { signal?: AbortSignal },
): Promise<NormalizedItem | null> {
  const result = await searchSokmil({ keyword: id, page: 1 }, options);
  return result.items.find((item) => item.id === id) ?? null;
}
