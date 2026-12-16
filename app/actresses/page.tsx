import type { Metadata } from "next";

import { ActressBrowser } from "@/components/actresses/ActressBrowser";

export const metadata: Metadata = {
  title: "女優図鑑",
  description: "DMM公式の女優データと、テレビ・映画の出演歴から女優を探せます（R18）。",
};

type Props = { searchParams: Promise<{ tv?: string }> };

export default async function ActressesPage({ searchParams }: Props) {
  const { tv } = await searchParams;
  return <ActressBrowser initialTv={tv?.slice(0, 60)} />;
}
