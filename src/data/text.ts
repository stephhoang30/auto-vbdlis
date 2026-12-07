// Tiện ích chữ dùng chung của lớp dữ liệu (chép từ panel.js 1.0.3, giữ đúng hành vi)

// gốc: panel.js:78
export const norm = (s: unknown): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

// gốc: panel.js:99
export const byTb = (a: { tb: unknown }, b: { tb: unknown }): number =>
  (parseInt(a.tb as string, 10) || 0) - (parseInt(b.tb as string, 10) || 0) || String(a.tb).localeCompare(String(b.tb));

// gốc: panel.js:2476 – số thửa / số tờ: bỏ khoảng trắng, bỏ số 0 ở đầu
export const idNorm = (s: unknown): string => {
  const t = String(s ?? '').replace(/\s+/g, '');
  return /^\d+$/.test(t) ? String(parseInt(t, 10)) : t.toLowerCase();
};

// gốc: panel.js:2670
export const digitsOf = (s: unknown): string => String(s ?? '').replace(/\D/g, '');

// gốc: panel.js:9716
export const uniq = <T>(a: T[] | null | undefined): T[] => [...new Set(a || [])];

// gốc: panel.js:9717
export const sameSet = <T>(a: T[] | null | undefined, b: T[] | null | undefined): boolean => {
  const x = uniq(a);
  const y = uniq(b);
  return x.length === y.length && x.every((v) => y.includes(v));
};

// gốc: panel.js:7773
export const xlNorm = (s: unknown): string => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
// gốc: panel.js:7780
export const xlText = (v: unknown): string => String(v ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
// gốc: panel.js:7781 – ô số của Excel: 1890.0 → 1890
export const xlNum = (v: unknown): string => xlText(v).replace(/^(\d+)\.0+$/, '$1');

// gốc: panel.js:8013 – ô ="…" → bỏ vỏ khi nạp
export const csvUnwrap = (v: unknown): unknown => {
  const m = /^\s*="([\s\S]*)"\s*$/.exec(String(v ?? ''));
  return m ? m[1].replace(/""/g, '"') : v;
};

// gốc: panel.js:8004 – mã hóa một ô của file CSV xuất ra
export function csvCell(v: unknown): string {
  const t = String(v ?? '').replace(/[\t\r\n]+/g, ' ');
  const num = /^\d[\d.,\/\-]*$/.test(t) && (/^0\d/.test(t) || /[.,\/\-]/.test(t) || t.length >= 12);
  const formula = /^[=+\-@]/.test(t);
  if ((num || formula) && t.length <= 250) return `="${t.replace(/"/g, '""')}"`;
  if (formula) return ' ' + t; // dài quá cho ="…" → dấu cách đầu để Excel không coi là công thức
  return t.includes('"') ? `"${t.replace(/"/g, '""')}"` : t;
}

// gốc: panel.js:13496 – chữ của file CSV / TXT: BOM, rồi utf-8 chặt, rồi windows-1258 (lỗi thì windows-1252)
export function decodeText(buf: ArrayBuffer | Uint8Array): string {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8.subarray(2));
  if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8.subarray(2));
  if (u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) return new TextDecoder('utf-8').decode(u8.subarray(3));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(u8);
  } catch (e) {}
  try {
    return new TextDecoder('windows-1258').decode(u8);
  } catch (e) {
    return new TextDecoder('windows-1252').decode(u8);
  }
}

/** Dấu phân cách đoán theo dòng có chữ đầu tiên: Tab, rồi ; nếu nhiều hơn , */
// gốc: panel.js:13512 (phần đầu của parseDelimited)
export function detectDelimiter(text: string): '\t' | ';' | ',' {
  const first = String(text).split(/\r\n|\n|\r/).find((l) => l.trim()) || '';
  const count = (ch: string) => first.split(ch).length - 1;
  return count('\t') ? '\t' : count(';') > count(',') ? ';' : ',';
}

// gốc: panel.js:13511 – bảng chữ → các hàng; ô trong ngoặc kép giữ nguyên dấu phân cách
export function parseDelimited(text: string): string[][] {
  const delim = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
      continue;
    }
    if (c === '"' && cell === '') {
      q = true;
      continue;
    }
    if (c === delim) {
      row.push(cell);
      cell = '';
      continue;
    }
    if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }
    cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/**
 * UTF-16LE có BOM (FF FE). Bản cũ trả Blob kiểu text/csv; ở đây trả byte, người gọi tự bọc
 * `new Blob([u8], { type: 'text/csv' })`.
 */
// gốc: panel.js:13655
export function utf16Tsv(text: string): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(2 + text.length * 2);
  buf[0] = 0xff;
  buf[1] = 0xfe;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    buf[2 + 2 * i] = c & 255;
    buf[3 + 2 * i] = c >> 8;
  }
  return buf;
}

// gốc: panel.js:312
export const pad2 = (n: number): string => String(n).padStart(2, '0');
// gốc: panel.js:313 – giờ máy (múi giờ địa phương)
export const fmtTime = (ts: number | null | undefined): string => {
  if (!ts) return '';
  const d = new Date(ts);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
// gốc: panel.js:318
export const fmtIso = (ts: number | null | undefined): string => {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
// gốc: panel.js:13420 – dấu giờ trong tên file: YYYYMMDD-HHMM
export const stamp = (d: Date = new Date()): string =>
  `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}`;

/** File / Blob tối thiểu (File của trình duyệt và Node 22 đều đủ) */
export interface FileLike {
  name: string;
  type?: string;
  size?: number;
  lastModified?: number;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}
