import AsyncStorage from '@react-native-async-storage/async-storage';
import { fs } from 'react-native-blob-util';
import { apiClient } from '../src/services/apiClient';
import {
  enqueue,
  readQueue,
  setQueueActor,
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

test('retries a persisted photo association and sends its ID with queued progress', async () => {
  const storage = new Map<string, string>();
  jest
    .mocked(AsyncStorage.getItem)
    .mockImplementation(async key => storage.get(key) ?? null);
  jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => {
    storage.set(key, value);
  });
  const post = jest.spyOn(apiClient, 'post');
  setQueueActor('supervisor');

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
  expect(fs.unlink).toHaveBeenCalledTimes(1);
  post.mockRestore();
  setQueueActor(null);
});
