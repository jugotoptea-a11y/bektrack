import * as SecureStore from 'expo-secure-store';
import type { AuthUser, LoginResponse, RefreshResponse } from '@becatrack/contracts';

const KEY_ACCESS_TOKEN = 'becatrack.access_token';
const KEY_REFRESH_TOKEN = 'becatrack.refresh_token';
const KEY_ACCESS_EXPIRES_AT = 'becatrack.access_expires_at';
const KEY_USER = 'becatrack.user';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  accessExpiresAtMs: number;
  user: AuthUser;
}

type SessionListener = (session: StoredSession | null) => void;

let cachedSession: StoredSession | null = null;
const listeners = new Set<SessionListener>();

function notifyListeners(session: StoredSession | null): void {
  for (const listener of listeners) {
    listener(session);
  }
}

export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCachedSession(): StoredSession | null {
  return cachedSession;
}

export async function loadSession(): Promise<StoredSession | null> {
  try {
    const [accessToken, refreshToken, accessExpiresAtRaw, userRaw] = await Promise.all([
      SecureStore.getItemAsync(KEY_ACCESS_TOKEN),
      SecureStore.getItemAsync(KEY_REFRESH_TOKEN),
      SecureStore.getItemAsync(KEY_ACCESS_EXPIRES_AT),
      SecureStore.getItemAsync(KEY_USER),
    ]);

    if (!accessToken || !refreshToken || !userRaw) {
      cachedSession = null;
      return null;
    }

    const user = JSON.parse(userRaw) as AuthUser;
    const accessExpiresAtMs = Number(accessExpiresAtRaw ?? 0);

    cachedSession = {
      accessToken,
      refreshToken,
      accessExpiresAtMs: Number.isFinite(accessExpiresAtMs) ? accessExpiresAtMs : 0,
      user,
    };
    notifyListeners(cachedSession);
    return cachedSession;
  } catch {
    await clearSession();
    return null;
  }
}

export async function saveSessionFromAuth(
  payload: LoginResponse | RefreshResponse,
): Promise<StoredSession> {
  const accessExpiresAtMs = Date.now() + payload.accessExpiresIn * 1000;
  const session: StoredSession = {
    accessToken: payload.accessToken,
    refreshToken: payload.refreshToken,
    accessExpiresAtMs,
    user: payload.user,
  };

  cachedSession = session;
  await Promise.all([
    SecureStore.setItemAsync(KEY_ACCESS_TOKEN, session.accessToken),
    SecureStore.setItemAsync(KEY_REFRESH_TOKEN, session.refreshToken),
    SecureStore.setItemAsync(KEY_ACCESS_EXPIRES_AT, String(session.accessExpiresAtMs)),
    SecureStore.setItemAsync(KEY_USER, JSON.stringify(session.user)),
  ]);
  notifyListeners(session);
  return session;
}

export async function updateStoredUser(user: AuthUser): Promise<StoredSession | null> {
  if (!cachedSession) return null;
  const updated: StoredSession = { ...cachedSession, user };
  cachedSession = updated;
  await SecureStore.setItemAsync(KEY_USER, JSON.stringify(user));
  notifyListeners(updated);
  return updated;
}

export async function clearSession(): Promise<void> {
  cachedSession = null;
  await Promise.allSettled([
    SecureStore.deleteItemAsync(KEY_ACCESS_TOKEN),
    SecureStore.deleteItemAsync(KEY_REFRESH_TOKEN),
    SecureStore.deleteItemAsync(KEY_ACCESS_EXPIRES_AT),
    SecureStore.deleteItemAsync(KEY_USER),
  ]);
  notifyListeners(null);
}
