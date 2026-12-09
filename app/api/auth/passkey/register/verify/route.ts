import {
  verifyRegistrationResponse,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { NextRequest, NextResponse } from "next/server";

import { createUserSession, getCurrentUser } from "@/lib/auth";
import {
  getRelyingPartyConfig,
  isChallengeExpired,
  toBase64Url,
  type StoredPasskey,
} from "@/lib/passkey";
import { isAccountSyncEnabled } from "@/lib/runtimeConfig";
import { consumeWebAuthnChallengeByValue, createPasskeyUser } from "@/lib/userStore";

export async function POST(request: NextRequest) {
  if (!isAccountSyncEnabled()) {
    return NextResponse.json({ message: "この環境ではアカウント同期は無効です。" }, { status: 404 });
  }
  if (await getCurrentUser()) {
    return NextResponse.json({ message: "すでにログインしています。" }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as {
    challenge?: unknown;
    response?: RegistrationResponseJSON;
  } | null;
  const challengeValue = typeof body?.challenge === "string" ? body.challenge : "";
  if (!challengeValue || !body?.response) {
    return NextResponse.json({ message: "登録情報が不正です。" }, { status: 400 });
  }

  // チャレンジはサーバーが作ってランダムなので、値で探して1回だけ使う
  const challenge = await consumeWebAuthnChallengeByValue(challengeValue, "registration");
  if (!challenge || isChallengeExpired(challenge.expiresAt) || !challenge.userId) {
    return NextResponse.json({ message: "登録セッションが期限切れです。もう一度お試しください。" }, { status: 400 });
  }

  const rp = getRelyingPartyConfig(request);
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: body.response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: rp.origins,
      expectedRPID: rp.rpID,
      requireUserVerification: false,
    });
  } catch (error) {
    console.error("[passkey/register/verify]", error);
    return NextResponse.json(
      { message: "パスキーを作れませんでした。もう一度お試しください。" },
      { status: 400 },
    );
  }

  if (!verification.verified || !verification.registrationInfo) {
    return NextResponse.json({ message: "パスキーの検証に失敗しました。" }, { status: 400 });
  }

  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  const passkey: StoredPasskey = {
    credentialId: credential.id,
    publicKey: toBase64Url(credential.publicKey),
    counter: credential.counter,
    transports: credential.transports,
    deviceType: credentialDeviceType,
    backedUp: credentialBackedUp,
    createdAt: new Date().toISOString(),
  };

  const created = await createPasskeyUser({
    id: challenge.userId,
    passkey,
  });
  if (!created.ok) {
    return NextResponse.json(
      { message: "このパスキーは登録済みです。「パスキーでログイン」を押してください。" },
      { status: 409 },
    );
  }

  await createUserSession(created.user.id);
  return NextResponse.json({
    ok: true,
    user: created.user,
    message: "パスキーでアカウントを作成しました。",
  });
}
