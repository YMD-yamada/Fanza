import { getSokmilItemById, isSokmilConfigured, searchSokmil } from "@/lib/sokmil";
import type { SearchProvider } from "@/lib/search-providers/types";

/** ソクミルは動画だけ。FANZA 固有の絞り込み（女優ID・ジャンルID・日付）があるときは出さない。 */
function supportsFilters(filters: { catalog?: string; article?: string; articleId?: string; gteDate?: string; lteDate?: string }) {
  if (filters.catalog && filters.catalog !== "video") return false;
  if (filters.article || filters.articleId) return false;
  if (filters.gteDate || filters.lteDate) return false;
  return true;
}

export const sokmilProvider: SearchProvider = {
  id: "sokmil",
  label: "ソクミル",
  mergePriority: 20,
  isEnabled() {
    return isSokmilConfigured();
  },
  async search(filters, ctx) {
    if (!supportsFilters(filters)) {
      return { source: "sokmil", items: [], totalCount: 0, page: filters.page, hasNext: false };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ctx.timeoutMs);
    try {
      const res = await searchSokmil(filters, { signal: controller.signal });
      return { source: "sokmil", ...res };
    } finally {
      clearTimeout(timer);
    }
  },
  async getById(lookup, ctx) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ctx.timeoutMs);
    try {
      return await getSokmilItemById(lookup.id, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  },
};
