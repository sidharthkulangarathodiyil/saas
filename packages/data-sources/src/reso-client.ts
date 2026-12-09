/**
 * RESO Web API client (OData) for incremental IDX/VOW sync.
 *
 * Pulls records modified since the last successful sync, follows
 * @odata.nextLink paging, maps them with @keyline/core's mapResoRecord and
 * hands each page to a sink (database upsert). Credentials, endpoint and
 * resource names come from your board/vendor; check their $metadata.
 */

import { mapResoRecord, type Feed, type ListingRecord, type ResoRecord } from '@keyline/core';

export interface HttpResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}
export type FetchFn = (url: string, init: { headers: Record<string, string> }) => Promise<HttpResponse>;

export interface ResoClientConfig {
  feed: Feed;
  baseUrl: string;              // e.g. https://<vendor>/odata
  resource: string;             // usually "Property"
  getAccessToken: () => Promise<string>;
  fetchFn: FetchFn;
  pageSize?: number;
  maxRetries?: number;
  select?: string[];
}

export interface SyncResult {
  fetched: number;
  mapped: number;
  skipped: number;
  highWatermark: string | null;
}

interface ODataPage {
  value: ResoRecord[];
  '@odata.nextLink'?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getWithRetry(cfg: ResoClientConfig, url: string): Promise<ODataPage> {
  const retries = cfg.maxRetries ?? 4;
  for (let attempt = 0; ; attempt++) {
    const token = await cfg.getAccessToken();
    const res = await cfg.fetchFn(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
    if (res.ok) return (await res.json()) as ODataPage;
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= retries) throw new Error(`RESO request failed: ${res.status} ${url}`);
    await sleep(500 * 2 ** attempt);
  }
}

export function buildInitialUrl(cfg: ResoClientConfig, modifiedSince: string | null): string {
  const params = new URLSearchParams();
  if (modifiedSince) params.set('$filter', `ModificationTimestamp gt ${modifiedSince}`);
  params.set('$orderby', 'ModificationTimestamp asc');
  params.set('$top', String(cfg.pageSize ?? 200));
  if (cfg.select?.length) params.set('$select', cfg.select.join(','));
  return `${cfg.baseUrl.replace(/\/$/, '')}/${cfg.resource}?${params.toString()}`;
}

export async function syncIncremental(
  cfg: ResoClientConfig,
  modifiedSince: string | null,
  sink: (page: ListingRecord[]) => Promise<void>,
): Promise<SyncResult> {
  let url: string | undefined = buildInitialUrl(cfg, modifiedSince);
  const result: SyncResult = { fetched: 0, mapped: 0, skipped: 0, highWatermark: modifiedSince };

  while (url) {
    const page = await getWithRetry(cfg, url);
    result.fetched += page.value.length;
    const mapped: ListingRecord[] = [];
    for (const rec of page.value) {
      const m = mapResoRecord(rec, cfg.feed);
      if (m) mapped.push(m);
      else result.skipped += 1;
      if (rec.ModificationTimestamp && (!result.highWatermark || rec.ModificationTimestamp > result.highWatermark)) {
        result.highWatermark = rec.ModificationTimestamp;
      }
    }
    if (mapped.length) await sink(mapped);
    result.mapped += mapped.length;
    url = page['@odata.nextLink'];
  }
  return result;
}
