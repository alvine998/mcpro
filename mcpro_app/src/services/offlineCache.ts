import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppNotification,
  ComplaintTicket,
  DailyFieldReport,
  DefectItem,
  PaymentTermin,
  ProgressMedia,
  PropertyUnit,
  SiteVisitRequest,
  UnitDocument,
  UserRole,
} from '../types/models';
import { API_BASE_URL } from './apiClient';

export interface CachedDatasets {
  units: PropertyUnit[];
  media: ProgressMedia[];
  notifications: AppNotification[];
  dailyReports: DailyFieldReport[];
  defects: DefectItem[];
  documents: UnitDocument[];
  payments: PaymentTermin[];
  tickets: ComplaintTicket[];
  visits: SiteVisitRequest[];
}

export type CacheKey = keyof CachedDatasets;

const ALL_KEYS: CacheKey[] = [
  'units',
  'media',
  'notifications',
  'dailyReports',
  'defects',
  'documents',
  'payments',
  'tickets',
  'visits',
];

const cacheKeyFor = (userId: string, key: CacheKey) =>
  `mcpro:cache:${API_BASE_URL}:${userId}:${key}`;

export function roleCacheKeys(role: UserRole): CacheKey[] {
  const shared: CacheKey[] = ['units', 'media', 'notifications'];
  return role === 'field_supervisor'
    ? [...shared, 'dailyReports', 'defects']
    : [...shared, 'documents', 'payments', 'tickets', 'visits'];
}

export async function readCachedDataset<K extends CacheKey>(
  userId: string,
  key: K,
): Promise<CachedDatasets[K] | null> {
  try {
    const raw = await AsyncStorage.getItem(cacheKeyFor(userId, key));
    return raw ? (JSON.parse(raw) as CachedDatasets[K]) : null;
  } catch {
    return null;
  }
}

export async function writeCachedDataset<K extends CacheKey>(
  userId: string,
  key: K,
  data: CachedDatasets[K],
): Promise<void> {
  try {
    await AsyncStorage.setItem(cacheKeyFor(userId, key), JSON.stringify(data));
  } catch {
    // Ignore storage quota or serialization failures so network state still updates.
  }
}

export async function hydrateUserCache(
  userId: string,
  role: UserRole,
): Promise<Partial<CachedDatasets>> {
  const keys = roleCacheKeys(role);
  try {
    const entries = await Promise.all(
      keys.map(async key => [key, await readCachedDataset(userId, key)] as const),
    );
    const result: Partial<CachedDatasets> = {};
    entries.forEach(([key, value]) => {
      if (value !== null) {
        (result as Record<CacheKey, unknown>)[key] = value;
      }
    });
    return result;
  } catch {
    return {};
  }
}

export async function clearUserCache(userId: string): Promise<void> {
  try {
    await Promise.all(
      ALL_KEYS.map(key => AsyncStorage.removeItem(cacheKeyFor(userId, key))),
    );
  } catch {
    // Ignore cleanup errors on logout.
  }
}
