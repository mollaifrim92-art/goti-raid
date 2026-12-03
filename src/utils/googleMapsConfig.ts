export const GOOGLE_MAPS_API_KEY: string = (
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
).trim();

export const HAS_GOOGLE_MAPS_API_KEY = Boolean(GOOGLE_MAPS_API_KEY);

// Mandatory usage attribution ID for AI Studio environment
export const GMP_ATTRIBUTION_IDS: string[] = ['gmp_mcp_codeassist_v1_aistudio'];

// Map ID required whenever rendering AdvancedMarkerElement
export const GMP_MAP_ID = 'DEMO_MAP_ID';

export const GMP_QUOTA_EVENT = 'gmp-quota-exceeded';

export function triggerGoogleMapsQuotaExceeded(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(GMP_QUOTA_EVENT));
}

export function isGoogleMapsQuotaError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'object') {
    const obj = err as { status?: unknown; code?: unknown; message?: unknown };
    if (obj.status === 429 || obj.code === 429) return true;
    const statusStr = String(obj.status || '').toUpperCase();
    const codeStr = String(obj.code || '').toUpperCase();
    if (
      statusStr === 'RESOURCE_EXHAUSTED' ||
      statusStr === 'OVER_QUERY_LIMIT' ||
      codeStr === 'RESOURCE_EXHAUSTED' ||
      codeStr === 'OVER_QUERY_LIMIT'
    ) {
      return true;
    }
  }
  const text = err instanceof Error ? err.message : String(err);
  return (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceededError') ||
    text.includes('429')
  );
}
