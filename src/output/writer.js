import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

async function ensureDir(path) {
  await mkdir(dirname(path), { recursive: true });
}

/** Write an array of objects to a JSON file. */
export async function writeJson(path, rows) {
  await ensureDir(path);
  await writeFile(path, JSON.stringify(rows, null, 2), 'utf8');
}

/** Write an array of flat objects to a CSV file. */
export async function writeCsv(path, rows) {
  await ensureDir(path);
  if (rows.length === 0) {
    await writeFile(path, '', 'utf8');
    return;
  }
  const headers = Object.keys(rows[0]);
  const escape = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ];
  await writeFile(path, lines.join('\n'), 'utf8');
}
