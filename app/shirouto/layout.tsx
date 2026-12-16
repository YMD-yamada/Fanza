import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "出演者チェッカー（素人もの・出演者名さがし）",
  description:
    "素人ものの作品に、FANZAが公式に出している出演者名があるかを調べます。同じ作品の配信版・DVD版などの表記も突き合わせます。",
  alternates: { canonical: "/shirouto" },
};

export default function ShiroutoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
