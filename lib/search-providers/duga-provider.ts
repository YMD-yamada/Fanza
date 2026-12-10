import { getDugaItemById, isDugaConfigured, searchDuga } from "@/lib/duga";
import type { SearchProvider } from "@/lib/search-providers/types";

/** DUGA は動画だけ。FANZA 固有の絞り込み（女優ID・ジャンルID・日付）があるときは出さない。 */
function supportsFilters(filters: { catalog?: string; article?: string; articleId?: string; gteDate?: string; lteDate?: string }) {
  if (filters.catalog && filters.catalog !== "video") return false;
  if (filters.article || filters.articleId) return false;
  if (filters.gteDate || filters.lteDate) return false;
  return true;
}

export const dugaProvider: SearchProvider = {
  id: "duga",
  label: "DUGA",
  mergePriority: 10,
  isEnabled() {
    return isDugaConfigured();
  },
  async search(filters, ctx) {
    if (!supportsFilters(filters)) {
      return { source: "duga", items: [], totalCount: 0, page: filters.page, hasNext: false };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ctx.timeoutMs);
    try {
      const res = await searchDuga(filters, { signal: controller.signal });
      return { source: "duga", ...res };
    } finally {
      clearTimeout(timer);
    }
  },
  async getById(lookup, ctx) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ctx.timeoutMs);
    try {
      return await getDugaItemById(lookup.id, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  },
};
