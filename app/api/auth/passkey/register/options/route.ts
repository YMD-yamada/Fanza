import { randomBytes } from "node:crypto";

import { generateRegistrationOptions } from "@simplewebauthn/server";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import {
  SIGNUP_CHALLENGE_KEY,
  challengeExpiresAt,
  clientIpOf,
  getRelyingPartyConfig,
  passkeyAccountName,
} from "@/lib/passkey";
import { isAccountSyncEnabled } from "@/lib/runtimeConfig";
import { saveSignupChallenge } from "@/lib/userStore";

/**
 * はじめての方：メールなしでアカウントを作る準備。
 * 内部用のランダムなIDを作り、それをアカウントのキーにする。
 */
export async function POST(request: NextRequest) {
  if (!isAccountSyncEnabled()) {
    return NextResponse.json({ message: "この環境ではアカウント同期は無効です。" }, { status: 404 });
  }

  try {
    if (await getCurrentUser()) {
      return NextResponse.json({ message: "すでにログインしています。" }, { status: 400 });
    }

    const rp = getRelyingPartyConfig(request);
    const userId = randomBytes(16).toString("hex");
    const name = passkeyAccountName(userId);
    const options = await generateRegistrationOptions({
      rpName: rp.rpName,
      rpID: rp.rpID,
      userName: name,
      userDisplayName: name,
      userID: new TextEncoder().encode(userId),
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "preferred",
      },
      excludeCredentials: [],
    });

    const saved = await saveSignupChallenge(
      {
        challenge: options.challenge,
        type: "registration",
        email: SIGNUP_CHALLENGE_KEY,
        userId,
        expiresAt: challengeExpiresAt(),
      },
      clientIpOf(request),
    );
    if (!saved.ok) {
      return NextResponse.json(
        {
          message:
            saved.reason === "ip_limit"
              ? "短い時間にたくさん作ろうとしたため、いったん止めています。1時間ほどしてからお試しください。"
              : "いま登録が混み合っています。しばらくしてからお試しください。",
        },
        { status: 429 },
      );
    }

    return NextResponse.json({ options });
  } catch (error) {
    console.error("[passkey/register/options]", error);
    return NextResponse.json(
      { message: "パスキー登録の準備に失敗しました。時間をおいてもう一度お試しください。" },
      { status: 500 },
    );
  }
}
