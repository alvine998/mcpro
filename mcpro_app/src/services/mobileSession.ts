import * as keychain from 'react-native-keychain';
import { UserProfile } from '../types/models';
import { API_BASE_URL, apiClient, setApiAuthToken } from './apiClient';

interface Session {
  user: UserProfile;
  token: string;
  expiresAt: number;
}

const options = { service: `mcpro:${API_BASE_URL}` };
let activeSession: Session | null = null;

export async function saveSession(session: Session) {
  const stored = await keychain.setGenericPassword(
    session.user.id,
    JSON.stringify(session),
    {
      ...options,
      accessible: keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    },
  );
  if (!stored) throw new Error('Sesi tidak dapat disimpan di perangkat.');
  activeSession = session;
  setApiAuthToken(session.token);
}

export async function saveSessionProfile(user: UserProfile) {
  if (activeSession?.user.id !== user.id) return;
  const session = { ...activeSession, user };
  await keychain.setGenericPassword(user.id, JSON.stringify(session), {
    ...options,
    accessible: keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  if (activeSession?.token === session.token) activeSession = session;
}

export async function restoreSession(): Promise<Session | null> {
  const value = await keychain.getGenericPassword(options);
  if (!value) return null;
  const session: Session = JSON.parse(value.password);
  if (session.expiresAt <= Date.now()) {
    await keychain.resetGenericPassword(options);
    return null;
  }
  activeSession = session;
  setApiAuthToken(session.token);
  return session;
}

export async function closeSession(revoke: boolean) {
  try {
    if (revoke) await apiClient.post('/auth/logout', {}, { timeout: 5000 });
  } finally {
    activeSession = null;
    setApiAuthToken(null);
    await keychain.resetGenericPassword(options);
  }
}
