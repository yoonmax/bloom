export function formatTime(ms: number): string {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en', { month: 'long', day: 'numeric', year: 'numeric' });
}

export function modeLabel(mode: string, detail?: string): string {
  if (mode === 'sprint') return `Sprint, ${detail ?? ''}`.replace(/, $/, '');
  if (mode === 'garden') return 'Garden';
  return detail === 'passages' ? 'Zen, passages' : 'Zen';
}
