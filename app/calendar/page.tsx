import type { Metadata } from "next";

import { CalendarView } from "@/components/calendar/CalendarView";

export const metadata: Metadata = {
  title: "新作カレンダー | よるナビ",
  description: "お気に入りの女優・キーワードの新作を、発売日順にまとめて見られます（R18）。",
};

export default function CalendarPage() {
  return <CalendarView />;
}
