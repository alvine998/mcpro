import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearUserCache,
  hydrateUserCache,
  readCachedDataset,
  writeCachedDataset,
} from '../src/services/offlineCache';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

describe('offlineCache', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    jest
      .mocked(AsyncStorage.getItem)
      .mockImplementation(async key => storage.get(key) ?? null);
    jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => {
      storage.set(key, value);
    });
    jest.mocked(AsyncStorage.removeItem).mockImplementation(async key => {
      storage.delete(key);
    });
  });

  it('persists and hydrates datasets for buyer and field supervisor roles', async () => {
    await writeCachedDataset('user-1', 'units', [{ id: 'u1', code: 'A-01' }] as never);
    await writeCachedDataset('user-1', 'payments', [{ id: 'p1' }] as never);

    const single = await readCachedDataset('user-1', 'units');
    expect(single).toEqual([{ id: 'u1', code: 'A-01' }]);

    const buyerHydrated = await hydrateUserCache('user-1', 'buyer');
    expect(buyerHydrated.units).toEqual([{ id: 'u1', code: 'A-01' }]);
    expect(buyerHydrated.payments).toEqual([{ id: 'p1' }]);

    await clearUserCache('user-1');
    const afterClear = await hydrateUserCache('user-1', 'buyer');
    expect(afterClear).toEqual({});
  });

  it('ignores corrupted cache entries without throwing', async () => {
    await writeCachedDataset('user-2', 'media', [{ id: 'm1' }] as never);
    const unitsKey = Array.from(storage.keys())[0].replace(':media', ':units');
    storage.set(unitsKey, '{invalid-json');

    const hydrated = await hydrateUserCache('user-2', 'field_supervisor');
    expect(hydrated.media).toEqual([{ id: 'm1' }]);
    expect(hydrated.units).toBeUndefined();
  });
});
