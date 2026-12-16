import Link from "next/link";

import { CompactItemCard } from "@/components/CompactItemCard";
import { Fold } from "@/components/Fold";
import type { CatalogId } from "@/lib/catalogs";
import type { NormalizedItem } from "@/lib/types";

export function BrowseRail({
  title,
  href,
  items,
  catalog,
}: {
  title: string;
  href: string;
  items: NormalizedItem[];
  catalog?: CatalogId;
}) {
  if (items.length === 0) return null;

  return (
    <Fold
      id={`rail-${title}`}
      title={<span className="text-base">{title}</span>}
      meta={
        <Link href={href} className="text-xs text-sky-400 hover:underline">
          すべて見る
        </Link>
      }
    >
      <div className="flex gap-3 overflow-x-auto pb-1">
        {items.slice(0, 8).map((item) => (
          <CompactItemCard key={`${item.source}:${item.id}`} item={item} catalog={catalog} />
        ))}
      </div>
    </Fold>
  );
}
