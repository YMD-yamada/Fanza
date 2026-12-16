import { NextRequest, NextResponse } from "next/server";

import { searchByAppearance, type AppearanceKind } from "@/lib/wiki-appearances";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  try {
    const data = await searchByAppearance(
      sp.get("q") ?? "",
      (sp.get("kind") ?? "all") as AppearanceKind | "all",
      Number(sp.get("page") ?? "1") || 1,
    );
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
