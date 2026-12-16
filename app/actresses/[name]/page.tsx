import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { TermFavoriteButton } from "@/components/TermFavoriteButton";
import { searchActresses, type Actress } from "@/lib/dmm-actress";
import { searchFanza } from "@/lib/fanza";
import { itemDetailPath } from "@/lib/item-link";
import type { NormalizedItem } from "@/lib/types";
import { getAppearances, type AppearanceProfile } from "@/lib/wiki-appearances";

export const revalidate = 86400;

type Props = { params: Promise<{ name: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await params;
  const n = decodeURIComponent(name);
  return { title: `${n}（女優）`, description: `${n} のプロフィール・テレビや映画の出演歴・作品（R18）。` };
}

const KIND_LABEL: Record<string, string> = {
  late: "深夜番組", variety: "テレビ", drama: "ドラマ", movie: "映画", vcinema: "Vシネマ",
  net: "ネット配信", radio: "ラジオ", stage: "舞台", other: "その他",
};

async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch {
    return fallback;
  }
}

export default async function ActressPage({ params }: Props) {
  const { name: raw } = await params;
  const name = decodeURIComponent(raw).trim().slice(0, 40);

  const [profiles, appearances, works] = await Promise.all([
    safe(searchActresses({ keyword: name }), { actresses: [] as Actress[], total: 0, hasNext: false }),
    safe<AppearanceProfile | null>(getAppearances(name), null),
    safe(searchFanza({ keyword: name, page: 1, sort: "date", catalog: "video" }), { items: [] as NormalizedItem[], totalCount: 0, page: 1, hasNext: false }),
  ]);
  const profile = profiles.actresses.find((a) => a.name === name);
  const own = works.items.filter((i) => i.actressNames.includes(name)).slice(0, 8);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex items-center gap-4">
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-neutral-800">
          {profile?.imageUrl && <Image src={profile.imageUrl} alt={name} fill sizes="96px" className="object-cover object-top" />}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-xl font-bold">{name}</h1>
            <TermFavoriteButton kind="person" name={name} size="sm" />
          </div>
          {profile?.ruby && <p className="text-xs text-neutral-500">{profile.ruby}</p>}
          <p className="text-xs text-neutral-400">
            {[profile?.age ? `${profile.age}歳` : null, profile?.height ? `${profile.height}cm` : null, profile?.cup ? `${profile.cup}カップ` : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <Link href={`/?q=${encodeURIComponent(name)}`} className="rounded-xl bg-pink-600 py-3 text-center text-sm font-semibold text-white">
          🔍 作品をぜんぶ見る
        </Link>
        <Link href="/calendar" className="rounded-xl bg-neutral-800 py-3 text-center text-sm text-neutral-100">
          📅 新作カレンダーへ
        </Link>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-neutral-300">📺 テレビ・映画などの出演</h2>
        {appearances && appearances.sections.length > 0 ? (
          <>
            {appearances.sections.map((s) => (
              <div key={s.heading} className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
                <p className="mb-1 flex items-center gap-2 text-xs font-bold text-neutral-300">
                  <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-pink-300">{KIND_LABEL[s.kind]}</span>
                  {s.heading}
                </p>
                <ul className="flex flex-col gap-0.5 text-sm text-neutral-200">
                  {s.lines.map((line, i) => (
                    <li key={i}>
                      <Link href={`/actresses?tv=${encodeURIComponent(line.replace(/[（(].*$/, "").trim())}`} className="hover:text-pink-300 hover:underline">
                        {line}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="text-[11px] text-neutral-500">
              出典：
              <a href={appearances.url} target="_blank" rel="noopener noreferrer" className="underline">
                Wikipedia「{appearances.pageTitle}」
              </a>
              （CC BY-SA）。番組名を押すと、同じ番組に出た人を探せます。
            </p>
          </>
        ) : (
          <p className="text-sm text-neutral-500">公開されている出演歴は見つかりませんでした。</p>
        )}
      </section>

      {own.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-neutral-300">🎬 最近の作品</h2>
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {own.map((item) => (
              <li key={item.id}>
                <Link href={itemDetailPath(item.id, "video", item.source)} className="relative block aspect-[2/3] overflow-hidden rounded-md bg-neutral-800">
                  {item.packageImageUrl && <Image src={item.packageImageUrl} alt={item.title} fill sizes="90px" className="object-cover" />}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
