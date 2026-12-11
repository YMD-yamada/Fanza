import type { Metadata } from "next";

import { DoujinBrowser } from "@/components/doujin/DoujinBrowser";
import { getDoujinFormats } from "@/lib/dmm-genre";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "同人・ボイス | よるナビ",
  description: "FANZA同人の漫画・CG・ボイス・ゲームを、形式ごとにすぐ探せます（R18）。",
};

export default async function DoujinPage() {
  const formats = await getDoujinFormats();
  return <DoujinBrowser formats={formats} />;
}
