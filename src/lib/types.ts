export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
export type PageArgs<P extends Record<string, string> = Record<string, never>> = {
  params: Promise<P>;
  searchParams: SearchParams;
};

/** Liest einen einzelnen Query-Parameter als String. */
export function sp(params: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const v = params[key];
  return Array.isArray(v) ? v[0] : v;
}
