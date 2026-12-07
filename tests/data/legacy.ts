// Lấy mã hàm của bản cũ (src/legacy/panel.js) lúc chạy kiểm thử để so kết quả (differential).
// Hàm nằm trong một IIFE, thụt 2 dấu cách; hàm con của openProgress thụt 4. Một định nghĩa kéo dài tới trước dòng
// kế tiếp có cùng độ thụt mà không bắt đầu bằng } ) ].
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PANEL = fileURLToPath(new URL('../../src/legacy/panel.js', import.meta.url));
const LINES = readFileSync(PANEL, 'utf8').split('\n');

export function sliceDef(name: string, indent = 2, from = 0): string {
  const pad = ' '.repeat(indent);
  const re = new RegExp(`^${pad}(?:async\\s+)?(?:function\\s+${name}\\s*\\(|(?:const|let)\\s+${name}\\s*=)`);
  const start = LINES.findIndex((l, i) => i >= from && re.test(l));
  if (start < 0) throw new Error(`không thấy ${name} trong panel.js`);
  const stop = new RegExp(`^${pad}[^\\s})\\]]`);
  let end = start + 1;
  while (end < LINES.length && !stop.test(LINES[end]) && !(LINES[end].length && !LINES[end].startsWith(pad))) end++;
  // bỏ dòng trống / chú thích cuối
  return LINES.slice(start, end).join('\n');
}

/** Dòng (1-based) của định nghĩa – để kiểm `// gốc:` */
export function lineOf(name: string, indent = 2): number {
  const pad = ' '.repeat(indent);
  const re = new RegExp(`^${pad}(?:async\\s+)?(?:function\\s+${name}\\s*\\(|(?:const|let)\\s+${name}\\s*=)`);
  return LINES.findIndex((l) => re.test(l)) + 1;
}

/** Ngày giả: Date.now() và new Date() (không đối số) trả NOW */
export function fakeDate(NOW: number): DateConstructor {
  const D = Date;
  class FDate extends D {
    constructor(...a: any[]) {
      if (a.length) super(...(a as [any]));
      else super(NOW);
    }
    static now() {
      return NOW;
    }
  }
  return FDate as unknown as DateConstructor;
}

/**
 * Dựng các hàm bản cũ trong hộp cát. `names` = tên các định nghĩa (theo thứ tự), `pre` = mã khai báo giả (S, store…),
 * `env` = biến đưa vào. Trả đối tượng gồm các hàm theo `exportNames`.
 */
export function buildLegacy(parts: (string | [string, number])[], pre: string, env: Record<string, unknown>, exportNames: string[]): Record<string, any> {
  const body = parts.map((p) => (Array.isArray(p) ? sliceDef(p[0], p[1]) : sliceDef(p))).join('\n');
  const keys = Object.keys(env);
  const src = `${pre}\n${body}\nreturn { ${exportNames.join(', ')} };`;
  // eslint-disable-next-line no-new-func
  const fn = new Function(...keys, src);
  return fn(...keys.map((k) => env[k]));
}

// các định nghĩa cũ hay dùng
export const BASE = ['norm', 'idNorm', 'digitsOf', 'byTb', 'uniq', 'sameSet', 'khPairs', 'thuaKey', 'tbPairs'];
export const XL = ['XL_COLS', 'XL_OPT', 'XL_TB', 'XL_CHU', 'XL_THUA', 'XL_NOP', 'XL_KNOWN', 'xlCanon', 'XL_ALIAS', 'xlNorm', 'xlKeyOf', 'xlText', 'xlNum', 'xlId', 'cccdLech', 'csvUnwrap', 'csvCell', 'normArea'];
