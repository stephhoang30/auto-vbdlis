// Xuất dữ liệu TB ra CSV (UTF-16LE có BOM, dấu Tab, CRLF, ô số ghi ="…") kèm cột “Cần xem”. Chép từ panel.js 1.0.3.
import type { Tb } from '../shared/types';
import { csvCell, digitsOf, sameSet, stamp, uniq, utf16Tsv } from './text';
import {
  XL_COLS, XL_OPT, XL_TB, cccdLech, chuGaps, dupMap, isDatO, khPairs, thuaErrors, thuaKey, thuaMdsd, thuaNguonGoc, thuaThoiHan,
} from './tb-parse';

export interface XlCheck {
  tb: string[];
  nop: string[];
  chu: string[][];
  thua: string[][];
}

/**
 * Các chỗ nên xem (chỉ nhắc). `all` = mọi TB đang có (để tìm thửa trùng – bản cũ dùng S.data),
 * `cccdThay` = cau-hinh.local.json “cccdThay”.
 */
// gốc: panel.js:7940
export function xlChecks(x: Tb, all: Tb[] = [x], cccdThay: string[] = []): XlCheck {
  const r: XlCheck = { tb: [], nop: [], chu: [], thua: [] };
  if (!String(x.soBienNhan || '').trim()) r.tb.push('thiếu Số biên nhận');
  else {
    const kp = uniq(khPairs(x.soBienNhan) || []);
    const tp = uniq((x.thua || []).filter((t) => t && t.soTo && t.soThua).map(thuaKey));
    if (kp.length && tp.length && !sameSet(kp, tp)) r.tb.push('Số biên nhận không khớp danh sách thửa');
  }
  if (!(x.thua || []).length) r.tb.push('chưa có thửa nào');
  if (!(x.chu || []).length) r.tb.push('chưa có chủ nào');
  const dup = dupMap(all).get(String(x.tb));
  if (dup && dup.length) r.tb.push('trùng thửa với ' + uniq(dup.map((d) => 'TB ' + d.tb)).join(', '));
  const n = x.nguoiNop || {};
  if (!String(n.hoTen || '').trim()) r.nop.push('thiếu họ tên người nộp');
  if (!String(n.diaChi || '').trim()) r.nop.push('thiếu địa chỉ người nộp');
  if (!digitsOf(n.soGiayTo)) r.nop.push('thiếu số giấy tờ người nộp');
  r.chu = (x.chu || []).map((p) => {
    const a: string[] = [];
    const g = chuGaps(p);
    if (g.length) a.push('thiếu ' + g.join(', '));
    const d = digitsOf(p.soGiayTo);
    if (d && d.length !== 12 && d.length !== 9) a.push(`số giấy tờ có ${d.length} chữ số`);
    return a.concat(cccdLech(p, cccdThay));
  });
  r.thua = (x.thua || []).map((t) => {
    const a = thuaErrors(t, x, '').map((s) => s.replace(/^:\s*/, '').trim());
    const md = String(t.mdsd || '').trim();
    if (!md) a.push('thiếu mục đích sử dụng');
    else if (thuaMdsd(t) !== md) a.push(`MĐSD ${md} sẽ nhập ${thuaMdsd(t)}`);
    if (isDatO(t)) {
      if (thuaNguonGoc(t) !== String(t.nguonGoc || '').trim()) a.push('đất ở: Nguồn gốc sẽ nhập “có thu tiền sử dụng đất”');
      if (thuaThoiHan(t) !== String(t.thoiHan || '').trim()) a.push('đất ở: Thời hạn sẽ nhập “Lâu dài”');
    }
    return a;
  });
  return r;
}

/** Bảng xuất: tiêu đề + mỗi TB một hàng Người nộp, các hàng Chủ, các hàng Thửa. Ô là giá trị gốc (chưa csvCell) */
// gốc: panel.js:7978
export function dataSheetRows(list: Tb[], all: Tb[] = list, cccdThay: string[] = []): { rows: unknown[][]; cols: [string, string][]; warn: number } {
  const has = (k: string) =>
    list.some((x) => (x[k] != null && x[k] !== '') || (x.chu || []).some((p) => p && p[k]) || (x.thua || []).some((t) => t && t[k]));
  const cols = XL_COLS.filter(([k]) => !XL_OPT.includes(k) || has(k));
  const rows: unknown[][] = [cols.map((c) => c[1])];
  let warn = 0;
  for (const x of list) {
    const ck = xlChecks(x, all, cccdThay);
    const tbv: Record<string, unknown> = {};
    XL_TB.forEach((k) => (tbv[k] = k === 'giayTo' ? (x.giayTo || []).join('; ') : x[k]));
    const line = (dong: string, o: Record<string, unknown>, cx: string[]) => {
      if (cx.length) warn++;
      rows.push(cols.map(([k]) => (k === 'tb' ? x.tb : k === 'dong' ? dong : k === 'canXem' ? cx.join('; ') : o[k] ?? '')));
    };
    const n = x.nguoiNop || {};
    line('Người nộp', { ...tbv, hoTen: n.hoTen, soGiayTo: n.soGiayTo, diaChi: n.diaChi }, [...ck.tb, ...ck.nop]);
    (x.chu || []).forEach((p, i) =>
      line(`Chủ ${i + 1}`, { ...p, namSinh: p.namSinh || (/(\d{4})$/.exec(String(p.ngaySinh || '')) || [])[1] || '' }, ck.chu[i] || [])
    );
    (x.thua || []).forEach((t, i) => line(`Thửa ${i + 1}`, t, ck.thua[i] || []));
  }
  return { rows, cols, warn };
}

/** Chữ của file CSV (trước khi mã UTF-16): ô csvCell, dấu Tab, CRLF */
export const dataCsvText = (rows: unknown[][]): string => rows.map((r) => r.map(csvCell).join('\t')).join('\r\n');

/**
 * ⬇ Xuất CSV: tên `du-lieu-tb-<YYYYMMDD-HHMM>.csv`, byte UTF-16LE có BOM (MIME text/csv).
 * Bản cũ tải luôn; ở đây trả byte cho người gọi tải.
 */
// gốc: panel.js:8018
export function exportDataCsv(data: Tb[], cccdThay: string[] = [], now: Date = new Date()): { name: string; bytes: Uint8Array<ArrayBuffer>; n: number; warn: number } {
  const { rows, warn } = dataSheetRows(data, data, cccdThay);
  return { name: `du-lieu-tb-${stamp(now)}.csv`, bytes: utf16Tsv(dataCsvText(rows)), n: data.length, warn };
}
