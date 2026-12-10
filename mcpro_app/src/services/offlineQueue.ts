import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAxiosError } from 'axios';
import { fs } from 'react-native-blob-util';
import {
  apiClient,
  apiErrorMessage,
  API_BASE_URL,
  response,
} from './apiClient';
import { OfflineSyncItem, ProgressMedia } from '../types/models';

type LocalFile = { uri: string; type: string; name: string };
type QueueEntry = OfflineSyncItem & {
  payload: Record<string, unknown>;
  file?: LocalFile;
  mediaId?: string;
};
type NewEntry = Omit<QueueEntry, 'id' | 'createdAt' | 'status'>;
type SyncResult = {
  status: 'synced' | 'failed';
  message?: string;
  httpStatus?: number;
};

const storageKey = (actorId: string) =>
  `mcpro:queue:${API_BASE_URL}:${actorId}`;
let activeActor: string | null = null;
let queueWork: Promise<unknown> = Promise.resolve();

export function setQueueActor(actorId: string | null) {
  activeActor = actorId;
}

function forActor<T>(work: (actor: string) => Promise<T>) {
  const actor = activeActor;
  const run = queueWork.then(() => {
    if (!actor || actor !== activeActor)
      throw new Error('Silakan masuk kembali.');
    return work(actor);
  });
  queueWork = run.catch(() => {});
  return run;
}

async function load(actor: string): Promise<QueueEntry[]> {
  const json = await AsyncStorage.getItem(storageKey(actor));
  return json ? JSON.parse(json) : [];
}

async function save(actor: string, entries: QueueEntry[]) {
  const pending = entries.filter(item => item.status !== 'synced');
  const dependencies = new Set(
    pending.flatMap(item => (item.payload.attachmentIds ?? []) as string[]),
  );
  const recent = new Set(
    entries
      .filter(item => item.status === 'synced')
      .slice(-100)
      .map(item => item.id),
  );
  const retained = entries.filter(
    item =>
      item.status !== 'synced' ||
      recent.has(item.id) ||
      dependencies.has(`local:${item.id}`),
  );
  await AsyncStorage.setItem(storageKey(actor), JSON.stringify(retained));
}

function listed(entries: QueueEntry[]): OfflineSyncItem[] {
  return entries
    .slice()
    .reverse()
    .map(
      ({ payload: _payload, file: _file, mediaId: _mediaId, ...item }) => item,
    );
}

function checkActor(actor: string) {
  if (actor !== activeActor) throw new Error('Sesi telah berubah.');
}

function failure(
  item: QueueEntry,
  message: string,
  status: OfflineSyncItem['status'] = 'failed',
) {
  item.status = status;
  item.error = message;
}

async function sendEntry(
  actor: string,
  item: QueueEntry,
  entries: QueueEntry[],
) {
  checkActor(actor);
  if (item.actionType === 'bulk_progress') {
    const { data } = await apiClient.post<{ data: SyncResult[] }>(
      '/units/bulk-progress',
      {
        ...item.payload,
        clientOfflineId: item.id,
      },
    );
    const failed = data.data.filter(result => result.status === 'failed');
    if (failed.length) {
      const message = `${data.data.length - failed.length} dari ${
        data.data.length
      } unit tersimpan. ${failed[0].message ?? ''}`;
      failure(item, message);
      return;
    }
  } else {
    let payload = item.payload;
    if (item.file) {
      if (!item.mediaId) {
        const form = new FormData();
        for (const [key, value] of Object.entries(item.payload))
          form.append(key, String(value));
        form.append('clientOfflineId', `upload:${item.id}`);
        // React Native accepts URI-backed file parts.
        form.append('file', item.file as unknown as Blob);
        const { data } = await apiClient.post<{ data: ProgressMedia }>(
          '/media/geotag',
          form,
          {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 60000,
          },
        );
        item.mediaId = data.data.id;
        await save(actor, entries);
      }
      payload = { mediaId: item.mediaId };
    } else if (item.actionType === 'progress_update') {
      const ids = (item.payload.attachmentIds ?? []) as string[];
      const attachmentIds = ids.map(id =>
        id.startsWith('local:')
          ? entries.find(entry => entry.id === id.slice(6))?.mediaId
          : id,
      );
      if (attachmentIds.some(id => !id)) {
        failure(item, 'Sinkronkan foto lampiran terlebih dahulu.', 'queued');
        return;
      }
      payload = { ...payload, attachmentIds: [...new Set(attachmentIds)] };
    }
    checkActor(actor);
    const { data } = await apiClient.post<{ data: SyncResult[] }>(
      '/sync/batch',
      {
        items: [
          { clientOfflineId: item.id, actionType: item.actionType, payload },
        ],
      },
    );
    const [result] = data.data;
    if (result.status === 'failed') {
      failure(
        item,
        result.message ?? 'Operasi gagal disimpan.',
        (result.httpStatus ?? 0) >= 500 ? 'queued' : 'failed',
      );
      return;
    }
  }
  item.status = 'synced';
  item.payload = {};
  delete item.error;
}

async function syncEntry(
  actor: string,
  item: QueueEntry,
  entries: QueueEntry[],
) {
  try {
    await sendEntry(actor, item, entries);
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    failure(
      item,
      apiErrorMessage(error),
      !status || status === 401 || status === 429 || status >= 500
        ? 'queued'
        : 'failed',
    );
  }
  await save(actor, entries);
  if (item.status === 'synced' && item.file) {
    await fs.unlink(item.file.uri.replace(/^file:\/\//, '')).catch(() => {});
    delete item.file;
    await save(actor, entries);
  }
}

export function enqueue(entry: NewEntry, offline: boolean) {
  return forActor(async actor => {
    const entries = await load(actor);
    const id = `mcp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const item: QueueEntry = {
      ...entry,
      id,
      createdAt: new Date().toISOString(),
      status: 'queued',
    };
    if (entry.file) {
      const path = `${fs.dirs.DocumentDir}/${id}.jpg`;
      await fs.cp(entry.file.uri.replace(/^file:\/\//, ''), path);
      item.file = { ...entry.file, uri: `file://${path}` };
    }
    entries.push(item);
    try {
      await save(actor, entries);
    } catch (error) {
      if (item.file)
        await fs
          .unlink(item.file.uri.replace(/^file:\/\//, ''))
          .catch(() => {});
      throw error;
    }
    if (!offline) await syncEntry(actor, item, entries);
    if (item.status === 'failed') {
      return {
        ...response({ queuedOffline: false }, item.error, 'error'),
        success: false,
      };
    }
    return item.status === 'synced'
      ? response({ queuedOffline: false }, 'Data berhasil dikirim.')
      : response(
          { queuedOffline: true },
          'Tersimpan di perangkat. Buka Sinkronisasi untuk mengirim ulang.',
          'warning',
        );
  });
}

export function readQueue() {
  return forActor(async actor => response(listed(await load(actor))));
}

export function syncQueue() {
  return forActor(async actor => {
    const entries = await load(actor);
    const pending = entries.filter(item => item.status !== 'synced');
    for (const item of pending) {
      checkActor(actor);
      await syncEntry(actor, item, entries);
    }
    const synced = pending.filter(item => item.status === 'synced').length;
    return response(
      listed(entries),
      `${synced} dari ${pending.length} data berhasil dikirim.`,
      synced === pending.length ? 'success' : 'warning',
    );
  });
}

export function discardQueueItem(id: string) {
  return forActor(async actor => {
    const entries = await load(actor);
    const item = entries.find(
      entry => entry.id === id && entry.status !== 'synced',
    );
    if (!item) return response(listed(entries));
    if (
      entries.some(
        entry =>
          entry.status !== 'synced' &&
          (entry.payload.attachmentIds as string[] | undefined)?.includes(
            `local:${id}`,
          ),
      )
    ) {
      throw new Error(
        'Hapus progres yang menggunakan foto ini terlebih dahulu.',
      );
    }
    const remaining = entries.filter(entry => entry !== item);
    await save(actor, remaining);
    if (item.file)
      await fs.unlink(item.file.uri.replace(/^file:\/\//, '')).catch(() => {});
    return response(listed(remaining));
  });
}
