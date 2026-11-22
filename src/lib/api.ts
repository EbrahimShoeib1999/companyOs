'use client';

import { useSession } from '@/stores/session';

export const API_BASE = '/api/v1';
export const API_PORT = '4000';

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function withPort(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}XTransformPort=${API_PORT}`;
}

async function request<T>(method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
  const token = useSession.getState().token;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (idempotencyKey) headers['X-Idempotency-Key'] = idempotencyKey;

  const res = await fetch(withPort(`${API_BASE}${path}`), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });

  let json: { ok?: boolean; data?: T; error?: { code: string; message: string; details?: unknown } };
  try {
    json = await res.json();
  } catch {
    throw new ApiError('BAD_RESPONSE', `Non-JSON response (${res.status})`, res.status);
  }

  if (!res.ok || json.ok === false) {
    const err = json.error ?? { code: 'UNKNOWN', message: `Request failed (${res.status})` };
    if (res.status === 401 && typeof window !== 'undefined') {
      useSession.getState().clearSession();
    }
    throw new ApiError(err.code, err.message, res.status, err.details);
  }
  return json.data as T;
}

export const api = {
  get: <T,>(path: string) => request<T>('GET', path),
  post: <T,>(path: string, body?: unknown, idempotencyKey?: string) => request<T>('POST', path, body, idempotencyKey),
  patch: <T,>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  del: <T,>(path: string) => request<T>('DELETE', path),
};

export function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}
