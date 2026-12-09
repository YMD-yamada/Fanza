import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import {
  DISCOVERABLE_CHALLENGE_KEY,
  challengeExpiresAt,
  getRelyingPartyConfig,
} from "@/lib/passkey";
import { isAccountSyncEnabled } from "@/lib/runtimeConfig";
import { saveWebAuthnChallenge } from "@/lib/userStore";

/** メール入力なし。端末に保存されたパスキーを選ぶだけでログインする。 */
export async function POST(request: NextRequest) {
  if (!isAccountSyncEnabled()) {
    return NextResponse.json({ message: "この環境ではアカウント同期は無効です。" }, { status: 404 });
  }
  if (await getCurrentUser()) {
    return NextResponse.json({ message: "すでにログインしています。" }, { status: 400 });
  }

  const rp = getRelyingPartyConfig(request);
  const options = await generateAuthenticationOptions({
    rpID: rp.rpID,
    userVerification: "preferred",
    allowCredentials: [],
  });
  await saveWebAuthnChallenge({
    challenge: options.challenge,
    type: "authentication",
    email: DISCOVERABLE_CHALLENGE_KEY,
    userId: "",
    expiresAt: challengeExpiresAt(),
  });
  return NextResponse.json({ options, mode: "discoverable" });
}
