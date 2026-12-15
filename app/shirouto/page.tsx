import Image from "next/image";
import Link from "next/link";

import {
  checkAmateur,
  recentCreditedAmateur,
  type CheckItem,
  type CheckResult,
  type CreditSource,
  type FoundName,
} from "@/lib/shirouto/check";

export const revalidate = 10800;

type Props = { searchParams: Promise<{ q?: string }> };

const KIND_LABEL: Record<CreditSource, string> = {
  self: "この作品のページに表記",
  "same-code": "同じ品番の別ページに表記",
  "same-title": "同じメーカー・同じ作品名の別ページに表記",
};

function ItemRow({ item, note }: { item: CheckItem; note?: string }) {
  return (
    <a
      href={item.url}
      target="_blank"
      rel="sponsored noopener noreferrer"
      className="flex gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-2 transition-colors hover:border-pink-600"
    >
      <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-md bg-neutral-800">
        {item.imageUrl ? (
          <Image src={item.imageUrl} alt="" fill sizes="112px" className="object-cover" />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="line-clamp-2 text-xs leading-snug text-neutral-200">{item.title}</p>
        <p className="text-[11px] text-neutral-500">
          {item.floorLabel}
          {item.makerName ? ` · ${item.makerName}` : ""}
          {item.contentId ? ` · ${item.contentId}` : ""}
        </p>
        {note ? <p className="text-[11px] text-neutral-400">{note}</p> : null}
        <span className="mt-auto text-[11px] text-pink-400">広告 · FANZAで見る</span>
      </div>
    </a>
  );
}

function NameCard({ found }: { found: FoundName }) {
  const best = found.evidence[0];
  return (
    <li className="rounded-xl border border-pink-500/40 bg-pink-500/10 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link href={`/?q=${encodeURIComponent(found.name)}`} className="text-lg font-bold text-pink-200 hover:underline">
          {found.name}
        </Link>
        <span className="text-xs text-pink-300">{KIND_LABEL[best.kind]}</span>
      </div>
      <p className="mt-1 text-[11px] text-neutral-400">
        根拠: {found.evidence.map((e) => `${e.item.floorLabel}「${e.item.contentId}」`).join("、")}
      </p>
    </li>
  );
}

function Result({ result }: { result: CheckResult }) {
  switch (result.status) {
    case "not-configured":
      return <p className="text-sm text-neutral-400">いまは調べられません（設定の準備中です）。</p>;
    case "error":
      return <p className="text-sm text-red-300">FANZAへの問い合わせに失敗しました。少し待ってからもう一度どうぞ。</p>;
    case "not-found":
      return (
        <p className="text-sm text-neutral-300">
          「{result.query}」に当たる作品が見つかりませんでした。FANZAの作品ページのURLか品番（例: abc00123）で試してください。
        </p>
      );
    case "choose":
      return (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-neutral-300">候補が見つかりました。調べたい作品を選んでください。</p>
          {result.candidates.map((it) => (
            <Link
              key={`${it.floorCode}:${it.contentId}`}
              href={`/shirouto?q=${encodeURIComponent(it.contentId)}`}
              className="rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs text-neutral-200 hover:border-pink-600"
            >
              <span className="line-clamp-1">{it.title}</span>
              <span className="text-[11px] text-neutral-500">
                {it.floorLabel} · {it.contentId}
                {it.actresses.length > 0 ? ` · 出演: ${it.actresses.map((a) => a.name).join("、")}` : ""}
              </span>
            </Link>
          ))}
        </div>
      );
    case "ok":
      return (
        <div className="flex flex-col gap-4">
          <ItemRow item={result.target} />
          {result.names.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-neutral-200">見つかった出演者名（{result.names.length}人）</h2>
              <ul className="flex flex-col gap-2">
                {result.names.map((n) => (
                  <NameCard key={n.name} found={n} />
                ))}
              </ul>
            </section>
          ) : (
            <section className="rounded-xl border border-neutral-800 bg-neutral-900 p-3 text-sm text-neutral-300">
              公式の出演者名は見つかりませんでした。FANZAのどの売り場にも名前が出ていない作品です。
            </section>
          )}
          {result.related.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-neutral-300">突き合わせた別のページ</h2>
              {result.related.map((it) => (
                <ItemRow
                  key={`${it.floorCode}:${it.contentId}`}
                  item={it}
                  note={it.actresses.length > 0 ? `出演: ${it.actresses.map((a) => a.name).join("、")}` : "出演者の表記なし"}
                />
              ))}
            </section>
          ) : null}
        </div>
      );
  }
}

export default async function ShiroutoPage({ searchParams }: Props) {
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 200);
  const result = query ? await checkAmateur(query) : null;
  const recent = query ? [] : await recentCreditedAmateur();

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h1 className="text-xl font-bold">素人チェッカー</h1>
        <p className="text-sm text-neutral-400">
          素人ものの作品に、公式の出演者名が出ていないかを調べます。同じ作品の配信版・DVD版などの表記も突き合わせます。
        </p>
      </section>

      <form action="/shirouto" method="get" className="flex gap-2">
        <input
          name="q"
          defaultValue={query}
          maxLength={200}
          placeholder="FANZAのURL・品番・作品名"
          className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-pink-500 focus:outline-none"
        />
        <button type="submit" className="rounded-xl bg-pink-600 px-4 py-2 text-sm font-semibold text-white hover:bg-pink-500">
          調べる
        </button>
      </form>

      {result ? <Result result={result} /> : null}

      {!query && recent.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-neutral-300">「素人」ジャンルで出演者名が出ている新作</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {recent.map((it) => (
              <ItemRow
                key={`${it.floorCode}:${it.contentId}`}
                item={it}
                note={`出演: ${it.actresses.map((a) => a.name).join("、")}`}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 text-xs leading-relaxed text-neutral-400">
        <h2 className="mb-1 text-sm font-semibold text-neutral-300">しくみ</h2>
        <p>
          FANZAが公開している作品情報（公式API）の「出演者」欄だけを見ています。その作品のページ、同じ品番の別の売り場、
          同じメーカー・同じ作品名の別ページの順に確かめ、どこで見つけたかを一緒に表示します。
        </p>
        <p className="mt-1">
          顔や画像から人を推測することはしません。公式に名前が出ていない作品は「見つかりませんでした」と表示します。
        </p>
      </section>
    </div>
  );
}
