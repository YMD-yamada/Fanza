import { getAffiliateId } from "@/lib/affiliate";

/** DMM 公式の女優検索（ActressSearch v3）。参照: https://affiliate.dmm.com/api/v3/actresssearch.html */
const ENDPOINT = "https://api.dmm.com/affiliate/v3/ActressSearch";
const HITS = 60;

export type Actress = {
  id: string;
  name: string;
  ruby?: string;
  imageUrl?: string;
  height?: number;
  bust?: number;
  cup?: string;
  waist?: number;
  hip?: number;
  birthday?: string;
  age?: number;
  prefectures?: string;
  hobby?: string;
};

export type ActressQuery = {
  keyword?: string;
  initial?: string;
  height?: string; // "150-159"
  age?: string; // "20-24"
  cup?: string; // "E-F"
  sort?: string;
  page?: number;
};

const SORTS = new Set(["-id", "name", "-birthday", "birthday", "-height", "height", "-bust"]);

function num(v: unknown): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function ageFrom(birthday?: string): number | undefined {
  if (!birthday || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return undefined;
  const b = new Date(`${birthday}T00:00:00+09:00`);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
  return age > 0 && age < 100 ? age : undefined;
}

function range(value?: string): [number, number] | null {
  const m = value?.match(/^(\d{1,3})-(\d{1,3})$/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2])];
}

/** 年齢の範囲を生年月日の範囲に置き換える */
function birthdayRange(ages: [number, number]): [string, string] {
  const now = new Date();
  const y = now.getFullYear();
  const md = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const oldest = `${y - ages[1] - 1}-${md}`;
  const youngest = `${y - ages[0]}-${md}`;
  return [oldest, youngest];
}

function cupMatch(cup: string | undefined, want: [string, string]): boolean {
  if (!cup) return false;
  const c = cup.toUpperCase();
  return c >= want[0] && c <= want[1];
}

export async function searchActresses(query: ActressQuery): Promise<{ actresses: Actress[]; total: number; hasNext: boolean }> {
  const apiId = process.env.DMM_API_ID ?? "";
  if (!apiId) throw new Error("DMM_API_ID is missing.");
  const page = Math.max(1, query.page ?? 1);
  const params = new URLSearchParams({
    api_id: apiId,
    affiliate_id: getAffiliateId(),
    hits: String(HITS),
    offset: String((page - 1) * HITS + 1),
    sort: query.sort && SORTS.has(query.sort) ? query.sort : "-id",
    output: "json",
  });
  if (query.keyword?.trim()) params.set("keyword", query.keyword.trim().slice(0, 40));
  if (query.initial && /^[ぁ-ん]$/.test(query.initial)) params.set("initial", query.initial);
  const h = range(query.height);
  if (h) {
    params.set("gte_height", String(h[0]));
    params.set("lte_height", String(h[1]));
  }
  const a = range(query.age);
  if (a) {
    const [from, to] = birthdayRange(a);
    params.set("gte_birthday", from);
    params.set("lte_birthday", to);
  }

  const res = await fetch(`${ENDPOINT}?${params.toString()}`, { next: { revalidate: 3600 } });
  if (!res.ok) throw new Error(`ActressSearch failed (${res.status})`);
  const json = (await res.json()) as { result?: { total_count?: number | string; actress?: Record<string, unknown>[] } };
  const list = json.result?.actress ?? [];
  const total = Number(json.result?.total_count ?? 0) || 0;

  let actresses: Actress[] = list.map((r) => {
    const image = (r.imageURL ?? {}) as Record<string, unknown>;
    const birthday = str(r.birthday);
    return {
      id: String(r.id ?? ""),
      name: str(r.name) ?? "",
      ruby: str(r.ruby),
      imageUrl: (str(image.large) ?? str(image.small))?.replace(/^http:\/\//, "https://"),
      height: num(r.height),
      bust: num(r.bust),
      cup: str(r.cup),
      waist: num(r.waist),
      hip: num(r.hip),
      birthday,
      age: ageFrom(birthday),
      prefectures: str(r.prefectures),
      hobby: str(r.hobby),
    };
  }).filter((x) => x.id && x.name);

  // カップは公式の絞り込みが無いので、取れた分の中で絞る
  const cup = query.cup?.match(/^([A-Z])-([A-Z])$/);
  if (cup) actresses = actresses.filter((x) => cupMatch(x.cup, [cup[1], cup[2]]));

  return { actresses, total, hasNext: page * HITS < total };
}
