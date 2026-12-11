import { getAffiliateId } from "@/lib/affiliate";

/**
 * FANZA同人の「作品の形式」（漫画・CG・ボイス・ゲーム）を、DMM公式のジャンル一覧から探す。
 * 参照: https://affiliate.dmm.com/api/v3/floorlist.html ・ genresearch.html
 * 見つからない形式はキーワード検索に切り替える。
 */
export type DoujinFormat = {
  key: string;
  label: string;
  genreId?: string;
  keyword?: string;
};

const WANTED: { key: string; label: string; patterns: RegExp[]; keyword: string }[] = [
  { key: "comic", label: "漫画", patterns: [/^コミック$/, /^漫画$/, /^マンガ$/], keyword: "コミック" },
  { key: "cg", label: "CG・イラスト", patterns: [/^CG・イラスト$/, /^CG集$/, /^イラスト$/], keyword: "CG集" },
  { key: "voice", label: "ボイス・ASMR", patterns: [/^ボイス$/, /^音声$/, /^ASMR$/, /^音声作品$/], keyword: "ボイス" },
  { key: "game", label: "ゲーム", patterns: [/^ゲーム$/, /^ロールプレイング$/, /^アドベンチャー$/], keyword: "ゲーム" },
];

type Genre = { genre_id?: string | number; name?: string };

async function dmmGet(path: string, params: Record<string, string>) {
  const qs = new URLSearchParams({
    api_id: process.env.DMM_API_ID ?? "",
    affiliate_id: getAffiliateId(),
    output: "json",
    ...params,
  });
  const res = await fetch(`https://api.dmm.com/affiliate/v3/${path}?${qs.toString()}`, { next: { revalidate: 86400 } });
  if (!res.ok) throw new Error(`${path} failed (${res.status})`);
  return (await res.json()) as Record<string, unknown>;
}

async function findDoujinFloorId(): Promise<string | null> {
  const json = await dmmGet("FloorList", {});
  const sites = ((json.result as Record<string, unknown>)?.site ?? []) as Array<Record<string, unknown>>;
  for (const site of sites) {
    for (const service of (site.service ?? []) as Array<Record<string, unknown>>) {
      for (const floor of (service.floor ?? []) as Array<Record<string, unknown>>) {
        if (floor.code === "digital_doujin") return String(floor.id);
      }
    }
  }
  return null;
}

export async function getDoujinFormats(): Promise<DoujinFormat[]> {
  let genres: Genre[] = [];
  try {
    const floorId = await findDoujinFloorId();
    if (floorId) {
      const json = await dmmGet("GenreSearch", { floor_id: floorId, hits: "500" });
      genres = (((json.result as Record<string, unknown>)?.genre ?? []) as Genre[]).filter((g) => g.name && g.genre_id);
    }
  } catch {
    genres = [];
  }

  return WANTED.map((w) => {
    for (const pattern of w.patterns) {
      const hit = genres.find((g) => pattern.test(String(g.name)));
      if (hit) return { key: w.key, label: w.label, genreId: String(hit.genre_id) };
    }
    return { key: w.key, label: w.label, keyword: w.keyword };
  });
}
