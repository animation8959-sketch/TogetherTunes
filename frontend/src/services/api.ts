// TogetherTunes v2.0 API Client
// FIX vs v1 APK: No hardcoded ephemeral loca.lt tunnel URLs!
// Uses VITE_API_BASE_URL, user-configured server URL (localStorage), or same-origin proxy.

const TOKEN_KEY = 'tt_auth_token';
const ROOM_KEY = 'tt_active_room_id';
const SERVER_KEY = 'tt_server_url';

// Default permanent 24/7 Render backend URL (still overridable via VITE_API_BASE_URL or Server Settings!)
export const DEFAULT_BACKEND_URL = 'https://togethertunes-backend.onrender.com';

export function getServerUrl(): string {
  const saved = localStorage.getItem(SERVER_KEY);
  if (saved && saved.trim()) return saved.trim().replace(/\/+$/, '');
  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';
  if (envUrl.trim()) return envUrl.trim().replace(/\/+$/, '');
  // Inside native Android/iOS APK, automatically connect to the permanent Render backend
  const proto = window.location.protocol;
  const host = window.location.hostname;
  if (proto === 'capacitor:' || proto === 'ionic:' || (host === 'localhost' && window.location.port === '')) {
    return DEFAULT_BACKEND_URL;
  }
  return '';
}

export function setServerUrl(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (cleaned) localStorage.setItem(SERVER_KEY, cleaned);
  else localStorage.removeItem(SERVER_KEY);
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getActiveRoomId(): string | null {
  return localStorage.getItem(ROOM_KEY);
}

export function setActiveRoomId(roomId: string | null): void {
  if (roomId) localStorage.setItem(ROOM_KEY, roomId);
  else localStorage.removeItem(ROOM_KEY);
}

export function resolveMediaUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('youtube:')) {
    return url;
  }
  const base = getServerUrl();
  const full = base ? `${base}${url}` : url;
  const token = getToken();
  if (url.startsWith('/api/music/stream/') && token && !full.includes('token=')) {
    const sep = full.includes('?') ? '&' : '?';
    return `${full}${sep}token=${encodeURIComponent(token)}`;
  }
  return full;
}

export function isNativeAppWithoutServer(): boolean {
  const proto = window.location.protocol;
  const host = window.location.hostname;
  const looksNative = proto === 'capacitor:' || proto === 'ionic:' || (host === 'localhost' && window.location.port === '');
  return looksNative && !getServerUrl();
}

export async function apiFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  if (isNativeAppWithoutServer()) {
    throw new Error('Backend Server URL is not set yet. Tap "Server Settings" below to enter your server URL.');
  }

  const base = getServerUrl();
  const url = `${base}${path}`;
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(url, { ...init, headers });
  } catch (err: any) {
    throw new Error(`Cannot reach backend server (${base || 'this origin'}). Check your Server URL & internet.`);
  }

  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();
  let data: any = null;
  if (text) {
    if (contentType.includes('application/json') || text.trim().startsWith('{') || text.trim().startsWith('[')) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
  }

  // Catch SPA fallback (index.html returned with 200 OK instead of JSON API!)
  if (res.ok && data === null && text.toLowerCase().includes('<!doctype html')) {
    throw new Error('Server returned a web page instead of the API. Check your Backend Server URL.');
  }

  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}
