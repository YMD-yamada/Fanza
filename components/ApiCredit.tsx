import { isDugaConfigured } from "@/lib/duga";
import { isSokmilConfigured } from "@/lib/sokmil";

export function ApiCredit() {
  const showDuga = isDugaConfigured();
  const showSokmil = isSokmilConfigured();
  return (
    <section className="mx-auto w-full max-w-5xl border-t border-neutral-800 px-4 py-5 text-xs text-neutral-400">
      <p className="mb-2">
        このサイトは FANZA Webサービス API{showDuga ? "・DUGA ウェブサービス" : ""}
        {showSokmil ? "・ソクミル アフィリエイト WEBサービス" : ""} を利用しています。
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a href="https://affiliate.dmm.com/api/" target="_blank" rel="noopener noreferrer">
          {/* guideのクレジット表示HTMLをそのまま使用 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="https://p.dmm.co.jp/p/affiliate/web_service/r18_135_17.gif"
            width="135"
            height="17"
            alt="WEB SERVICE BY FANZA"
          />
        </a>
        {showDuga && (
          <a href="https://duga.jp/" target="_blank" rel="noopener noreferrer">
            {/* DUGA 公式のクレジット表示例の画像（https://duga.jp/aff/api.html） */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="https://duga.jp/aff/member/img/api/webservice_88.gif" alt="DUGA ウェブサービス" />
          </a>
        )}
        {showSokmil && (
          <a href="https://www.sokmil.com/" target="_blank" rel="noopener noreferrer" className="underline">
            WEB SERVICE BY SOKMIL
          </a>
        )}
      </div>
      <p className="mt-3">
        出演者チェッカーの写真・動画の文字読み取りには{" "}
        <a href="https://github.com/naptha/tesseract.js" target="_blank" rel="noopener noreferrer" className="underline">
          Tesseract.js
        </a>
        （Apache License 2.0）を使っています。読み取りの部品は jsDelivr から端末に読み込み、写真・動画は送信しません。
      </p>
    </section>
  );
}
