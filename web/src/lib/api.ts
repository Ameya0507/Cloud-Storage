const base = '/api/v1';
let csrfToken = '';

export interface Owner {
  id: string;
  rootId: string;
  email: string;
  csrfToken: string;
}

export interface DriveNode {
  id: string;
  parentId: string | null;
  name: string;
  kind: 'FILE' | 'FOLDER';
  sizeBytes: number | null;
  createdAt: string;
  updatedAt: string;
  revision: number;
}

export interface TrashNode extends DriveNode {
  trashedAt: string;
  purgeAt: string;
  originalParentId: string | null;
  state?: string;
}

export interface Page<T> {
  items: T[];
  nextCursor?: string | null;
  total?: number;
}

export interface Quota {
  limitBytes: number;
  activeBytes: number;
  trashBytes: number;
  reservedBytes: number;
  pendingPurgeBytes: number;
}

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly retryAfter: number | null) {
    super(message);
  }
}

export const problem = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.';
export const downloadUrl = (id: string) => `${base}${nodePath(id)}/download`;
const nodePath = (id: string) => `/nodes/${encodeURIComponent(id)}`;

export function setCsrf(token: string) {
  csrfToken = token;
}

async function request<T>(path: string, options: RequestInit = {}, protectedMutation = false): Promise<T> {
  const headers = new Headers(options.headers);
  if (protectedMutation && csrfToken) headers.set('X-CSRF-Token', csrfToken);
  headers.set('Accept', 'application/json');
  const response = await fetch(`${base}${path}`, { ...options, headers, credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const retryHeader = response.headers.get('Retry-After');
    const retryAfter = retryHeader === null ? null : /^\d+$/.test(retryHeader)
      ? Number(retryHeader) : Math.ceil((Date.parse(retryHeader) - Date.now()) / 1000);
    if (response.status === 401 && path !== '/auth/login' && path !== '/me') {
      setCsrf('');
      window.dispatchEvent(new Event('aether-session-expired'));
    }
    throw new ApiError(response.status, body?.error?.code ?? '', body?.error?.message ?? `Request failed (${response.status}).`,
      Number.isFinite(retryAfter) ? retryAfter : null);
  }
  return response.status === 204 ? undefined as T : response.json();
}

function write<T>(method: string, path: string, data?: unknown, headers?: HeadersInit, secured = true) {
  const combined = new Headers(headers);
  if (data !== undefined) combined.set('Content-Type', 'application/json');
  return request<T>(path, { method, headers: combined, body: data === undefined ? undefined : JSON.stringify(data) }, secured);
}

function query(path: string, values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== '') params.set(key, String(value));
  return `${path}?${params}`;
}

export const networkApi = {
  login: (email: string, password: string) => write<Owner>('POST', '/auth/login', { email, password }, undefined, false),
  logout: () => write<void>('POST', '/auth/logout'),
  me: (signal?: AbortSignal) => request<Owner>('/me', { signal }),
  quota: (signal?: AbortSignal) => request<Quota>('/quota', { signal }),
  node: (id: string, signal?: AbortSignal) => request<DriveNode>(nodePath(id), { signal }),
  nodes: (parent: string, cursor: string | undefined, sort: string | undefined, signal?: AbortSignal) =>
    request<Page<DriveNode>>(query('/nodes', { parent, cursor, sort, limit: 100 }), { signal }),
  search: (q: string, type: string | undefined, cursor?: string, limit = 100, signal?: AbortSignal) =>
    request<Page<DriveNode>>(query('/search', { q, type, cursor, limit }), { signal }),
  folder: (parentId: string, name: string) => write<DriveNode>('POST', '/folders', { parentId, name }),
  patch: (item: DriveNode, changes: { parentId?: string; name?: string }) =>
    write<DriveNode>('PATCH', nodePath(item.id), changes, { 'If-Match': String(item.revision) }),
  trash: (signal?: AbortSignal, cursor?: string) => request<Page<TrashNode>>(query('/trash', { cursor, limit: 100 }), { signal }),
  sendToTrash: (id: string) => write<void>('POST', `${nodePath(id)}/trash`, {}),
  restore: (id: string, changes: { parentId?: string; name?: string } = {}) => write<DriveNode>('POST', `${nodePath(id)}/restore`, changes),
  purge: (id: string) => write<void>('DELETE', `${nodePath(id)}?permanent=true`),
  startUpload: (parentId: string, file: File, key: string) =>
    write<{ id: string; chunkSize: number }>('POST', '/uploads', {
      parentId, name: file.name, size: file.size, mediaType: file.type || undefined, onConflict: 'keep_both',
    }, { 'Idempotency-Key': key }),
  uploadState: (id: string) => request<{ state: string; receivedChunks: number[] }>(`/uploads/${encodeURIComponent(id)}`),
  uploadChunk: (id: string, index: number, bytes: ArrayBuffer, digest: string) => request<void>(
    `/uploads/${encodeURIComponent(id)}/chunks/${index}`,
    { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'X-Chunk-SHA256': digest }, body: bytes }, true),
  completeUpload: (id: string) => write<DriveNode | { state: string }>('POST', `/uploads/${encodeURIComponent(id)}/complete`, {}),
  cancelUpload: (id: string) => write<void>('DELETE', `/uploads/${encodeURIComponent(id)}`),
};
