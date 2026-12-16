import Link from "next/link";

import { SafeThumbnail } from "@/components/SafeMedia";
import { ShiroutoForm } from "@/components/shirouto/ShiroutoForm";

import {
  checkAmateur,
  recentCreditedAmateur,
  type CheckItem,
  type CheckResult,
  type CreditSource,
  type FoundName,
  type Verdict,
  verdictOf,
} from "@/lib/shirouto/check";
import { splitQueries } from "@/lib/shirouto/extract";

export const revalidate = 10800;

type Props = { searchParams: Promise<{ q?: string }> };

const MAX_QUERIES = 10;

/** 何件かをまとめて調べる。FANZA への問い合わせが一度に増えすぎないよう3件ずつ */
async function checkMany(queries: string[]): Promise<{ query: string; result: CheckResult }[]> {
  const out: { query: string; result: CheckResult }[] = [];
  for (let i = 0; i < queries.length; i += 3) {
    const chunk = queries.slice(i, i + 3);
    const results = await Promise.all(chunk.map((q) => checkAmateur(q)));
    chunk.forEach((q, j) => out.push({ query: q, result: results[j] }));
  }
  return out;
}

function BatchRow({ query, result }: { query: string; result: CheckResult }) {
  const href = `/shirouto?q=${encodeURIComponent(query)}`;
  let body: React.ReactNode;
  if (result.status === "ok") {
    body = (
      <>
        <p className="line-clamp-1 text-xs text-neutral-300">{result.target.title}</p>
        <VerdictBadge verdict={verdictOf(result)} small />
        {result.names.length > 0 ? (
          <p className="text-sm font-bold text-pink-200">
            {result.names.map((n) => n.name).join("、")}
            <span className="ml-2 text-[11px] font-normal text-pink-300">{KIND_LABEL[result.names[0].evidence[0].kind]}</span>
          </p>
        ) : result.sameNickname?.length ? (
          <p className="text-xs text-neutral-300">同じ呼び名の作品 {result.sameNickname.length}本</p>
        ) : null}
      </>
    );
  } else if (result.status === "choose") {
    body = <p className="text-xs text-neutral-400">候補が{result.candidates.length}件あります。押して選んでください</p>;
  } else if (result.status === "not-found") {
    body = <p className="text-xs text-neutral-500">作品が見つかりませんでした</p>;
  } else {
    body = <p className="text-xs text-red-300">調べられませんでした</p>;
  }
  return (
    <Link href={href} className="flex flex-col gap-0.5 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 hover:border-pink-600">
      <span className="truncate text-[11px] text-neutral-500">{query}</span>
      {body}
    </Link>
  );
}

const VERDICT: Record<Verdict, { label: string; note: string; cls: string }> = {
  credited: {
    label: "女優名あり（公式に表記）",
    note: "この作品か同じ品番のページに出演者名が載っています。",
    cls: "border-emerald-600/60 bg-emerald-600/10 text-emerald-200",
  },
  likely: {
    label: "女優名あり（別の売り場に表記）",
    note: "同じ作品の別ページ（DUGA など）に出演者名が載っています。",
    cls: "border-sky-600/60 bg-sky-600/10 text-sky-200",
  },
  candidate: {
    label: "女優の可能性あり（候補）",
    note: "同じメーカーで同じ呼び名の別作品に名前が載っています。写真で見比べて確かめてください。",
    cls: "border-amber-600/60 bg-amber-600/10 text-amber-200",
  },
  nickname: {
    label: "名前は未公表・同じ呼び名の作品あり",
    note: "出演者名はどこにも載っていませんが、同じメーカーに同じ呼び名の作品があります。同じ人の可能性があります。",
    cls: "border-violet-600/60 bg-violet-600/10 text-violet-200",
  },
  none: {
    label: "公式の手がかりなし（素人の可能性が高い）",
    note: "どの売り場にも出演者名がなく、同じ呼び名の作品もありません。",
    cls: "border-neutral-700 bg-neutral-800/60 text-neutral-300",
  },
};

function VerdictBadge({ verdict, small = false }: { verdict: Verdict; small?: boolean }) {
  const v = VERDICT[verdict];
  if (small) {
    return <span className={`w-fit rounded-full border px-2 py-0.5 text-[11px] ${v.cls}`}>{v.label}</span>;
  }
  return (
    <section className={`rounded-xl border px-3 py-2 ${v.cls}`}>
      <p className="text-sm font-bold">{v.label}</p>
      <p className="mt-0.5 text-xs opacity-80">{v.note}</p>
    </section>
  );
}

const KIND_LABEL: Record<CreditSource, string> = {
  self: "この作品のページに表記",
  "same-code": "同じ品番の別ページに表記",
  "same-title": "同じメーカー・同じ作品名の別ページに表記",
  "duga-title": "DUGA の同じ作品に表記",
  compilation: "同じメーカー・シリーズの総集編／ベスト盤に表記（候補）",
  "same-nickname": "同じメーカーで同じ呼び名の作品に表記（候補）",
};

/** どのくらい確かか（いちばん確かな根拠で決める） */
function confidence(kind: CreditSource): { label: string; cls: string } {
  if (kind === "self" || kind === "same-code") return { label: "確実", cls: "bg-emerald-600 text-white" };
  if (kind === "same-title" || kind === "duga-title") return { label: "ほぼ確実", cls: "bg-sky-600 text-white" };
  return { label: "候補", cls: "bg-amber-600 text-white" };
}

function ItemRow({ item, note }: { item: CheckItem; note?: string }) {
  return (
    <a
      href={item.url}
      target="_blank"
      rel="sponsored noopener noreferrer"
      className="flex gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-2 transition-colors hover:border-pink-600"
    >
      <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-md bg-neutral-800">
        {/* プライベートモードのときは作品画像を出さない */}
        <SafeThumbnail src={item.imageUrl} alt={item.title} sizes="112px" className="object-cover" />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="line-clamp-2 text-xs leading-snug text-neutral-200">{item.title}</p>
        <p className="text-[11px] text-neutral-500">
          {item.floorLabel}
          {item.makerName ? ` · ${item.makerName}` : ""}
          {item.contentId ? ` · ${item.contentId}` : ""}
        </p>
        {note ? <p className="text-[11px] text-neutral-400">{note}</p> : null}
        <span className="mt-auto text-[11px] text-pink-400">広告 · {item.floorCode === "duga" ? "DUGA" : "FANZA"}で見る</span>
      </div>
    </a>
  );
}

function NameCard({ found }: { found: FoundName }) {
  const best = found.evidence[0];
  const conf = confidence(best.kind);
  const p = found.profile;
  return (
    <li className="flex gap-3 rounded-xl border border-pink-500/40 bg-pink-500/10 p-3">
      {p?.imageUrl ? (
        <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-lg bg-neutral-800">
          {/* プライベートモードのときは写真を出さない */}
          <SafeThumbnail src={p.imageUrl} alt={found.name} sizes="80px" className="object-cover" />
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${conf.cls}`}>{conf.label}</span>
          <Link href={`/actresses/${encodeURIComponent(found.name)}`} className="text-lg font-bold text-pink-200 hover:underline">
            {found.name}
          </Link>
          {p?.ruby ? <span className="text-[11px] text-neutral-400">{p.ruby}</span> : null}
        </div>
        <p className="text-xs text-pink-300">{KIND_LABEL[best.kind]}</p>
        <p className="text-[11px] text-neutral-400">
          根拠: {found.evidence.map((e) => `${e.item.floorLabel}「${e.item.contentId}」`).join("、")}
        </p>
        <div className="flex flex-wrap gap-3 text-[11px]">
          <Link href={`/?q=${encodeURIComponent(found.name)}`} className="text-sky-300 hover:underline">
            この人の作品をさがす
          </Link>
          {p?.listUrl ? (
            <a href={p.listUrl} target="_blank" rel="sponsored noopener noreferrer" className="text-pink-400 hover:underline">
              広告 · FANZAの出演作一覧
            </a>
          ) : null}
        </div>
      </div>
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
    case "ok": {
      const nickKeys = new Set((result.sameNickname ?? []).map((it) => `${it.floorCode}:${it.contentId}`));
      const relatedOthers = result.related.filter((it) => !nickKeys.has(`${it.floorCode}:${it.contentId}`));
      return (
        <div className="flex flex-col gap-4">
          <ItemRow item={result.target} />
          <VerdictBadge verdict={verdictOf(result)} />
          {result.names.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-neutral-200">見つかった出演者名（{result.names.length}人）</h2>
              <ul className="flex flex-col gap-2">
                {result.names.map((n) => (
                  <NameCard key={n.name} found={n} />
                ))}
              </ul>
            </section>
          ) : null}
          {result.sameNickname?.length ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-neutral-200">
                同じ呼び名「{result.nickname}」の作品（{result.target.makerName ?? "同じメーカー"}・{result.sameNickname.length}本）
              </h2>
              <p className="text-xs text-neutral-500">同じ人の可能性がある作品です。新しい順。</p>
              {result.sameNickname.map((it) => (
                <ItemRow
                  key={`${it.floorCode}:${it.contentId}`}
                  item={it}
                  note={it.actresses.length > 0 ? `出演: ${it.actresses.map((a) => a.name).join("、")}` : "出演者の表記なし"}
                />
              ))}
            </section>
          ) : null}
          {result.compilations?.length ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-neutral-200">
                同じシリーズの総集編・ベスト盤（{result.target.seriesName ?? "同じシリーズ"}・{result.compilations.length}本）
              </h2>
              <p className="text-xs text-neutral-500">
                この作品が収録されているかは公式情報からは分かりません。出演者名と写真を見比べる手がかりにどうぞ。
              </p>
              {result.compilations.map((it) => (
                <ItemRow
                  key={`${it.floorCode}:${it.contentId}`}
                  item={it}
                  note={`出演: ${it.actresses.slice(0, 8).map((a) => a.name).join("、")}${it.actresses.length > 8 ? ` ほか${it.actresses.length - 8}人` : ""}`}
                />
              ))}
            </section>
          ) : null}
          {relatedOthers.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-neutral-300">突き合わせた別のページ</h2>
              {relatedOthers.map((it) => (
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
}

export default async function ShiroutoPage({ searchParams }: Props) {
  const { q = "" } = await searchParams;
  const queries = splitQueries(q.slice(0, 3000), MAX_QUERIES);
  const query = queries[0] ?? "";
  const single = queries.length === 1 ? await checkAmateur(query) : null;
  const batch = queries.length > 1 ? await checkMany(queries) : [];
  const recent = query ? [] : await recentCreditedAmateur();

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h1 className="text-xl font-bold">出演者チェッカー</h1>
        <p className="text-sm text-neutral-400">
          素人ものの作品に、公式の出演者名が出ていないかを調べます。URL・品番を何件かまとめて入れたり、写真・動画から品番を読み取ったりできます。
        </p>
        <Link href="/actresses?tv=" className="mt-2 inline-block text-sm text-pink-300 underline">
          📺 テレビ・映画に出た女優を番組名でさがす →
        </Link>
      </section>

      <ShiroutoForm initial={queries.join("\n")} />

      {single ? <Result result={single} /> : null}
      {batch.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-neutral-200">{batch.length}件の結果</h2>
          {batch.map(({ query: q1, result: r }) => (
            <BatchRow key={q1} query={q1} result={r} />
          ))}
        </section>
      ) : null}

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
          同じメーカー・同じ作品名の別ページ（DUGA も）、同じメーカー・シリーズの総集編やベスト盤の順に確かめます。さらに、タイトルの呼び名（「ココ（25）」など）が
          同じメーカーの別の作品で名前つきで出ていれば「候補」として出します。見つけた名前には FANZA 公式のプロフィール写真を添えるので、
          ご自身で見比べて確かめてください。
        </p>
        <p className="mt-1">
          写真・動画は、この端末の中でファイル名と写っている文字から品番だけを拾います（どこにも送りません）。
          文字の読み取りには Tesseract.js（Apache License 2.0）を使い、読み取りに必要なプログラムと学習データは
          初回に jsDelivr（cdn.jsdelivr.net）から端末へ読み込みます。
          顔や画像から人を推測することはしません。結果は「女優名あり／候補／同じ呼び名の作品あり／公式の手がかりなし（素人の可能性が高い）」の段階で出します。
          公式データだけでは根拠のある％は作れないので、数字の確率は出しません。
        </p>
      </section>
    </div>
  );
}
