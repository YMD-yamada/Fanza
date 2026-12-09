import { generateRegistrationOptions } from "@simplewebauthn/server";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import {
  accountChallengeKey,
  challengeExpiresAt,
  getRelyingPartyConfig,
  passkeyAccountName,
} from "@/lib/passkey";
import { isAccountSyncEnabled } from "@/lib/runtimeConfig";
import { findStoredUserById, saveWebAuthnChallenge } from "@/lib/userStore";

export async function POST(request: NextRequest) {
  if (!isAccountSyncEnabled()) {
    return NextResponse.json({ message: "この環境ではアカウント同期は無効です。" }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ message: "ログインが必要です。" }, { status: 401 });
  }

  const stored = await findStoredUserById(user.id);
  if (!stored) {
    return NextResponse.json({ message: "ユーザーが見つかりません。" }, { status: 404 });
  }

  const rp = getRelyingPartyConfig(request);
  // 以前メールで登録した人はメールのまま、新しい人は固定の名前
  const name = user.email || passkeyAccountName(user.id);
  const options = await generateRegistrationOptions({
    rpName: rp.rpName,
    rpID: rp.rpID,
    userName: name,
    userDisplayName: name,
    userID: new TextEncoder().encode(user.id),
    attestationType: "none",
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "preferred",
    },
    excludeCredentials: stored.passkeys.map((passkey) => ({
      id: passkey.credentialId,
      transports: passkey.transports,
    })),
  });

  await saveWebAuthnChallenge({
    challenge: options.challenge,
    type: "registration",
    email: accountChallengeKey(user.id),
    userId: user.id,
    expiresAt: challengeExpiresAt(),
  });

  return NextResponse.json({ options });
}
