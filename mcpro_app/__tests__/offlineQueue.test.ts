import AsyncStorage from '@react-native-async-storage/async-storage';
import { fs } from 'react-native-blob-util';
import { apiClient } from '../src/services/apiClient';
import {
  enqueue,
  readQueue,
  setQueueActor,
  setQueuePaused,
  syncQueue,
} from '../src/services/offlineQueue';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));
jest.mock('react-native-blob-util', () => ({
  fs: {
    dirs: { DocumentDir: '/data' },
    cp: jest.fn().mockResolvedValue(undefined),
    unlink: jest.fn().mockResolvedValue(undefined),
  },
}));

beforeEach(() => {
  const storage = new Map<string, string>();
  jest
    .mocked(AsyncStorage.getItem)
    .mockImplementation(async key => storage.get(key) ?? null);
  jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => {
    storage.set(key, value);
  });
  setQueueActor('supervisor');
  setQueuePaused(false);
});

afterEach(() => {
  jest.restoreAllMocks();
  setQueueActor(null);
  setQueuePaused(false);
});

test('retries a persisted photo association and sends its ID with queued progress', async () => {
  const post = jest.spyOn(apiClient, 'post');
  const unitId = 'a-unit';
  const milestoneId = 'a-stage';
  await enqueue(
    {
      unitId,
      unitCode: 'A-01',
      milestoneId,
      actionType: 'geotag_photo',
      summary: 'Foto tahap',
      payload: { unitId, milestoneId },
      file: {
        uri: 'file:///cache/photo.jpg',
        name: 'photo.jpg',
        type: 'image/jpeg',
      },
    },
    true,
  );
  const [photo] = (await readQueue()).data;
  await enqueue(
    {
      unitId,
      unitCode: 'A-01',
      milestoneId,
      actionType: 'progress_update',
      summary: 'Progres tahap',
      payload: { unitId, milestoneId, attachmentIds: [`local:${photo.id}`] },
    },
    true,
  );
  expect(post).not.toHaveBeenCalled();

  setQueueActor('another-supervisor');
  expect((await readQueue()).data).toEqual([]);
  setQueueActor('supervisor');

  post
    .mockResolvedValueOnce({ data: { data: { id: 'uploaded-media' } } })
    .mockRejectedValueOnce(new Error('Connection lost'))
    .mockResolvedValueOnce({ data: { data: [{ status: 'synced' }] } });
  const first = await syncQueue();
  expect(first.data.find(item => item.id === photo.id)?.status).toBe('queued');

  post.mockResolvedValue({ data: { data: [{ status: 'synced' }] } });
  const second = await syncQueue();
  const uploadCalls = post.mock.calls.filter(
    ([path]) => path === '/media/geotag',
  );
  expect(uploadCalls).toHaveLength(1);
  expect(post).toHaveBeenCalledWith('/sync/batch', {
    items: [
      {
        clientOfflineId: expect.any(String),
        actionType: 'progress_update',
        payload: { unitId, milestoneId, attachmentIds: ['uploaded-media'] },
      },
    ],
  });
  expect(second.data.every(item => item.status === 'synced')).toBe(true);
  expect(second.data.find(item => item.id === photo.id)?.mediaId).toBe(
    'uploaded-media',
  );
  expect(fs.unlink).toHaveBeenCalledTimes(1);
});

test('keeps defect status changes local while paused and sends the target status on resume', async () => {
  setQueuePaused(true);
  const patch = jest.spyOn(apiClient, 'patch').mockResolvedValue({ data: {} });
  await enqueue(
    {
      unitId: 'unit-a',
      unitCode: 'A-01',
      defectId: 'defect-a',
      actionType: 'defect_status',
      summary: 'Mulai perbaikan',
      payload: { defectId: 'defect-a', status: 'fixing' },
    },
    false,
  );
  expect((await syncQueue()).data[0].status).toBe('queued');
  expect(patch).not.toHaveBeenCalled();
  setQueuePaused(false);
  expect((await syncQueue()).data[0].status).toBe('synced');
  expect(patch).toHaveBeenCalledWith('/field/defects/defect-a/status', {
    status: 'fixing',
  });
});

test('preserves the ID of a partially accepted block and retries its temporary failure', async () => {
  const post = jest
    .spyOn(apiClient, 'post')
    .mockResolvedValueOnce({
      data: {
        data: [{ status: 'synced' }, { status: 'failed', httpStatus: 500 }],
      },
    })
    .mockResolvedValueOnce({
      data: { data: [{ status: 'synced' }, { status: 'synced' }] },
    });
  const entry = {
    unitId: 'block-a',
    unitCode: 'A',
    actionType: 'bulk_progress' as const,
    summary: 'Progres blok 80%',
    payload: { progressPercent: 80 },
  };
  const result = await enqueue(entry, false);
  expect(result.success).toBe(true);
  expect((await readQueue()).data[0].status).toBe('queued');
  await enqueue(entry, false);
  expect(post).toHaveBeenCalledTimes(1);
  expect((await syncQueue({ includeFailed: false })).data[0].status).toBe(
    'synced',
  );
  expect(post.mock.calls[0]).toEqual(post.mock.calls[1]);
});
