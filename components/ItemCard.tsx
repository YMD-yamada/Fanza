import Link from "next/link";
import { memo } from "react";

import { formatVolume } from "@/lib/browse";
import type { CatalogId } from "@/lib/catalogs";
import { itemDetailPath } from "@/lib/item-link";
import type { NormalizedItem } from "@/lib/types";
import { AffiliateButton } from "@/components/AffiliateButton";
import { FavoriteButton } from "@/components/FavoriteButton";
import { FavoriteGenreChip, FavoriteTermLink } from "@/components/FavoriteTermLink";
import { ItemCardThumbnail } from "@/components/ItemCardThumbnail";

type ItemCardProps = {
  item: NormalizedItem;
  catalog?: CatalogId;
  returnTo?: string;
};

function StarRating({ avg, count }: { avg: number; count?: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <span className="text-yellow-400">{"★".repeat(Math.round(avg))}</span>
      <span className="tabular-nums font-medium text-yellow-300">{avg.toFixed(1)}</span>
      {count != null && <span className="text-neutral-500">({count})</span>}
    </span>
  );
}

export const ItemCard = memo(function ItemCard({ item, catalog, returnTo }: ItemCardProps) {
  const detailPath = itemDetailPath(item.id, catalog, item.source);
  const duration = formatVolume(item.volume);
  const detailHref = returnTo
    ? {
        pathname: detailPath,
        query: { returnTo },
      }
    : detailPath;

  return (
    <article className="group grid gap-3 rounded-xl border border-neutral-800 bg-neutral-900/80 p-3 transition-colors hover:border-neutral-700 sm:gap-4 sm:p-4 md:grid-cols-[140px_1fr]">
      <Link
        href={detailHref}
        className="relative mx-auto h-44 w-32 shrink-0 overflow-hidden rounded-lg border border-neutral-700 sm:h-52 sm:w-36 md:mx-0"
      >
        <ItemCardThumbnail
          src={item.packageImageUrl}
          alt={item.title}
          sizes="(max-width: 640px) 128px, 140px"
          className="object-cover transition-transform group-hover:scale-105"
        />
      </Link>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-start gap-2">
          <Link
            href={detailHref}
            className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-snug hover:text-sky-400 sm:text-[15px]"
          >
            {item.title}
          </Link>
          <FavoriteButton
            id={item.id}
            title={item.title}
            imageUrl={item.packageImageUrl}
            actressNames={item.actressNames}
            catalog={catalog}
            source={item.source}
          />
        </div>
        <div className="flex items-center gap-1">
          <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-neutral-300">
            {item.sourceLabel}
          </span>
        </div>

        {item.actressNames.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {item.actressNames.map((name) => (
              <FavoriteTermLink key={name} kind="person" name={name} catalog={catalog} />
            ))}
          </div>
        )}

        {item.genres.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {item.genres.slice(0, 5).map((g) => (
              <FavoriteGenreChip key={g} name={g} catalog={catalog} />
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-400">
          {item.makerNames?.[0] && <span>{item.makerNames[0]}</span>}
          {duration && <span>{duration}</span>}
          {item.releaseDate && <span>{item.releaseDate.slice(0, 10)}</span>}
          {item.listPrice && <span>{item.listPrice}</span>}
          {item.sampleVideoUrl && <span className="text-amber-300">サンプルあり</span>}
          {item.reviewAverage != null && <StarRating avg={item.reviewAverage} count={item.reviewCount} />}
        </div>

        <div className="mt-auto flex flex-wrap gap-1.5 pt-1 sm:gap-2">
          <Link
            href={detailHref}
            className="rounded-lg border border-neutral-700 px-2.5 py-1.5 text-[11px] font-medium transition-colors hover:bg-neutral-800 sm:px-3 sm:text-xs"
          >
            詳細
          </Link>
          {item.sampleVideoUrl && (
            <Link
              href={item.sampleVideoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-neutral-700 px-2.5 py-1.5 text-[11px] font-medium transition-colors hover:bg-neutral-800 sm:px-3 sm:text-xs"
            >
              サンプル動画
            </Link>
          )}
          <AffiliateButton
            href={item.affiliateUrl}
            itemId={item.id}
            title={item.title}
            sourceLabel={item.sourceLabel}
            className="rounded-lg bg-pink-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-pink-500"
          />
        </div>
      </div>
    </article>
  );
});