/**
 * 素人チェッカー: ファイル名・写真の文字（OCR）・貼り付けた文章から、品番や FANZA の URL を拾う。
 * 端末の中で動く純粋な関数。AI も外部通信も使わない。
 */

/** 写真・動画のファイル名によく出る、品番ではない英字 */
const NOT_CODES = new Set([
  "img", "dsc", "dscn", "dscf", "pxl", "vid", "mov", "mvimg", "photo", "image", "video", "screenshot",
  "screen", "scan", "line", "wp", "pic", "rec", "record", "clip", "movie", "file", "jpg", "jpeg", "png",
  "mp", "gif", "fhd", "hd", "uhd", "sd", "part", "cd", "disc", "heic", "webp", "copy", "edit", "export", "download", "tiktok", "twitter", "insta",
]);

const URL_RE = /https?:\/\/[^\s"'<>]*dmm\.co\.jp[^\s"'<>]*/gi;
// 例: SIRO-1234 / 300MIUM-123 / ABC 123
const HYPHEN_RE = /(?<![A-Za-z0-9])(\d{0,4}[A-Za-z]{2,10})[-‐－](\d{2,6})(?![0-9])/g;
// 例: ssis00123 / 1sdmu00123 / h_237nacr00456
const CID_RE = /(?<![A-Za-z0-9])((?:h_\d{2,4})?\d{0,4}[A-Za-z]{2,10}\d{3,7}[A-Za-z]?)(?![A-Za-z0-9])/g;

function lettersOf(code: string): string {
  return code.replace(/^h_\d+/i, "").replace(/^\d+/, "").replace(/[\d-].*$/, "").toLowerCase();
}

function looksLikeCode(code: string): boolean {
  const letters = lettersOf(code);
  return letters.length >= 2 && !NOT_CODES.has(letters);
}

/**
 * 文章から品番・URL を順番どおりに拾う（重複なし）。
 * ファイル名の区切り（_ . [ ] など）は空白とみなす。
 */
export function extractCodes(text: string, max = 10): string[] {
  const out: string[] = [];
  const push = (v: string) => {
    if (out.length < max && !out.some((x) => x.toLowerCase() === v.toLowerCase())) out.push(v);
  };

  for (const m of text.matchAll(URL_RE)) {
    if (/[?&/](?:cid|id)=/.test(m[0])) push(m[0]);
  }
  const rest = text
    .replace(URL_RE, " ")
    // h_237nacr… の「_」は残し、それ以外のファイル名の区切りは空白に
    .replace(/(^|[^A-Za-z0-9])h_(\d)/gi, "$1h\u0000$2")
    .replace(/_/g, " ")
    .replace(/\u0000/g, "_")
    .replace(/[.[\]()【】「」]/g, " ")
    // パッケージ画像のファイル名（ssis00123pl.jpg）の末尾 pl/ps/jp を外す
    .replace(/(\d)(?:pl|ps|jp)(?![A-Za-z0-9])/gi, "$1");
  const found: { index: number; value: string }[] = [];
  for (const m of rest.matchAll(HYPHEN_RE)) {
    const value = `${m[1]}-${m[2]}`.toUpperCase();
    if (looksLikeCode(value)) found.push({ index: m.index ?? 0, value });
  }
  for (const m of rest.matchAll(CID_RE)) {
    const value = m[1].toLowerCase();
    // 「SIRO-1234」を拾った場所の一部なら重ねない
    const overlaps = found.some((f) => Math.abs(f.index - (m.index ?? 0)) < 3);
    if (!overlaps && looksLikeCode(value)) found.push({ index: m.index ?? 0, value });
  }
  found.sort((a, b) => a.index - b.index);
  for (const f of found) push(f.value);
  return out;
}

/** フォームの入力（1行に1件）を、調べる単位に分ける。最大 max 件 */
export function splitQueries(input: string, max = 10): string[] {
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return [...new Set(lines)].slice(0, max);
}
