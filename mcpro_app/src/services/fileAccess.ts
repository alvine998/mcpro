import { Linking } from 'react-native';
import { config, fs, open } from 'react-native-blob-util';
import { fileRequest } from './apiClient';

const extensions: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};

export async function openApiFile(uri: string) {
  const request = fileRequest(uri);
  if (!request.headers) {
    await Linking.openURL(request.uri);
    return;
  }
  const download = await config({
    fileCache: true,
    followRedirect: false,
  }).fetch('GET', request.uri, request.headers);
  const path = download.path();
  if (!path) throw new Error('Berkas tidak dapat diunduh.');
  const { status, headers } = download.info();
  const mime = Object.entries(headers)
    .find(([key]) => key.toLowerCase() === 'content-type')?.[1]
    .split(';')[0]
    .trim()
    .toLowerCase();
  const extension = mime && extensions[mime];
  if (status !== 200 || !mime || !extension) {
    await fs.unlink(path).catch(() => {});
    throw new Error('Berkas tidak dapat diunduh.');
  }
  const namedPath = `${path}.${extension}`;
  await fs.mv(path, namedPath);
  await open.file(namedPath, { mime });
}
