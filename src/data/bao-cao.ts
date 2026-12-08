// Báo cáo “Bàn giao Kê khai đăng ký”: điền đúng mẫu nhập của hệ thống (trang BanGiaoKeKhai) từ dữ liệu + tiến độ.
// Mẫu: dòng 1 tiêu đề (gộp A–J), dòng 2 tên 24 cột (không đổi tên, không đổi thứ tự), dữ liệu từ dòng 3, mỗi thửa một dòng.
// Tiện ích điền 10 cột đầu; 14 cột sau (Số phát hành … Lỗi lấy thông tin đăng ký) là của hệ thống, để trống.
import { normArea } from './tb-parse';
import { stamp } from './text';
import { XS, xlSerial, xlSerialOf, xlsxFile } from './xlsx-write';
import type { XCell } from './xlsx-write';
import type { StageRec, Tb, TbThua } from '../shared/types';

export const BC_SHEET = 'BanGiaoKeKhai';

/** Tên cột ở dòng 2 – chép đúng từng chữ của mẫu */
export const BC_COLS: string[] = [
  'STT',
  'Mã xã 2 cấp',
  'Số biên nhận',
  'Ngày tiếp nhận',
  'Ngày thông báo',
  'Họ và tên chủ sử dụng',
  'Số hiệu tờ trên bản đồ địa chính (2 cấp)',
  'Số thứ tự thửa trên bản đồ địa chính (2 cấp)',
  'Diện tích thửa đất',
  'Loại đất',
  'Số phát hành',
  'Số vào sổ',
  'Ngày vào sổ',
  'Trạng thái xử lý',
  'Kết quả cập nhật',
  'Ghi chú',
  'Lỗi cập nhật VBDLIS',
  'Ghi chú kiểm tra thông tin',
  'Ghi chú kiểm tra hồ sơ quét',
  'Ghi chú kiểm tra AI file quét',
  'Ghi chú kiểm tra OCR tự động',
  'Lỗi Nhóm 2',
  'Trạng thái lấy thông tin đăng ký',
  'Lỗi lấy thông tin đăng ký',
];

const BC_WIDTHS = [6, 12, 24, 15, 15, 28, 12, 12, 13, 10, 14, 12, 13, 16, 16, 30, 24, 28, 28, 28, 28, 14, 22, 24];

/** Tên nơi trong tiêu đề, theo mã xã 2 cấp */
const BC_NOI: Record<string, string> = { '07444': 'phường Lục Nam, TP Bắc Ninh' };

export interface BcOpts {
  /** 'xong' = chỉ hồ sơ đã trả (mặc định), 'tatca' = mọi TB đã nạp */
  chi?: 'xong' | 'tatca';
  /** Ngày thông báo cho mọi dòng, dạng yyyy-mm-dd (ô chọn ngày) hoặc dd/mm/yyyy; trống thì bỏ trống cột */
  ngayTB?: string;
  /** câu lỗi cuối của từng TB (khóa vdnErr) – ghi kèm lý do ở sheet Hoãn - lỗi */
  err?: Record<string, { at: number; text: string }> | null;
}

export interface BcRow {
  tb: string;
  maXa: string;
  soBienNhan: string;
  /** số seri Excel, null = trống */
  ngayTN: number | null;
  ngayTB: number | null;
  hoTen: string;
  soTo: string | number;
  soThua: string | number;
  dienTich: number | null;
  loaiDat: string;
}

/** Hồ sơ đã trả xong (bước 5) và không đang tạm hoãn */
export const bcXong = (s: StageRec | null | undefined): boolean => !!s && !s.hoan && !!(s.xong || s.tra);

const idNorm = (s: unknown): string => {
  const t = String(s ?? '').trim();
  return /^\d+$/.test(t) ? String(parseInt(t, 10)) : t.toLowerCase();
};
const pair = (t: TbThua): string => idNorm(t.soTo) + '|' + idNorm(t.soThua);
const numOr = (s: unknown): string | number => {
  const t = String(s ?? '').trim();
  return /^\d+$/.test(t) ? parseInt(t, 10) : t;
};

/** “KH 2959.07444.38.11” → { dau: 'KH2959.07444', maXa: '07444' } */
export function bcPrefix(soBienNhan: unknown): { dau: string; maXa: string } | null {
  const m = /kh\s*(\d{4})\s*\.\s*(\d{5})\b/i.exec(String(soBienNhan ?? ''));
  return m ? { dau: `KH${m[1]}.${m[2]}`, maXa: m[2] } : null;
}

/** Mã loại đất: “LUC”, “Đất trồng lúa (LUC)” → LUC; không nhận ra thì giữ nguyên chữ */
export function bcLoaiDat(mdsd: unknown): string {
  const t = String(mdsd ?? '').replace(/\s+/g, ' ').trim();
  if (!t || /^[A-Z]{3}(\s*[+,;]\s*[A-Z]{3})*$/.test(t)) return t;
  const m = /\(([A-Z]{3})\)/.exec(t);
  return m ? m[1] : t;
}

/** yyyy-mm-dd hoặc dd/mm/yyyy → số seri; không đọc được → null */
export function bcNgay(s: unknown): number | null {
  const t = String(s ?? '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  let y = 0, mo = 0, d = 0;
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t))) [d, mo, y] = [+m[1], +m[2], +m[3]];
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? xlSerial(y, mo, d) : null;
}

/** Các dòng báo cáo: mỗi thửa một dòng, theo thứ tự TB rồi thứ tự thửa. Thửa đã bỏ qua lúc nhập thì không đưa vào. */
export function baoCaoRows(data: Tb[], stage: Record<string, StageRec> | null | undefined, opts: BcOpts = {}): BcRow[] {
  const chi = opts.chi || 'xong';
  const ngayTB = bcNgay(opts.ngayTB);
  // TB thiếu số biên nhận: dùng đầu số có nhiều nhất trong dữ liệu
  const dem = new Map<string, number>();
  for (const x of data) {
    const p = bcPrefix(x.soBienNhan);
    if (p) dem.set(p.dau, (dem.get(p.dau) || 0) + 1);
  }
  const chung = [...dem.entries()].sort((a, b) => b[1] - a[1])[0];
  const out: BcRow[] = [];
  for (const x of data) {
    const s = (stage && stage[String(x.tb)]) || {};
    if (chi === 'xong' && !bcXong(s)) continue;
    const p = bcPrefix(x.soBienNhan) || (chung ? bcPrefix(chung[0]) : null);
    const bo = new Set((s.boQua || []).map(String));
    const hoTen = String((x.chu && x.chu[0] && x.chu[0].hoTen) || (x.nguoiNop && x.nguoiNop.hoTen) || '').replace(/\s+/g, ' ').trim();
    for (const t of x.thua || []) {
      if (!t || !String(t.soTo ?? '').trim() || !String(t.soThua ?? '').trim()) continue;
      if (bo.has(pair(t))) continue;
      const to = numOr(t.soTo);
      const th = numOr(t.soThua);
      const a = normArea(t.dienTich);
      out.push({
        tb: String(x.tb),
        maXa: p ? p.maXa : '',
        soBienNhan: p ? `${p.dau}.${to}.${th}` : String(x.soBienNhan || '').trim(),
        ngayTN: s.tn ? xlSerialOf(s.tn) : null,
        ngayTB,
        hoTen,
        soTo: to,
        soThua: th,
        dienTich: a.v ? Number(a.v) : null,
        loaiDat: bcLoaiDat(t.mdsd),
      });
    }
  }
  return out;
}

/** Số TB và số thửa sẽ vào báo cáo, cho từng lựa chọn */
export function baoCaoCount(data: Tb[], stage: Record<string, StageRec> | null | undefined): { xong: { tb: number; thua: number }; tatca: { tb: number; thua: number } } {
  const dem = (chi: 'xong' | 'tatca') => {
    const r = baoCaoRows(data, stage, { chi });
    return { tb: new Set(r.map((x) => x.tb)).size, thua: r.length };
  };
  return { xong: dem('xong'), tatca: dem('tatca') };
}

/** Trang tính đúng mẫu: dòng 1 tiêu đề, dòng 2 tên cột, dữ liệu từ dòng 3 */
export function baoCaoSheet(rows: BcRow[]): XCell[][] {
  const maXa = (rows.find((r) => r.maXa) || { maXa: '' }).maXa;
  const title = 'Danh sách bàn giao Kê khai đăng ký' + (BC_NOI[maXa] ? ' ' + BC_NOI[maXa] : '');
  const c = (v: string | number | null): XCell => ({ v, s: XS.cell });
  const d = (v: number | null): XCell => ({ v, s: XS.date });
  return [
    [{ v: title, s: XS.title }],
    BC_COLS.map((v) => ({ v, s: XS.head })),
    ...rows.map((r, i) => [c(i + 1), c(r.maXa), c(r.soBienNhan), d(r.ngayTN), d(r.ngayTB), c(r.hoTen), c(r.soTo), c(r.soThua), c(r.dienTich), c(r.loaiDat)]),
  ];
}

// ---------- sheet “Hoãn - lỗi” (người dùng 08/12: báo cáo kèm 1 sheet các TB hoãn, lỗi; thay file “tb-loi-….csv” máy điền tự tải mỗi lượt chạy) ----------
export const BC_HOAN_SHEET = 'Hoãn - lỗi';
export const BC_HOAN_COLS = ['STT', 'TB', 'Số biên nhận', 'Người nộp', 'Số thửa', 'Tình trạng', 'Lý do / lỗi', 'Lúc'];
const BC_HOAN_WIDTHS = [6, 8, 24, 26, 8, 12, 90, 17];

export interface BcHoanRow {
  tb: string;
  soBienNhan: string;
  hoTen: string;
  soThua: number;
  tinhTrang: 'Tạm hoãn' | 'Lỗi';
  lyDo: string;
  at: number | null;
}

const two = (n: number) => String(n).padStart(2, '0');
const ngayGio = (ms: number | null): string => {
  if (!ms) return '';
  const d = new Date(ms);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
};

/** TB tạm hoãn hoặc còn lỗi chưa xử lý (bấm rồi chưa xác nhận, lệch ô, số biên nhận đã dùng…), theo thứ tự TB trong dữ liệu */
export function baoCaoHoanRows(data: Tb[], stage: Record<string, StageRec> | null | undefined, err?: BcOpts['err']): BcHoanRow[] {
  const out: BcHoanRow[] = [];
  for (const x of data) {
    const id = String(x.tb);
    const s = (stage && stage[id]) || {};
    const e = err && err[id];
    const lyDo: string[] = [];
    let at: number | null = null;
    let tinhTrang: BcHoanRow['tinhTrang'] = 'Lỗi';
    if (s.hoan) {
      tinhTrang = 'Tạm hoãn';
      at = Number(s.hoan.at) || null;
      lyDo.push(String(s.hoan.lyDo || 'không ghi lý do').trim());
      // câu lỗi thật của lần chạy làm TB tạm hoãn (ghi cùng lúc, chậm nhất 2 phút trước)
      if (e && e.text && e.at >= (s.hoan.at || 0) - 120000 && !lyDo[0].includes(e.text)) lyDo.push(e.text);
    } else if (!bcXong(s)) {
      const fwd = s.fwd;
      if (s.tnClick && !s.tn) lyDo.push('đã bấm Lưu hồ sơ, chưa thấy “Lưu hồ sơ thành công”');
      if (s.htClick && !s.don) lyDo.push('đã bấm Hoàn tất, chưa thấy “Lưu đơn đăng ký thành công”');
      if (fwd && fwd.bad && !s[fwd.k]) lyDo.push('đã bấm chuyển tiếp nhưng trang báo lỗi / chưa rõ');
      if (s.lech) lyDo.push(`lệch ${s.lech} ô so với dữ liệu`);
      if (s.daDung && !s.ld) lyDo.push('số biên nhận đã được dùng cho hồ sơ khác');
      if (lyDo.length) at = (e && e.at) || Number(s.htClick || s.tnClick || (fwd && fwd.at)) || null;
    }
    if (!lyDo.length) continue;
    const hoTen = String((x.nguoiNop && x.nguoiNop.hoTen) || (x.chu && x.chu[0] && x.chu[0].hoTen) || '').replace(/\s+/g, ' ').trim();
    const soThua = (x.thua || []).filter((t) => t && String(t.soTo ?? '').trim() && String(t.soThua ?? '').trim()).length;
    out.push({ tb: id, soBienNhan: String(x.soBienNhan || '').replace(/\s+/g, ''), hoTen, soThua, tinhTrang, lyDo: lyDo.join(' · '), at });
  }
  return out;
}

export function baoCaoHoanSheet(rows: BcHoanRow[]): XCell[][] {
  const c = (v: string | number | null): XCell => ({ v, s: XS.cell });
  return [
    [{ v: 'Hồ sơ tạm hoãn, lỗi', s: XS.title }],
    BC_HOAN_COLS.map((v) => ({ v, s: XS.head })),
    ...rows.map((r, i) => [c(i + 1), c(/^\d+$/.test(r.tb) ? Number(r.tb) : r.tb), c(r.soBienNhan), c(r.hoTen), c(r.soThua), c(r.tinhTrang), c(r.lyDo), c(ngayGio(r.at))]),
  ];
}

/** File báo cáo .xlsx; n = số dòng (thửa), tb = số hồ sơ, hoan = số TB ở sheet Hoãn - lỗi (sheet chỉ có khi > 0) */
export function baoCaoFile(
  data: Tb[],
  stage: Record<string, StageRec> | null | undefined,
  opts: BcOpts = {},
  now: Date = new Date()
): { name: string; bytes: Uint8Array<ArrayBuffer>; n: number; tb: number; hoan: number } {
  const rows = baoCaoRows(data, stage, opts);
  const hoan = baoCaoHoanRows(data, stage, opts.err);
  const sheets = [{ name: BC_SHEET, rows: baoCaoSheet(rows), merges: ['A1:J1'], widths: BC_WIDTHS, freeze: 2 }];
  if (hoan.length) sheets.push({ name: BC_HOAN_SHEET, rows: baoCaoHoanSheet(hoan), merges: ['A1:H1'], widths: BC_HOAN_WIDTHS, freeze: 2 });
  const bytes = xlsxFile(sheets, now);
  return { name: `BanGiaoKeKhai-${stamp(now)}.xlsx`, bytes, n: rows.length, tb: new Set(rows.map((r) => r.tb)).size, hoan: hoan.length };
}
