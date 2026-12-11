import type { Metadata } from "next";

import { ActressBrowser } from "@/components/actresses/ActressBrowser";

export const metadata: Metadata = {
  title: "女優図鑑 | よるナビ",
  description: "DMM公式の女優データから、名前・身長・年代・カップで女優を探せます（R18）。",
};

export default function ActressesPage() {
  return <ActressBrowser />;
}
