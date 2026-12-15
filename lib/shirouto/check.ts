import { buildAffiliateUrl, getAffiliateId } from "@/lib/affiliate";
import { cidCandidates, codeKey, parseCode, titleKeyword, titlesMatch } from "@/lib/shirouto/code";

/**
 * 素人チェッカー。
 * 「素人もの」の作品について、FANZA が公式に出している出演者名（ItemList の iteminfo.actress）だけを
 * 突き合わせて表示する。顔や画像から人を推測することはしない。
 *
 * 見る場所は3つ:
 *  1. その作品ページ自体の出演者表記
 *  2. 同じ品番の別の売り場（配信版・DVD版など）の出演者表記
 *  3. 同じメーカーで同じ作品名の別ページの出演者表記
 * 1回の確認で API を叩くのは最大 6 回（cid 候補5つ＋作品名1回）。結果は1日キャッシュ。
 */

const API_ENDPOINT = "https://api.dmm.com/affiliate/v3/ItemList";
const CACHE_SECONDS = 60 * 60 * 24;

export type Credit = { id?: string; name: string };

export type CheckItem = {
  contentId: string;
  title: string;
  floorCode: string;
  floorLabel: string;
  makerName?: string;
  imageUrl?: string;
  url: string;
  date?: string;
  actresses: Credit[];
};

export type CreditSource = "self" | "same-code" | "same-title";

export type FoundName = {
  name: string;
  id?: string;
  /** どこで見つけたか（いちばん確かなものから順に） */
  evidence: { kind: CreditSource; item: CheckItem }[];
};

export type CheckResult =
  | { status: "not-configured" }
  | { status: "error"; message: string }
  | { status: "not-found"; query: string }
  | { status: "choose"; query: string; candidates: CheckItem[] }
  | { status: "ok"; target: CheckItem; names: FoundName[]; related: CheckItem[] };

type RawItem = Record<string, unknown>;

type Fetcher = (params: Record<string, string>) => Promise<RawItem[]>;

const FLOOR_LABELS: Record<string, string> = {
  videoa: "動画",
  videoc: "素人動画",
  dvd: "DVD通販",
  anime: "アニメ",
  nikkatsu: "成人映画",
};

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function toCheckItem(raw: RawItem): CheckItem {
  const info = (raw.iteminfo as Record<string, unknown> | undefined) ?? {};
  const actressRaw = Array.isArray(info.actress) ? (info.actress as Record<string, unknown>[]) : [];
  const makerRaw = Array.isArray(info.maker) ? (info.maker as Record<string, unknown>[]) : [];
  const image = (raw.imageURL as Record<string, unknown> | undefined) ?? {};
  const floorCode = str(raw.floor_code) ?? "";
  const actresses: Credit[] = [];
  for (const a of actressRaw) {
    const name = str(a.name);
    // ふりがな（ruby）の行は名前と同じ id で重ねて来ることがあるので、名前だけを1回ずつ
    if (!name || actresses.some((x) => x.name === name)) continue;
    const id = a.id == null ? undefined : String(a.id);
    actresses.push(id ? { id, name } : { name });
  }
  const url = str(raw.URL);
  return {
    contentId: str(raw.content_id) ?? str(raw.product_id) ?? "",
    title: str(raw.title) ?? "タイトル不明",
    floorCode,
    floorLabel: FLOOR_LABELS[floorCode] ?? str(raw.floor_name) ?? floorCode,
    makerName: str(makerRaw[0]?.name),
    imageUrl: str(image.large) ?? str(image.small) ?? str(image.list),
    url: str(raw.affiliateURL) ?? buildAffiliateUrl(url),
    date: str(raw.date),
    actresses,
  };
}

function apiFetcher(apiId: string, affiliateId: string): Fetcher {
  return async (params) => {
    const search = new URLSearchParams({
      api_id: apiId,
      affiliate_id: affiliateId,
      site: "FANZA",
      output: "json",
      ...params,
    });
    const res = await fetch(`${API_ENDPOINT}?${search.toString()}`, { next: { revalidate: CACHE_SECONDS } });
    if (!res.ok) throw new Error(`FANZA API ${res.status}`);
    const json = (await res.json()) as { result?: { items?: RawItem[] } };
    return json.result?.items ?? [];
  };
}

/** 動画・DVD の作品だけ（同人やコミックなど関係ない売り場を除く） */
function isVideoLike(item: CheckItem): boolean {
  return item.floorCode in FLOOR_LABELS;
}

function itemKey(item: CheckItem): string {
  return `${item.floorCode}:${item.contentId}`;
}

function addName(names: FoundName[], credit: Credit, kind: CreditSource, item: CheckItem) {
  let entry = names.find((n) => n.name === credit.name);
  if (!entry) {
    entry = { name: credit.name, ...(credit.id ? { id: credit.id } : {}), evidence: [] };
    names.push(entry);
  }
  if (!entry.evidence.some((e) => itemKey(e.item) === itemKey(item))) {
    entry.evidence.push({ kind, item });
  }
}

const KIND_ORDER: Record<CreditSource, number> = { self: 0, "same-code": 1, "same-title": 2 };

/** 試験用に fetcher を差し替えられる本体 */
export async function checkWith(fetcher: Fetcher, query: string): Promise<CheckResult> {
  const q = query.trim().slice(0, 200);
  if (!q) return { status: "not-found", query: q };

  const parsed = parseCode(q);
  const seen = new Map<string, CheckItem>();

  if (parsed) {
    const key = codeKey(parsed.raw);
    for (const cid of cidCandidates(parsed)) {
      const items = (await fetcher({ cid, hits: "10" })).map(toCheckItem).filter(isVideoLike);
      for (const it of items) {
        if (codeKey(it.contentId) === key) seen.set(itemKey(it), it);
      }
    }
  }

  if (seen.size === 0) {
    // 品番で見つからないときは作品名として探し、候補を出す
    const [amateur, video] = await Promise.all([
      fetcher({ service: "digital", floor: "videoc", keyword: q, hits: "10", sort: "match" }),
      fetcher({ service: "digital", floor: "videoa", keyword: q, hits: "10", sort: "match" }),
    ]);
    const candidates = [...amateur, ...video].map(toCheckItem).filter(isVideoLike).slice(0, 12);
    if (candidates.length === 0) return { status: "not-found", query: q };
    return { status: "choose", query: q, candidates };
  }

  const found = [...seen.values()];
  // 調べる対象: 素人動画 → 動画 → その他 の順で最初の1件
  const order = (f: string) => (f === "videoc" ? 0 : f === "videoa" ? 1 : 2);
  found.sort((a, b) => order(a.floorCode) - order(b.floorCode));
  const target = found[0];

  const names: FoundName[] = [];
  for (const c of target.actresses) addName(names, c, "self", target);
  for (const it of found.slice(1)) {
    for (const c of it.actresses) addName(names, c, "same-code", it);
  }

  // 同じメーカー・同じ作品名の別ページ（総集編ではなく、同じ作品の別売り場）
  const keyword = titleKeyword(target.title);
  if (keyword.length >= 4) {
    const items = (await fetcher({ keyword, hits: "20", sort: "match" })).map(toCheckItem).filter(isVideoLike);
    for (const it of items) {
      if (seen.has(itemKey(it))) continue;
      const sameMaker = !target.makerName || !it.makerName || target.makerName === it.makerName;
      if (!sameMaker || !titlesMatch(target.title, it.title)) continue;
      seen.set(itemKey(it), it);
      for (const c of it.actresses) addName(names, c, "same-title", it);
    }
  }

  for (const n of names) n.evidence.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  names.sort((a, b) => KIND_ORDER[a.evidence[0].kind] - KIND_ORDER[b.evidence[0].kind]);

  const related = [...seen.values()].filter((it) => itemKey(it) !== itemKey(target));
  return { status: "ok", target, names, related };
}

export async function checkAmateur(query: string): Promise<CheckResult> {
  const apiId = process.env.DMM_API_ID ?? "";
  const affiliateId = getAffiliateId();
  if (!apiId || !affiliateId) return { status: "not-configured" };
  try {
    return await checkWith(apiFetcher(apiId, affiliateId), query);
  } catch (e) {
    return { status: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * 「素人」ジャンルなのに出演者名が公式に出ている新しい作品。
 * 動画フロアを新しい順に100件見て、ジャンル「素人」かつ出演者ありのものだけ。API 1回、3時間キャッシュ。
 */
export async function recentCreditedAmateur(limit = 24): Promise<CheckItem[]> {
  const apiId = process.env.DMM_API_ID ?? "";
  const affiliateId = getAffiliateId();
  if (!apiId || !affiliateId) return [];
  try {
    const search = new URLSearchParams({
      api_id: apiId,
      affiliate_id: affiliateId,
      site: "FANZA",
      service: "digital",
      floor: "videoa",
      keyword: "素人",
      sort: "date",
      hits: "100",
      output: "json",
    });
    const res = await fetch(`${API_ENDPOINT}?${search.toString()}`, { next: { revalidate: 60 * 60 * 3 } });
    if (!res.ok) return [];
    const json = (await res.json()) as { result?: { items?: RawItem[] } };
    return (json.result?.items ?? [])
      .filter((raw) => {
        const info = (raw.iteminfo as Record<string, unknown> | undefined) ?? {};
        const genres = Array.isArray(info.genre) ? (info.genre as Record<string, unknown>[]) : [];
        return genres.some((g) => str(g.name) === "素人");
      })
      .map(toCheckItem)
      .filter((it) => it.actresses.length > 0)
      .slice(0, limit);
  } catch {
    return [];
  }
}
