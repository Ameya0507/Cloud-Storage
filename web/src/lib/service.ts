import { ApiError, downloadUrl, networkApi, type DriveNode, type Owner, type Page, type TrashNode } from './api';
import { demoFiles } from './demo-fixtures';
import { validateName } from './format';

export const demoMode = import.meta.env.VITE_USE_API !== 'true';
const rootId = 'demo-root';
const owner: Owner = { id: 'demo-owner', rootId, email: 'demo@aether.local', csrfToken: '' };
const nodes = new Map<string, DriveNode>();
const trashRoots = new Map<string, TrashNode>();
const contents = new Map<string, File>();
const limitBytes = 5_000_000_000;
const demoFileLimit = 250_000_000;
const demoTabLimit = 300_000_000;
const chunkSize = 4 * 1024 * 1024;
const uploads = new Map<string, {
  id: string; parentId: string; name: string; size: number; file?: File;
  chunks: Map<number, string>; state: string; node?: DriveNode;
}>();

function timestamp(daysAgo = 0, hours = 10) {
  const time = new Date();
  time.setDate(time.getDate() - daysAgo);
  time.setHours(hours, 24, 0, 0);
  return time.toISOString();
}

function fixture(id: string, name: string, kind: DriveNode['kind'], parentId: string | null, sizeBytes: number | null, age: number) {
  nodes.set(id, { id, name, kind, parentId, sizeBytes, createdAt: timestamp(age + 10), updatedAt: timestamp(age), revision: 1 });
}

fixture(rootId, 'Files', 'FOLDER', null, null, 0);
fixture('archive', 'Archive', 'FOLDER', rootId, null, 5);
fixture('projects', 'Projects', 'FOLDER', rootId, null, 0);
fixture('reference', 'Reference', 'FOLDER', rootId, null, 1);
if (demoMode) {
  const files = demoFiles();
  const sources = [
    ['field', rootId, 1], ['proof', rootId, 0], ['map', rootId, 3],
    ['reading', 'projects', 0], ['inventory', 'reference', 3],
  ] as const;
  for (const [id, parent, age] of sources) {
    const file = files[id];
    fixture(id, file.name, 'FILE', parent, file.size, age);
    contents.set(id, file);
  }
}
fixture('overview', 'Project overview.md', 'FILE', 'projects', 12_800, 2);
fixture('contacts', 'Contacts.csv', 'FILE', 'reference', 7_200, 4);
fixture('recordings', 'Recordings', 'FOLDER', 'archive', null, 14);
fixture('asset-a', 'Session 01.wav', 'FILE', 'recordings', 485_200_000, 18);
fixture('asset-b', 'Session 02.wav', 'FILE', 'recordings', 625_700_000, 19);
fixture('draft', 'Notes draft.txt', 'FILE', rootId, 1_800, 7);
const draft = nodes.get('draft')!;
trashRoots.set(draft.id, { ...draft, originalParentId: rootId, trashedAt: timestamp(1), purgeAt: timestamp(-6) });

function fail(status: number, message: string): never {
  throw new ApiError(status, `demo_${status}`, message, null);
}

function find(id: string) {
  const node = nodes.get(id);
  if (!node) fail(404, 'This item could not be found.');
  return node;
}

function isUnder(id: string, ancestor: string): boolean {
  let current: string | null | undefined = id;
  while (current) {
    if (current === ancestor) return true;
    current = nodes.get(current)?.parentId;
  }
  return false;
}

function isTrashed(id: string) {
  return [...trashRoots.keys()].some(root => isUnder(id, root));
}

function active(id: string) {
  const node = find(id);
  if (isTrashed(id)) fail(404, 'This item is in Trash.');
  return node;
}

function checkParent(id: string) {
  if (active(id).kind !== 'FOLDER') fail(400, 'Choose a folder.');
}

function normalized(value: string) {
  return value.normalize('NFC').toLowerCase();
}

function collision(parentId: string, name: string, except?: string) {
  return [...nodes.values()].some(node => node.parentId === parentId && node.id !== except &&
    !trashRoots.has(node.id) && normalized(node.name) === normalized(name));
}

function checkedName(parentId: string, input: string, except?: string) {
  const name = input.trim();
  const error = validateName(name);
  if (error) fail(400, error);
  if (collision(parentId, name, except)) fail(409, 'An item with this name is already in that folder.');
  return name;
}

function create(parentId: string, input: string, kind: DriveNode['kind'], sizeBytes: number | null) {
  checkParent(parentId);
  const name = checkedName(parentId, input);
  const now = new Date().toISOString();
  const node: DriveNode = { id: crypto.randomUUID(), name, kind, sizeBytes, parentId, createdAt: now, updatedAt: now, revision: 1 };
  nodes.set(node.id, node);
  return node;
}

export function demoUploadConflict(parent: string, name: string) {
  if (!demoMode) return undefined;
  return [...nodes.values()].find(node => node.parentId === parent && !isTrashed(node.id) && normalized(node.name) === normalized(name.trim()));
}

function compare(a: DriveNode, b: DriveNode, sort = 'name_asc') {
  if (a.kind !== b.kind) return a.kind === 'FOLDER' ? -1 : 1;
  const byName = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  switch (sort) {
    case 'name_desc': return -byName;
    case 'modified_desc': return b.updatedAt.localeCompare(a.updatedAt) || byName;
    case 'modified_asc': return a.updatedAt.localeCompare(b.updatedAt) || byName;
    case 'size_desc': return (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0) || byName;
    case 'size_asc': return (a.sizeBytes ?? 0) - (b.sizeBytes ?? 0) || byName;
    default: return byName;
  }
}

function page<T>(items: T[], cursor = '0', limit = 100): Page<T> {
  const start = Number(cursor) || 0;
  const end = start + limit;
  return { items: items.slice(start, end), nextCursor: end < items.length ? String(end) : null, total: items.length };
}

function usage() {
  let activeBytes = 0;
  let trashBytes = 0;
  for (const node of nodes.values()) {
    if (isTrashed(node.id)) trashBytes += node.sizeBytes ?? 0;
    else activeBytes += node.sizeBytes ?? 0;
  }
  const reservedBytes = [...uploads.values()].reduce((sum, upload) => sum + (upload.state === 'uploading' ? upload.size : 0), 0);
  return { activeBytes, trashBytes, reservedBytes, limitBytes, pendingPurgeBytes: 0 };
}

const demoApi: typeof networkApi = {
  async login() { return owner; },
  async logout() {},
  async me() { return owner; },
  async quota() { return usage(); },
  async node(id) { return active(id); },
  async nodes(parent, cursor, sort) {
    checkParent(parent);
    return page([...nodes.values()].filter(node => node.parentId === parent && !isTrashed(node.id)).sort((a, b) => compare(a, b, sort)), cursor);
  },
  async search(q, type, cursor, limit) {
    return page([...nodes.values()].filter(node => node.id !== rootId && !isTrashed(node.id) &&
      (!type || node.kind === type) && normalized(node.name).includes(normalized(q))).sort((a, b) => compare(a, b)), cursor, limit);
  },
  async folder(parentId, name) { return create(parentId, name, 'FOLDER', null); },
  async patch(item, changes) {
    const current = active(item.id);
    if (item.revision !== current.revision) fail(412, 'This item changed. Review the current details and try again.');
    const parentId = changes.parentId ?? current.parentId;
    if (!parentId || current.id === rootId || isUnder(parentId, item.id)) fail(409, 'Choose a different destination.');
    checkParent(parentId);
    const name = checkedName(parentId, changes.name ?? current.name, item.id);
    const updated = { ...current, name, parentId, updatedAt: new Date().toISOString(), revision: current.revision + 1 };
    nodes.set(item.id, updated);
    return updated;
  },
  async trash(_signal, cursor) { return page([...trashRoots.values()].sort((a, b) => b.trashedAt.localeCompare(a.trashedAt)), cursor); },
  async sendToTrash(id) {
    const node = active(id);
    if (id === rootId) fail(400, 'Files cannot be moved to Trash.');
    trashRoots.set(id, { ...node, originalParentId: node.parentId, trashedAt: new Date().toISOString(), purgeAt: timestamp(-7) });
  },
  async restore(id, changes = {}) {
    const item = trashRoots.get(id);
    if (!item) fail(404, 'This item is no longer in Trash.');
    const parentId = changes.parentId ?? item.originalParentId;
    if (!parentId || !nodes.has(parentId) || isTrashed(parentId)) fail(409, 'Choose a new destination. The original folder is unavailable.');
    checkParent(parentId);
    const name = checkedName(parentId, changes.name ?? item.name, id);
    const restored = { ...find(id), name, parentId, updatedAt: new Date().toISOString(), revision: item.revision + 1 };
    trashRoots.delete(id);
    nodes.set(id, restored);
    return restored;
  },
  async purge(id) {
    if (!trashRoots.has(id)) fail(404, 'This item is no longer in Trash.');
    const separate = [...trashRoots.keys()].filter(candidate => candidate !== id && isUnder(candidate, id));
    for (const child of separate) nodes.set(child, { ...find(child), parentId: null });
    const subtree = [...nodes.keys()].filter(candidate => isUnder(candidate, id));
    for (const child of subtree) {
      nodes.delete(child);
      contents.delete(child);
      trashRoots.delete(child);
    }
  },
  async startUpload(parentId, file, key) {
    const previous = uploads.get(key);
    if (previous) return { id: previous.id, chunkSize };
    checkParent(parentId);
    const nameError = validateName(file.name.trim());
    if (nameError) fail(400, nameError);
    if (file.size > demoFileLimit) fail(413, 'The demo accepts files up to 250 MB.');
    const { activeBytes, trashBytes, reservedBytes } = usage();
    const imported = [...contents.values()].reduce((sum, blob) => sum + blob.size, 0);
    if (imported + reservedBytes + file.size > demoTabLimit) fail(413, 'This tab can hold up to 300 MB of imported files. Delete an imported file forever to make room.');
    if (file.size + activeBytes + trashBytes + reservedBytes > limitBytes) fail(413, 'There is not enough space for this file.');
    uploads.set(key, { id: key, parentId, name: file.name.trim(), size: file.size, file, chunks: new Map(), state: 'uploading' });
    return { id: key, chunkSize };
  },
  async uploadState(id) {
    const upload = uploads.get(id);
    if (!upload) fail(404, 'This transfer is unavailable.');
    return { state: upload.state, receivedChunks: [...upload.chunks.keys()] };
  },
  async uploadChunk(id, index, data, digest) {
    const upload = uploads.get(id);
    if (!upload?.file || upload.state !== 'uploading') fail(409, 'This transfer is no longer accepting data.');
    const file = upload.file;
    const expected = Math.min(chunkSize, file.size - index * chunkSize);
    if (!Number.isInteger(index) || index < 0 || expected <= 0 || data.byteLength !== expected) fail(400, 'This chunk has an invalid length.');
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    const actual = Array.from(bytes, part => part.toString(16).padStart(2, '0')).join('');
    if (actual !== digest) fail(400, 'This chunk did not match its checksum.');
    const previous = upload.chunks.get(index);
    if (previous) {
      if (previous !== digest) fail(409, 'This chunk already contains different bytes.');
      return;
    }
    const start = index * chunkSize;
    const original = new Uint8Array(await file.slice(start, start + expected).arrayBuffer());
    const incoming = new Uint8Array(data);
    if (original.some((part, i) => part !== incoming[i])) fail(409, 'This chunk could not be matched to the imported file.');
    await new Promise(resolve => window.setTimeout(resolve, 150));
    if (upload.state !== 'uploading') fail(409, 'This transfer was cancelled.');
    upload.chunks.set(index, digest);
  },
  async completeUpload(id) {
    const upload = uploads.get(id);
    if (!upload || upload.state === 'cancelled') fail(404, 'This transfer is unavailable.');
    if (upload.node) return upload.node;
    if (!upload.file || upload.chunks.size !== Math.ceil(upload.size / chunkSize)) fail(409, 'The transfer is missing chunks.');
    let name = upload.name;
    const dot = name.lastIndexOf('.');
    const basename = dot > 0 ? name.slice(0, dot) : name;
    const extension = dot > 0 ? name.slice(dot) : '';
    for (let index = 2; collision(upload.parentId, name); index++) {
      const suffix = ` (${index})`;
      const safeExtension = new TextEncoder().encode(extension + suffix).length < 200 ? extension : '';
      let shortened = basename;
      while (new TextEncoder().encode(shortened + suffix + safeExtension).length > 200) {
        shortened = Array.from(shortened).slice(0, -1).join('');
      }
      name = shortened + suffix + safeExtension;
    }
    const node = create(upload.parentId, name, 'FILE', upload.size);
    contents.set(node.id, upload.file);
    upload.node = node;
    upload.file = undefined;
    upload.state = 'available';
    upload.chunks.clear();
    return node;
  },
  async cancelUpload(id) {
    const upload = uploads.get(id);
    if (!upload || upload.state === 'available') fail(409, 'This transfer has already finished.');
    upload.state = 'cancelled';
    upload.file = undefined;
    upload.chunks.clear();
  },
};

export const api = demoMode ? demoApi : networkApi;

export function download(item: DriveNode) {
  if (!demoMode) {
    window.location.assign(downloadUrl(item.id));
    return;
  }
  const content = contents.get(item.id);
  if (!content) fail(404, 'This sample lists metadata only.');
  const link = document.createElement('a');
  const url = URL.createObjectURL(content);
  link.href = url;
  link.download = item.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function canDownload(item: DriveNode) {
  return item.kind === 'FILE' && (!demoMode || contents.has(item.id));
}

export function localFile(id: string) {
  return demoMode ? contents.get(id) : undefined;
}
