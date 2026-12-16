/**
 * 素人チェッカー: 入力（FANZAのURL・品番・content_id）から、ItemList の cid 検索に使う候補を作る。
 * 外部通信はしない（試験しやすいように純粋な関数だけ）。
 */

export type ParsedCode = {
  /** 入力から取り出した content_id らしき文字列（小文字） */
  raw: string;
  /** 先頭の数字（例: 1sdmu00123 の "1"）。無ければ "" */
  prefix: string;
  /** 英字部分（例: sdmu） */
  letters: string;
  /** 番号（先頭の0を外したもの。例: "123"） */
  number: string;
  /** 番号のあとの英字（例: 00123a の "a"）。無ければ "" */
  suffix: string;
};

const MAX_INPUT = 300;

/** URL なら cid= / id= の値、そうでなければ入力そのものを返す */
export function extractCidLike(input: string): string {
  const text = input.trim().slice(0, MAX_INPUT);
  const fromQuery = /[?&/](?:cid|id)=([A-Za-z0-9_-]+)/.exec(text);
  if (fromQuery) return fromQuery[1].toLowerCase();
  return text.toLowerCase();
}

/**
 * 「SIRO-1234」「siro01234」「1sdmu00123」「h_237nacr00456」などを分解する。
 * 品番として読めないとき（作品名など）は null。
 */
export function parseCode(input: string): ParsedCode | null {
  const cidLike = extractCidLike(input).replace(/[\s-]+/g, "");
  if (!cidLike || cidLike.length > 40) return null;
  // h_237 のようなレーベル番号の頭は外す
  const body = cidLike.replace(/^h_\d+/, "");
  const m = /^(\d*)([a-z]{2,10})(\d{2,7})([a-z]?)$/.exec(body);
  if (!m) return null;
  const number = String(Number(m[3]));
  return { raw: cidLike, prefix: m[1], letters: m[2], number, suffix: m[4] };
}

/** 同じ作品か比べるための鍵（例: sdmu123）。数字の頭や0埋めの違いを無視する */
export function codeKey(input: string): string | null {
  const p = parseCode(input);
  return p ? `${p.letters}${p.number}${p.suffix}` : null;
}

/**
 * ItemList の cid に渡す候補。配信は「sdmu00123」、DVD は「sdmu123」のように
 * 0埋めや数字の頭が売り場ごとに違うので、よくある形を順に試す。最大 maxCount 件。
 */
export function cidCandidates(parsed: ParsedCode, maxCount = 5): string[] {
  const { raw, prefix, letters, number, suffix } = parsed;
  const pad5 = number.padStart(5, "0");
  const pad3 = number.padStart(3, "0");
  const list = [
    raw,
    `${prefix}${letters}${pad5}${suffix}`,
    `${letters}${pad5}${suffix}`,
    `${prefix}${letters}${pad3}${suffix}`,
    `${letters}${pad3}${suffix}`,
    `${letters}${number}${suffix}`,
  ];
  return [...new Set(list)].slice(0, maxCount);
}

/** 作品名を比べるための形（括弧の宣伝文句・記号・空白を外す） */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFKC")
    .replace(/【[^】]*】|\[[^\]]*\]|（[^）]*）|\([^)]*\)/g, "")
    .replace(/[\s!！?？。、・…～〜♪★☆♥❤「」『』"'.,:;/_-]+/g, "")
    .toLowerCase();
}

/** タイトル検索に渡すキーワード（長すぎると当たらないので短く切る） */
export function titleKeyword(title: string): string {
  const cleaned = title
    .normalize("NFKC")
    .replace(/【[^】]*】|\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 30);
}

/** 2つの作品名が同じ作品を指していそうか（完全一致、または長めの片方がもう片方に含まれる） */
export function titlesMatch(a: string, b: string): boolean {
  const x = normalizeTitle(a);
  const y = normalizeTitle(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 12 && long.includes(short);
}

/** 呼び名として使わない言葉（「素人」「人妻」など） */
const NOT_NICKNAMES = new Set(["素人", "人妻", "熟女", "女子大生", "OL", "ギャル", "美女", "美少女", "奥様", "彼女", "女の子", "本人", "編"]);

/**
 * 素人作品のタイトルから呼び名を取り出す。例: 「… ココ（25）」→「ココ」、「Sちゃん（25）」→ null（1文字の英字は手がかりにならない）
 * 年齢つきの「名前（数字）」を優先し、無ければ「○○ちゃん」。
 */
export function amateurNickname(title: string): string | null {
  const t = title.normalize("NFKC");
  const withAge = [...t.matchAll(/([ぁ-んァ-ヶー一-龠々A-Za-z]{2,8})(?:ちゃん|さん)?\s?\((\d{2})\)/g)];
  const chan = [...t.matchAll(/([ぁ-んァ-ヶー一-龠々]{2,6})ちゃん/g)];
  for (const m of [...withAge, ...chan]) {
    const name = m[1].replace(/(ちゃん|さん)$/, "");
    if (name.length >= 2 && !NOT_NICKNAMES.has(name)) return name;
  }
  return null;
}
