import { NextRequest, NextResponse } from "next/server";

import { searchFanza } from "@/lib/fanza";
import type { NormalizedItem } from "@/lib/types";

const MAX_NAMES = 12;
const PAST_DAYS = 30;

function ymd(date: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(date);
}

export type CalendarItem = NormalizedItem & { matchedBy?: string };

/**
 * 新作カレンダー用。
 * names に女優名やキーワード（| 区切り）があれば、それぞれの最近30日〜これからの作品を集める。
 * 無ければ、全体の「これから発売」を返す。
 */
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("names") ?? "";
  const names = Array.from(
    new Set(
      raw
        .split("|")
        .map((n) => n.trim())
        .filter((n) => n.length > 0 && n.length <= 80),
    ),
  ).slice(0, MAX_NAMES);

  const today = new Date();
  const from = new Date(today.getTime() - PAST_DAYS * 86400_000);

  try {
    if (names.length === 0) {
      // ★が無いときは、全体の「これから発売」を3ページ分（約24作品）
      const pages = await Promise.allSettled(
        [1, 2, 3].map((page) => searchFanza({ keyword: "", page, sort: "date", gteDate: ymd(today), catalog: "video" })),
      );
      const items = pages.flatMap((p) => (p.status === "fulfilled" ? p.value.items : []));
      return NextResponse.json({ items, names: [] });
    }

    const settled = await Promise.allSettled(
      names.map((name) =>
        searchFanza({ keyword: name, page: 1, sort: "date", gteDate: ymd(from), catalog: "video" }).then((res) =>
          res.items
            // キーワードがたまたま説明文に入っているだけの作品は外す
            .filter((item) => item.actressNames.includes(name) || item.title.includes(name) || item.genres.includes(name))
            .map((item): CalendarItem => ({ ...item, matchedBy: name })),
        ),
      ),
    );

    const seen = new Set<string>();
    const items: CalendarItem[] = [];
    for (const result of settled) {
      if (result.status !== "fulfilled") continue;
      for (const item of result.value) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        items.push(item);
      }
    }
    return NextResponse.json({ items, names });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
