/**
 * Maps RESO Data Dictionary records (as served by RESO Web API feeds) to
 * Keyline's listing model. Field names follow the RESO Data Dictionary; check
 * your board's metadata ($metadata) for local fields and adjust the mapping.
 */

import type { Feed } from './policy.js';

export type ListingStatus =
  | 'active' | 'pending' | 'sold' | 'expired' | 'terminated' | 'withdrawn' | 'other';

export interface ResoRecord {
  ListingKey?: string;
  StandardStatus?: string;
  MlsStatus?: string;
  ListPrice?: number;
  ClosePrice?: number;
  CloseDate?: string;              // closing date when provided
  PurchaseContractDate?: string;   // date the deal became firm (if provided)
  ListingContractDate?: string;
  ExpirationDate?: string;
  OffMarketDate?: string;
  ModificationTimestamp?: string;
  UnparsedAddress?: string;
  StreetNumber?: string;
  StreetName?: string;
  StreetSuffix?: string;
  StreetDirSuffix?: string;
  UnitNumber?: string;
  City?: string;
  StateOrProvince?: string;
  PostalCode?: string;
  PropertySubType?: string;
  PropertyType?: string;
  TransactionType?: string;
  BedroomsTotal?: number;
  BathroomsTotalInteger?: number;
  LivingArea?: number;
  Latitude?: number;
  Longitude?: number;
  ListOfficeName?: string;
  [key: string]: unknown;
}

export interface ListingRecord {
  feed: Feed;
  /** Sale or lease. For leases, listPrice/soldPrice are monthly rent. */
  transactionType: 'sale' | 'lease';
  listingKey: string;
  status: ListingStatus;
  listPrice: number | null;
  soldPrice: number | null;
  /** Best available closing date and how it was obtained. */
  closingDate: string | null;
  closingDateSource: 'close_date' | 'firm_date_plus_offset' | null;
  listDate: string | null;
  offMarketDate: string | null;
  address: {
    streetNumber: string; streetName: string; unit: string | null;
    city: string; province: string; postalCode: string; unparsed: string | null;
  };
  propertyType: 'detached' | 'semi' | 'town' | 'condo_apt' | 'other';
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  latitude: number | null;
  longitude: number | null;
  listingBrokerage: string | null;
  modifiedAt: string | null;
}

const STATUS_MAP: Record<string, ListingStatus> = {
  'active': 'active', 'active under contract': 'pending', 'pending': 'pending', 'coming soon': 'other',
  'closed': 'sold', 'sold': 'sold', 'expired': 'expired', 'canceled': 'terminated', 'cancelled': 'terminated',
  'terminated': 'terminated', 'withdrawn': 'withdrawn', 'hold': 'withdrawn', 'suspended': 'withdrawn',
};

export function mapStatus(standard?: string, local?: string): ListingStatus {
  const key = (standard ?? local ?? '').trim().toLowerCase();
  return STATUS_MAP[key] ?? 'other';
}

export function mapPropertyType(subType?: string): ListingRecord['propertyType'] {
  const s = (subType ?? '').toLowerCase();
  if (/condo|apartment|co-?op/.test(s)) return 'condo_apt';
  if (/semi/.test(s)) return 'semi';
  if (/town|row|attached/.test(s)) return 'town';
  if (/detached|single family|house/.test(s)) return 'detached';
  return 'other';
}

const dateOnly = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * @param firmToCloseDays used only when the feed has a firm date but no closing
 *   date. Closings commonly follow the firm date by 30-90 days; 60 is a planning
 *   default. Results from this path carry lower confidence downstream.
 */
export function mapResoRecord(r: ResoRecord, feed: Feed, firmToCloseDays = 60): ListingRecord | null {
  if (!r.ListingKey) return null;
  const status = mapStatus(r.StandardStatus, r.MlsStatus);
  const close = dateOnly(r.CloseDate);
  const firm = dateOnly(r.PurchaseContractDate);
  const closingDate = status === 'sold' ? close ?? (firm ? addDaysISO(firm, firmToCloseDays) : null) : null;

  const isLease = /lease|rent/i.test(`${r.TransactionType ?? ''} ${r.PropertyType ?? ''}`);
  return {
    feed,
    transactionType: isLease ? 'lease' : 'sale',
    listingKey: r.ListingKey,
    status,
    listPrice: typeof r.ListPrice === 'number' ? r.ListPrice : null,
    soldPrice: status === 'sold' && typeof r.ClosePrice === 'number' ? r.ClosePrice : null,
    closingDate,
    closingDateSource: closingDate ? (close ? 'close_date' : 'firm_date_plus_offset') : null,
    listDate: dateOnly(r.ListingContractDate),
    offMarketDate: dateOnly(r.OffMarketDate) ?? (status === 'expired' ? dateOnly(r.ExpirationDate) : null),
    address: {
      streetNumber: (r.StreetNumber ?? '').trim(),
      streetName: [r.StreetName, r.StreetSuffix, r.StreetDirSuffix].filter(Boolean).join(' ').trim(),
      unit: r.UnitNumber?.trim() || null,
      city: (r.City ?? '').trim(),
      province: (r.StateOrProvince ?? '').trim(),
      postalCode: (r.PostalCode ?? '').trim().toUpperCase(),
      unparsed: r.UnparsedAddress ?? null,
    },
    propertyType: mapPropertyType(r.PropertySubType),
    beds: typeof r.BedroomsTotal === 'number' ? r.BedroomsTotal : null,
    baths: typeof r.BathroomsTotalInteger === 'number' ? r.BathroomsTotalInteger : null,
    sqft: typeof r.LivingArea === 'number' && r.LivingArea > 0 ? r.LivingArea : null,
    latitude: typeof r.Latitude === 'number' ? r.Latitude : null,
    longitude: typeof r.Longitude === 'number' ? r.Longitude : null,
    listingBrokerage: r.ListOfficeName ?? null,
    modifiedAt: r.ModificationTimestamp ?? null,
  };
}
