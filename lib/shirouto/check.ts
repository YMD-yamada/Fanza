import { buildAffiliateUrl, getAffiliateId } from "@/lib/affiliate";
import { isDugaConfigured, searchDuga } from "@/lib/duga";
import { amateurNickname, cidCandidates, codeKey, normalizeTitle, parseCode, titleKeyword, titlesMatch } from "@/lib/shirouto/code";

/**
 * 素人チェッカー。
 * 「素人もの」の作品について、FANZA が公式に出している出演者名（ItemList の iteminfo.actress）だけを
 * 突き合わせて表示する。顔や画像から人を推測することはしない。
 *
 * 見る場所は3つ:
 *  1. その作品ページ自体の出演者表記
 *  2. 同じ品番の別の売り場（配信版・DVD版など）の出演者表記
 *  3. 同じメーカーで同じ作品名の別ページの出演者表記（FANZA・DUGA）
 *  4. 同じメーカーで、タイトルの呼び名（「ココ（25）」など）が同じ別の作品の出演者表記（候補）
 * 見つけた名前は、FANZA 公式の女優プロフィール（写真・読み）を添えて、本人が見比べられるようにする。
 * 1回の確認で API を叩くのは多くて10回ほど。結果は1日キャッシュ。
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
  makerId?: string;
  imageUrl?: string;
  url: string;
  date?: string;
  seriesId?: string;
  seriesName?: string;
  actresses: Credit[];
};

export type CreditSource = "self" | "same-code" | "same-title" | "duga-title" | "compilation" | "same-nickname";

export type ActressProfile = {
  id: string;
  name: string;
  ruby?: string;
  imageUrl?: string;
  listUrl?: string;
};

export type FoundName = {
  name: string;
  id?: string;
  /** どこで見つけたか（いちばん確かなものから順に） */
  evidence: { kind: CreditSource; item: CheckItem }[];
  /** FANZA 公式の女優プロフィール（見つかったときだけ） */
  profile?: ActressProfile;
};

export type CheckResult =
  | { status: "not-configured" }
  | { status: "error"; message: string }
  | { status: "not-found"; query: string }
  | { status: "choose"; query: string; candidates: CheckItem[] }
  | {
      status: "ok";
      target: CheckItem;
      names: FoundName[];
      related: CheckItem[];
      nickname?: string;
      /** 同じメーカーで同じ呼び名の作品（名前の表記がなくても含む。新しい順、多くて12本） */
      sameNickname?: CheckItem[];
      /** 同じシリーズ・メーカーの総集編・ベスト盤で出演者名があるもの（収録されているかは未確定。多くて6本） */
      compilations?: CheckItem[];
    };

/**
 * 公式情報から言える「どのくらい女優の手がかりがあるか」。
 * 数字の確率は出さない（公式データだけでは根拠のある％が作れないため）。
 */
export type Verdict = "credited" | "likely" | "candidate" | "nickname" | "none";

export function verdictOf(result: Extract<CheckResult, { status: "ok" }>): Verdict {
  const best = result.names[0]?.evidence[0]?.kind;
  if (best === "self" || best === "same-code") return "credited";
  if (best === "same-title" || best === "duga-title") return "likely";
  if (best === "compilation" || best === "same-nickname") return "candidate";
  if ((result.sameNickname?.length ?? 0) > 0) return "nickname";
  return "none";
}

type RawItem = Record<string, unknown>;

type Fetcher = (params: Record<string, string>) => Promise<RawItem[]>;

/** 試験用に差し替えられる外部の問い合わせ（DUGA・女優プロフィール） */
export type Extras = {
  duga?: (keyword: string) => Promise<CheckItem[]>;
  /** id があれば id で、無ければ名前（完全一致）で探す */
  actress?: (key: { id?: string; name: string }) => Promise<ActressProfile | null>;
};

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
  const seriesRaw = Array.isArray(info.series) ? (info.series as Record<string, unknown>[]) : [];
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
    ...(makerRaw[0]?.id != null ? { makerId: String(makerRaw[0].id) } : {}),
    imageUrl: str(image.large) ?? str(image.small) ?? str(image.list),
    url: str(raw.affiliateURL) ?? buildAffiliateUrl(url),
    date: str(raw.date),
    ...(seriesRaw[0]?.id != null ? { seriesId: String(seriesRaw[0].id) } : {}),
    ...(str(seriesRaw[0]?.name) ? { seriesName: str(seriesRaw[0]?.name) } : {}),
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

/** 総集編・ベスト盤らしい作品名か */
export function isCompilation(title: string): boolean {
  return /総集編|ベスト|BEST|コンプリート|全集|傑作選|\d+時間|\d+人|\d+名/i.test(title.normalize("NFKC"));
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
  if (!entry.id && credit.id) entry.id = credit.id;
  if (!entry.evidence.some((e) => itemKey(e.item) === itemKey(item))) {
    entry.evidence.push({ kind, item });
  }
}

const KIND_ORDER: Record<CreditSource, number> = {
  self: 0,
  "same-code": 1,
  "same-title": 2,
  "duga-title": 3,
  compilation: 4,
  "same-nickname": 5,
};

/** 試験用に fetcher を差し替えられる本体 */
export async function checkWith(fetcher: Fetcher, query: string, extras: Extras = {}): Promise<CheckResult> {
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

  // DUGA で同じ作品（同じメーカー・同じ作品名）に出演者が書かれていないか
  if (extras.duga && keyword.length >= 4) {
    try {
      for (const it of await extras.duga(keyword)) {
        const sameMaker = !target.makerName || !it.makerName || target.makerName === it.makerName;
        if (!sameMaker || !titlesMatch(target.title, it.title)) continue;
        seen.set(itemKey(it), it);
        for (const c of it.actresses) addName(names, c, "duga-title", it);
      }
    } catch {
      // DUGA が答えなくても FANZA の結果は出す
    }
  }

  // 同じメーカーで、同じ呼び名（「ココ（25）」の「ココ」）の作品に出演者が書かれていないか（候補）
  const nickname = amateurNickname(target.title);
  const sameNickname: CheckItem[] = [];
  if (nickname && target.makerId) {
    const params = { keyword: nickname, article: "maker", article_id: target.makerId, hits: "50", sort: "date" };
    const [video, amateur] = await Promise.all([
      fetcher({ service: "digital", floor: "videoa", ...params }),
      fetcher({ service: "digital", floor: "videoc", ...params }),
    ]);
    for (const it of [...video, ...amateur].map(toCheckItem)) {
      if (itemKey(it) === itemKey(target)) continue;
      if (amateurNickname(it.title) !== nickname && !it.title.includes(`${nickname}（`)) continue;
      if (codeKey(it.contentId) === codeKey(target.contentId)) continue;
      if (!sameNickname.some((x) => itemKey(x) === itemKey(it))) sameNickname.push(it);
      if (it.actresses.length === 0) continue;
      seen.set(itemKey(it), it);
      for (const c of it.actresses) addName(names, c, "same-nickname", it);
    }
  }

  // 総集編・ベスト盤（同じメーカー／同じシリーズ）。後から女優名付きでまとめ直されていることがある
  const compilations: CheckItem[] = [];
  if (target.makerId || target.seriesId) {
    const head = normalizeTitle(target.title).slice(0, 8);
    const calls: Promise<RawItem[]>[] = [];
    if (target.makerId) {
      for (const kw of ["総集編", "ベスト"]) {
        calls.push(
          fetcher({ service: "digital", floor: "videoa", keyword: kw, article: "maker", article_id: target.makerId, hits: "50", sort: "date" }),
        );
      }
    }
    if (target.seriesId) {
      calls.push(fetcher({ service: "digital", floor: "videoa", article: "series", article_id: target.seriesId, hits: "50", sort: "date" }));
    }
    const settled = await Promise.allSettled(calls);
    const pool = new Map<string, CheckItem>();
    for (const r of settled) {
      if (r.status !== "fulfilled") continue;
      for (const it of r.value.map(toCheckItem)) {
        if (isCompilation(it.title) && it.actresses.length > 0) pool.set(itemKey(it), it);
      }
    }
    for (const it of pool.values()) {
      const t = normalizeTitle(it.title);
      const mentions =
        (nickname && it.title.normalize("NFKC").includes(nickname)) || (head.length >= 6 && t.includes(head));
      if (mentions) {
        seen.set(itemKey(it), it);
        for (const c of it.actresses) addName(names, c, "compilation", it);
      } else if (target.seriesId && it.seriesId === target.seriesId) {
        compilations.push(it);
      }
    }
    compilations.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  }

  for (const n of names) n.evidence.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  names.sort((a, b) => KIND_ORDER[a.evidence[0].kind] - KIND_ORDER[b.evidence[0].kind]);

  // FANZA 公式の女優プロフィール（写真・読み）を添える。多くて5人
  if (extras.actress) {
    await Promise.all(
      names.slice(0, 5).map(async (n) => {
        try {
          const profile = await extras.actress?.({ ...(n.id ? { id: n.id } : {}), name: n.name });
          if (profile) n.profile = profile;
        } catch {
          // プロフィールが取れなくても名前は出す
        }
      }),
    );
  }

  const related = [...seen.values()].filter((it) => itemKey(it) !== itemKey(target));
  sameNickname.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  return {
    status: "ok",
    target,
    names,
    related,
    ...(nickname ? { nickname } : {}),
    ...(sameNickname.length > 0 ? { sameNickname: sameNickname.slice(0, 12) } : {}),
    ...(compilations.length > 0 ? { compilations: compilations.slice(0, 6) } : {}),
  };
}

async function dugaLookup(keyword: string): Promise<CheckItem[]> {
  const res = await searchDuga({ keyword, page: 1 });
  return res.items.map((it) => ({
    contentId: it.id,
    title: it.title,
    floorCode: "duga",
    floorLabel: "DUGA",
    makerName: it.makerNames?.[0],
    imageUrl: it.largeImageUrl ?? it.packageImageUrl,
    url: it.affiliateUrl,
    date: it.releaseDate,
    actresses: it.actressNames.map((name) => ({ name })),
  }));
}

/** FANZA 公式の女優プロフィール（ActressSearch）。1週間キャッシュ */
async function actressProfile(
  apiId: string,
  affiliateId: string,
  key: { id?: string; name: string },
): Promise<ActressProfile | null> {
  const search = new URLSearchParams({ api_id: apiId, affiliate_id: affiliateId, output: "json", hits: "10" });
  if (key.id) search.set("actress_id", key.id);
  else search.set("keyword", key.name);
  const res = await fetch(`https://api.dmm.com/affiliate/v3/ActressSearch?${search.toString()}`, {
    next: { revalidate: 60 * 60 * 24 * 7 },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { result?: { actress?: RawItem[] } };
  // 名前で探したときは、同じ名前の人だけ（似た名前の別人を出さない）
  const a = (json.result?.actress ?? []).find((x) => (key.id ? true : str(x.name) === key.name));
  if (!a) return null;
  const id = String(a.id ?? key.id ?? "");
  const image = (a.imageURL as Record<string, unknown> | undefined) ?? {};
  const list = (a.listURL as Record<string, unknown> | undefined) ?? {};
  const name = str(a.name);
  if (!name) return null;
  const imageUrl = str(image.large) ?? str(image.small);
  const listUrl = str(list.digital);
  const ruby = str(a.ruby);
  return {
    id,
    name,
    ...(ruby ? { ruby } : {}),
    ...(imageUrl ? { imageUrl: imageUrl.replace(/^http:/, "https:") } : {}),
    ...(listUrl ? { listUrl } : {}),
  };
}

export async function checkAmateur(query: string): Promise<CheckResult> {
  const apiId = process.env.DMM_API_ID ?? "";
  const affiliateId = getAffiliateId();
  if (!apiId || !affiliateId) return { status: "not-configured" };
  try {
    return await checkWith(apiFetcher(apiId, affiliateId), query, {
      ...(isDugaConfigured() ? { duga: dugaLookup } : {}),
      actress: (key) => actressProfile(apiId, affiliateId, key),
    });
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
