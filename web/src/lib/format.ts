export function bytes(size: number) {
  const units = ['B', 'kB', 'MB', 'GB', 'TB', 'PB'];
  const index = Math.min(size > 0 ? Math.floor(Math.log10(size) / 3) : 0, units.length - 1);
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(size / 1000 ** index)} ${units[index]}`;
}

export function shortDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fullDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' }) : '—';
}

export function validateName(value: string) {
  if (!value) return 'Enter a name.';
  if (value === '.' || value === '..' || /[/\\\p{Cc}]/u.test(value)) return 'Use a name without slashes or control characters.';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value)) return 'That name is reserved.';
  if (new TextEncoder().encode(value).length > 200) return 'Use a name of at most 200 UTF-8 bytes.';
  return '';
}
