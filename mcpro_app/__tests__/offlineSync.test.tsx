import AsyncStorage from '@react-native-async-storage/async-storage';
import { AxiosError } from 'axios';
import React from 'react';
import { AppState } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { AppProvider, useAppContext } from '../src/context/AppContext';
import { INITIAL_UNITS, MOCK_USERS } from '../src/data/mockData';
import { API_BASE_URL, apiClient, response } from '../src/services/apiClient';
import { buildTrackerService } from '../src/services/buildTrackerService';
import { restoreSession } from '../src/services/mobileSession';
import { setQueueActor, setQueuePaused } from '../src/services/offlineQueue';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));
jest.mock('../src/services/mobileSession', () => ({
  restoreSession: jest.fn(),
}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');

const { act, create } = ReactTestRenderer;
const field = MOCK_USERS.field_supervisor;
const offlineKey = `mcpro:offline:${API_BASE_URL}:${field.id}`;
const unit = INITIAL_UNITS[0];
const storage = new Map<string, string>();
const initialAppState = AppState.currentState;
let provider: ReactTestRenderer.ReactTestRenderer;
let context: ReturnType<typeof useAppContext>;

function Probe() {
  context = useAppContext();
  return null;
}

async function mount() {
  await act(async () => {
    provider = create(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  AppState.currentState = 'active';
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
  jest.mocked(restoreSession).mockResolvedValue({
    user: field,
    token: 'test-session',
    expiresAt: Date.now() + 60000,
  });
  for (const method of [
    'fetchMedia',
    'fetchNotifications',
    'fetchDailyReports',
    'fetchDefects',
    'fetchDocuments',
    'fetchPayments',
    'fetchTickets',
    'fetchVisits',
  ] as const) {
    jest.spyOn(buildTrackerService, method).mockResolvedValue(response([]));
  }
  jest
    .spyOn(buildTrackerService, 'fetchUnits')
    .mockResolvedValue(response([unit]));
});

afterEach(async () => {
  await act(async () => provider?.unmount());
  AppState.currentState = initialAppState;
  setQueueActor(null);
  setQueuePaused(false);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('reads cached units offline, survives restart and retries the same change automatically', async () => {
  storage.set(offlineKey, 'true');
  storage.set(
    `mcpro:cache:${API_BASE_URL}:${field.id}:units`,
    JSON.stringify([unit]),
  );
  const post = jest
    .spyOn(apiClient, 'post')
    .mockRejectedValueOnce(new AxiosError('Connection lost', 'ERR_NETWORK'))
    .mockResolvedValueOnce({ data: { data: [{ status: 'synced' }] } });

  await mount();
  expect(context.isOfflineMode).toBe(true);
  expect(context.units).toEqual([unit]);
  expect(buildTrackerService.fetchUnits).not.toHaveBeenCalled();
  await act(async () => {
    expect(
      await context.updateMilestoneProgress({
        unitId: unit.id,
        milestoneId: unit.milestones[0].id,
        subItemIdsCompleted: [],
        progressPercent: 20,
        notes: 'Offline progress',
        updateDate: '2026-12-18',
      }),
    ).toBe(true);
  });
  const [initial] = context.offlineQueue;
  expect(initial.status).toBe('queued');
  expect(post).not.toHaveBeenCalled();

  await act(async () => provider.unmount());
  await mount();
  expect(context.offlineQueue[0].id).toBe(initial.id);

  await act(async () => context.toggleOfflineMode());
  expect(context.isOfflineMode).toBe(false);
  expect(post).toHaveBeenCalledTimes(1);
  expect(context.pendingSyncCount).toBe(1);

  await act(async () => {
    await jest.advanceTimersByTimeAsync(5000);
  });
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[0]).toEqual(post.mock.calls[1]);
  expect(context.pendingSyncCount).toBe(0);
  expect(context.offlineQueue[0].status).toBe('synced');
});

test('a field account offline preference never blocks buyer API reads', async () => {
  storage.set(offlineKey, 'true');
  storage.set('@midland_build_tracker_offline_mode', 'true');
  jest.mocked(restoreSession).mockResolvedValue({
    user: MOCK_USERS.buyer,
    token: 'test-session',
    expiresAt: Date.now() + 60000,
  });
  await mount();
  expect(context.isOfflineMode).toBe(false);
  expect(buildTrackerService.fetchUnits).toHaveBeenCalledWith('buyer');
  expect(context.units).toEqual([unit]);
});
