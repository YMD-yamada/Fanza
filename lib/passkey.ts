import { LEGACY_HOST, PRIMARY_HOST } from "@/lib/site-hosts";
import type { AuthenticatorTransportFuture } from "@simplewebauthn/server";

export type StoredPasskey = {
  credentialId: string;
  publicKey: string;
  counter: number;
  transports?: AuthenticatorTransportFuture[];
  deviceType?: string;
  backedUp?: boolean;
  createdAt: string;
};

export type WebAuthnChallengeRecord = {
  challenge: string;
  type: "registration" | "authentication";
  email: string;
  userId: string;
  expiresAt: string;
};

export type RelyingPartyConfig = {
  rpID: string;
  rpName: string;
  origin: string;
  /** Origins accepted during verification (aliases / configured site URL). */
  origins: string[];
};

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function originFromHost(host: string, protoHint?: string | null): string {
  const proto =
    protoHint?.split(",")[0]?.trim() ||
    (host.includes("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Prefer the request Host so browser origin and RP ID always match the URL the user opened.
 * Also accept NEXT_PUBLIC_SITE_URL as an alternate allowed origin during verification.
 */
export function getRelyingPartyConfig(request: Request): RelyingPartyConfig {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = request.headers.get("host");
  const host = forwardedHost || hostHeader || new URL(request.url).host;
  const proto = request.headers.get("x-forwarded-proto");
  const requestOrigin = originFromHost(host, proto);

  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const configuredOrigin =
    configured && configured.length > 0 ? new URL(configured).origin : null;

  const origins = Array.from(
    new Set([requestOrigin, configuredOrigin].filter((value): value is string => Boolean(value))),
  );

  const hostname = new URL(requestOrigin).hostname;
  // 本番の新アドレスでは、旧アドレスで作ったパスキーを使えるよう RP ID を旧ホストに固定する（Related Origin Requests）。
  const rpID = hostname === PRIMARY_HOST ? LEGACY_HOST : hostname;

  return {
    rpID,
    rpName: "よるナビ",
    origin: requestOrigin,
    origins,
  };
}

export function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(value, "base64url");
  const copy = new Uint8Array(buf.length);
  copy.set(buf);
  return copy;
}

export function challengeExpiresAt(now = Date.now()): string {
  return new Date(now + CHALLENGE_TTL_MS).toISOString();
}

export function isChallengeExpired(expiresAt: string, now = Date.now()): boolean {
  return new Date(expiresAt).getTime() <= now;
}

export { isValidEmail } from "@/lib/authShared";

/** 登録の一時チャレンジを置く場所の名前（メールの代わり） */
export const SIGNUP_CHALLENGE_KEY = "__signup__";
export const DISCOVERABLE_CHALLENGE_KEY = "__discoverable__";

/** ログイン中の人がパスキーを足すときのチャレンジの置き場所（アカウントごと） */
export function accountChallengeKey(userId: string): string {
  return `user:${userId}`;
}

/**
 * パスワード管理（Google パスワードマネージャー・iCloud キーチェーン）に出る名前。
 * メールは預からないので固定の名前＋内部IDの先頭4文字（複数作ったときの見分け用）。
 */
export function passkeyAccountName(userId: string): string {
  return `10円ベル（${userId.slice(0, 4)}）`;
}

/** 回数制限用。Vercel では x-forwarded-for の先頭が利用者の IP。 */
export function clientIpOf(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local"
  );
}
