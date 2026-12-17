/** 本番のアドレス。古いアドレス（LEGACY_HOST）はここへ転送する。 */
export const PRIMARY_HOST = "yorulab-navi.vercel.app";
export const PRIMARY_ORIGIN = `https://${PRIMARY_HOST}`;

/**
 * 以前の本番アドレス。ここで作られたパスキーを使い続けられるよう、
 * 本番ではパスキーの RP ID をこのホストに固定し、/.well-known/webauthn で新アドレスを関連オリジンとして公開する。
 */
export const LEGACY_HOST = "fanza-nine.vercel.app";
