import { NextRequest, NextResponse } from "next/server";

import { searchActresses } from "@/lib/dmm-actress";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  try {
    const data = await searchActresses({
      keyword: sp.get("q") ?? undefined,
      initial: sp.get("initial") ?? undefined,
      height: sp.get("height") ?? undefined,
      age: sp.get("age") ?? undefined,
      cup: sp.get("cup") ?? undefined,
      sort: sp.get("sort") ?? undefined,
      page: Number(sp.get("page") ?? "1") || 1,
    });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
