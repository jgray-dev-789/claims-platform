import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  readonly status: number;
  readonly details: string[];

  constructor(status: number, message: string, details: string[] = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

interface ErrorBody {
  error?: string;
  message?: string;
  issues?: { path: (string | number)[]; message: string }[];
}

async function request<T>(method: string, path: string, body?: unknown, actor?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (actor) headers['x-actor'] = actor;
  const res = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data ?? {}) as ErrorBody;
    const details = (err.issues ?? []).map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new ApiError(res.status, err.message ?? err.error ?? `HTTP ${res.status}`, details);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown, actor?: string) => request<T>('POST', path, body, actor),
};

export interface Loaded<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
  setData: (data: T) => void;
}

/** Fetch a GET endpoint, refetching whenever the path changes. Keeps old data while reloading. */
export function useGet<T>(path: string | null): Loaded<T> {
  const [nonce, setNonce] = useState(0);
  const key = path === null ? null : `${path}#${nonce}`;
  const [result, setResult] = useState<{ key: string | null; data?: T; error?: Error }>({
    key: null,
  });

  useEffect(() => {
    if (path === null) return;
    let cancelled = false;
    const done = (r: { data?: T; error?: Error }) => {
      if (!cancelled) setResult((prev) => ({ data: prev.data, ...r, key: `${path}#${nonce}` }));
    };
    api.get<T>(path).then(
      (data) => done({ data, error: undefined }),
      (e: unknown) => done({ error: e instanceof Error ? e : new Error(String(e)) }),
    );
    return () => {
      cancelled = true;
    };
  }, [path, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((data: T) => setResult((r) => ({ ...r, data })), []);
  return {
    data: result.data,
    error: result.error,
    loading: key !== null && result.key !== key,
    reload,
    setData,
  };
}
