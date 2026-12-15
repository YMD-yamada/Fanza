import type { SearchProvider } from "@/lib/search-providers/types";
import { dugaProvider } from "@/lib/search-providers/duga-provider";
import { fanzaProvider } from "@/lib/search-providers/fanza-provider";
import { sokmilProvider } from "@/lib/search-providers/sokmil-provider";

/**
 * FANZA（DMM ItemList）・DUGA（APEX ウェブサービス）・ソクミル（SOKMIL アフィリエイト WEBサービス）。
 * DUGA は DUGA_APP_ID と DUGA_AGENT_ID、ソクミルは SOKMIL_API_KEY と SOKMIL_AFFILIATE_ID が入っているときだけ使う。
 */
const ALL_PROVIDERS: SearchProvider[] = [fanzaProvider, dugaProvider, sokmilProvider];

export function getRegisteredSourceIds(): string[] {
  return ALL_PROVIDERS.map((p) => p.id);
}

/** True when `source` is a registered provider id. */
export function isProviderSourceId(value: string | null | undefined): boolean {
  return Boolean(value && ALL_PROVIDERS.some((p) => p.id === value));
}

export function getMergePriority(source: string): number {
  const provider = ALL_PROVIDERS.find((p) => p.id === source);
  return provider?.mergePriority ?? 100;
}

export function getEnabledProviders(): SearchProvider[] {
  return ALL_PROVIDERS.filter((provider) => provider.isEnabled());
}

export function getProviderById(id: string | null | undefined): SearchProvider | null {
  if (!id) return null;
  return ALL_PROVIDERS.find((provider) => provider.id === id) ?? null;
}
