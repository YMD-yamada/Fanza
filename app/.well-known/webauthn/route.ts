import { PRIMARY_ORIGIN } from "@/lib/site-hosts";

/** WebAuthn Related Origin Requests: 旧アドレスの RP ID のパスキーを新アドレスでも使えるようにする */
export function GET() {
  return Response.json(
    { origins: [PRIMARY_ORIGIN] },
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
