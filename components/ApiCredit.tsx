export function ApiCredit() {
  return (
    <section className="mx-auto w-full max-w-5xl border-t border-neutral-800 px-4 py-5 text-xs text-neutral-400">
      <p className="mb-2">このサイトは FANZA Webサービス API を利用しています。</p>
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
      <p className="mt-3">
        素人チェッカーの写真・動画の文字読み取りには{" "}
        <a href="https://github.com/naptha/tesseract.js" target="_blank" rel="noopener noreferrer" className="underline">
          Tesseract.js
        </a>
        （Apache License 2.0）を使っています。読み取りの部品は jsDelivr から端末に読み込み、写真・動画は送信しません。
      </p>
    </section>
  );
}
