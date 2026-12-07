// Đọc dữ liệu TB: JSON dán / file .json (tự sửa lỗi nhỏ), bảng tính (xlsx / csv / tsv / txt) dạng mỗi hàng một
// Người nộp / Chủ / Thửa. Chép từ panel.js 1.0.3 – giữ đúng đầu vào nhận, cách chuẩn hóa và câu báo lỗi.
import type { Tb, TbChu, TbThua } from '../shared/types';
import { csvUnwrap, decodeText, digitsOf, idNorm, norm, parseDelimited, uniq, xlNorm, xlNum, xlText } from './text';

/** Danh sách TB kèm báo cáo (bản cũ gắn thêm thuộc tính vào mảng) */
export type TbList = Tb[] & {
  fixed: number; // số diện tích đã đổi 56,5 → 56.5
  bad: string[]; // chỗ cần sửa
  autofix: string[]; // đã tự sửa / ghi chú
  errs?: string[]; // hàng lỗi bị bỏ (bảng tính)
  xl?: boolean; // đọc từ bảng tính
};

// gốc: panel.js:40 – bản Lục Nam: luôn theo flow Nghĩa Phương
export const isNP = (): boolean => true;

// gốc: panel.js:13 – giá trị tự điền theo xã / phường
export const XA_DEF = {
  vy: {
    ten: 'Phường Việt Yên',
    thoiHan: '50 năm',
    phuong: 'Phường Việt Yên (Phường Bích Động - Thị xã Việt Yên cũ)',
    quyTrinh: 'XA_KH2959',
    nguonGoc: 'Công nhận QSDĐ như giao đất không thu tiền sử dụng đất',
    datONguonGoc: 'Công nhận QSDĐ như giao đất có thu tiền sử dụng đất',
    datOThoiHan: 'Lâu dài',
    dieuKien: 'Chưa đủ điều kiện cấp giấy',
  },
  np: {
    ten: 'Xã Lục Nam',
    thoiHan: 'năm 2076',
    phuong: '7444',
    quyTrinh: 'BNI_XA_KH2959_DK_KCG',
    nguonGoc: '3',
    datONguonGoc: '2',
    datOThoiHan: 'Lâu dài',
    dieuKien: '3',
  },
};
// gốc: panel.js:47
export const XD = () => XA_DEF[isNP() ? 'np' : 'vy'];

// ---------------- JSON ----------------

// gốc: panel.js:7453 – lỗi JSON.parse → câu tiếng Việt có dòng, cột
export function explainJsonError(e: unknown, src: string): string {
  const m = String((e && (e as Error).message) || e);
  let line = 0;
  let col = 0;
  let mm = /line (\d+) column (\d+)/.exec(m);
  if (mm) {
    line = +mm[1];
    col = +mm[2];
  } else if ((mm = /position (\d+)/.exec(m))) {
    const before = src.slice(0, +mm[1]);
    line = before.split('\n').length;
    col = before.length - before.lastIndexOf('\n');
  } else if ((mm = /\.\.\."([\s\S]+?)"\.\.\./.exec(m) || /"([\s\S]{1,80}?)" is not valid JSON/.exec(m))) {
    const k = src.indexOf(mm[1]);
    if (k >= 0) {
      const tok = /Unexpected token '(.)'/.exec(m);
      const off = tok ? Math.max(0, mm[1].indexOf(tok[1])) : 0;
      const before = src.slice(0, k + off);
      line = before.split('\n').length;
      col = before.length - before.lastIndexOf('\n');
    }
  } else if (/end of JSON input/i.test(m)) {
    line = src.split('\n').length;
    col = (src.split('\n').pop() || '').length;
    return `JSON bị cụt ở cuối (dòng ${line}) – thiếu ngoặc đóng } hoặc ] (có thể chưa sao chép hết). Dán lại đủ nội dung rồi bấm lại.`;
  }
  if (!line) return 'JSON sai: ' + m;
  const lines = src.split('\n');
  const show = (n: number) => (lines[n - 1] || '').replace(/\s+/g, ' ').trim().slice(0, 90);
  return (
    `JSON sai ở dòng ${line}, cột ${col}: «${show(line)}»` +
    (line > 1 ? ` (dòng trước: «${show(line - 1)}»)` : '') +
    ' – thường do thiếu dấu phẩy cuối dòng trước, thiếu dấu ngoặc kép " hoặc thiếu ngoặc } ]. Sửa chỗ đó rồi bấm lại, hoặc kéo thả file .json do Claude gửi.'
  );
}

// gốc: panel.js:7489 – bỏ BOM, parse; lỗi thì tự sửa các lỗi thường gặp rồi thử lại
export function parseJsonLoose(txt: unknown): { j: any; fixes: string[] } {
  const src = String(txt ?? '').replace(/^﻿/, '').trim();
  if (!src) throw new Error('Chưa có dữ liệu.');
  try {
    return { j: JSON.parse(src), fixes: [] };
  } catch (e0) {
    const fixes: string[] = [];
    let t = src;
    const fix = (re: RegExp, to: string, what: string) => {
      const n = (t.match(re) || []).length;
      if (n) {
        t = t.replace(re, to);
        fixes.push(`${what} (${n} chỗ)`);
      }
    };
    fix(/,(\s*[}\]])/g, '$1', 'bỏ dấu phẩy thừa trước } ]');
    fix(/("\s*:\s*)(\d+),(\d{1,3})(?=\s*[,}\r\n])/g, '$1"$2.$3"', 'số thập phân viết dấu phẩy 56,5 → "56.5"');
    fix(/("|\d|true|false|null|[}\]])([ \t]*\r?\n\s*)(?=["{\[])/g, '$1,$2', 'thêm dấu phẩy còn thiếu cuối dòng');
    try {
      return { j: JSON.parse(t), fixes };
    } catch (e1) {}
    fix(/[“”„‟]/g, '"', 'đổi ngoặc kép kiểu Word “ ” thành "');
    try {
      return { j: JSON.parse(t), fixes };
    } catch (e2) {
      throw new Error(explainJsonError(e0, src));
    }
  }
}

// gốc: panel.js:2153 – diện tích: "56,5" → "56.5", "1.712,6" → "1712.6"; số mơ hồ → lỗi
export function normArea(s: unknown): { v?: string; err?: string } {
  const raw = String(s ?? '').trim().replace(/^="([\s\S]*)"$/, '$1').trim();
  const t = raw.replace(/\s+/g, '').replace(/(m²|m2)$/i, '');
  if (!t) return { err: 'chưa có diện tích' };
  if (/^\d{1,3}\.\d{3}$/.test(t) || /^\d{1,3}(\.\d{3})+$/.test(t))
    return { err: `diện tích “${raw}” – không rõ dấu chấm là hàng nghìn hay thập phân, sửa lại (vd 1225 hoặc 1.2)` };
  if (/^\d+(\.\d+)?$/.test(t)) return { v: t };
  if (/^\d+,\d{1,2}$/.test(t)) return { v: t.replace(',', '.') };
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(t)) return { v: t.replace(/\./g, '').replace(',', '.') };
  if (/^\d+,\d{3}$/.test(t)) return { err: `diện tích “${raw}” – không rõ dấu phẩy là hàng nghìn hay thập phân, sửa lại` };
  return { err: `diện tích “${raw}” không phải số` };
}

/**
 * JSON → danh sách TB. Nhận: mảng; {tb:[…]}; {data:[…]}; một đối tượng → [đối tượng].
 * Lưu ý: như bản cũ, sửa thẳng các đối tượng vừa parse (tb → chữ, diện tích).
 */
// gốc: panel.js:7518
export function parseData(txt: unknown): TbList {
  const pj = parseJsonLoose(txt);
  let j = pj.j;
  if (!Array.isArray(j)) j = Array.isArray(j.tb) ? j.tb : Array.isArray(j.data) ? j.data : [j];
  let fixed = 0;
  const bad: string[] = [];
  j.forEach((x: any, k: number) => {
    if (!x || x.tb == null || x.tb === '') throw new Error(`Mục thứ ${k + 1} thiếu trường "tb" (số thông báo)`);
    x.tb = String(x.tb);
    (x.thua || []).forEach((t: any) => {
      for (const key of ['dienTich', 'dienTichPL']) {
        if (t[key] == null || t[key] === '') continue;
        const a = normArea(t[key]);
        if (a.v && a.v !== String(t[key])) {
          t[key] = a.v;
          fixed++;
        } else if (a.err) bad.push(`TB ${x.tb} thửa ${t.soThua || '?'}/${t.soTo || '?'}: ${a.err}`);
      }
    });
  });
  j.fixed = fixed;
  j.bad = bad;
  j.autofix = pj.fixes;
  return j as TbList;
}

/**
 * Xã Lục Nam: số biên nhận = KH2959.07444.<tờ>.<thửa> của THỬA ĐẦU. Sửa TẠI CHỖ (như bản cũ) và trả lại chính mảng đó.
 * Bản cũ áp dụng mỗi lần đặt S.data (lúc khởi động, nạp, xóa, tab khác ghi).
 */
// gốc: panel.js:2233
export function npData<T>(arr: T): T {
  if (!isNP() || !Array.isArray(arr)) return arr;
  for (const x of arr as any[]) {
    if (!x || typeof x !== 'object') continue;
    const sb = String(x.soBienNhan || '');
    if (sb && !/2959\s*\.\s*07444\b/.test(sb)) continue; // số của xã khác (vd. 07777) – không đụng
    const t0 = (x.thua || []).find((t: any) => t && t.soTo && t.soThua);
    let to = t0 && String(t0.soTo).trim(),
      th = t0 && String(t0.soThua).trim();
    if (!t0) {
      const m = /kh\s*2959\.\d{5}\.(\d+[A-Za-z]?)\.(\d+[A-Za-z]?)/i.exec(String(x.soBienNhan || ''));
      if (m) [to, th] = [m[1], m[2]];
    }
    if (to && th) {
      const want = `KH2959.07444.${to}.${th}`;
      if (x.soBienNhan !== want) x.soBienNhan = want;
    }
  }
  return arr;
}

// ---------------- thửa / số biên nhận ----------------

// gốc: panel.js:2746
export const thuaKey = (t: TbThua): string => idNorm(t.soTo) + '|' + idNorm(t.soThua);

// gốc: panel.js:9604 – “KH 2959.07777.254.10-254.11…” → ["254|10", "254|11"]; không có số → null
export const khPairs = (s: unknown): string[] | null => {
  const m = /kh\s*2959\.\d{5}\.([\d.\-]+)/i.exec(String(s || ''));
  if (!m) return null;
  return m[1]
    .replace(/[.\-]+$/, '')
    .split('-')
    .map((p) => p.split('.').filter(Boolean))
    .filter((p) => p.length === 2)
    .map(([to, th]) => idNorm(to) + '|' + idNorm(th));
};

// gốc: panel.js:9723 – bộ thửa của TB: theo số biên nhận, không có thì theo danh sách thửa
export const tbPairs = (x: Tb | null | undefined): string[] => {
  const k = uniq(khPairs(x && x.soBienNhan) || []);
  return k.length ? k : uniq(((x && x.thua) || []).filter((t) => t && t.soTo && t.soThua).map(thuaKey));
};

// gốc: panel.js:473 – các TB có chung thửa (cùng tờ + thửa)
export function dupMap(data: Tb[]): Map<string, { tb: string; soThua: string; soTo: string }[]> {
  const by = new Map<string, string[]>();
  data.forEach((x) =>
    (x.thua || []).forEach((t) => {
      if (!String(t.soThua || '').trim() || !String(t.soTo || '').trim()) return;
      const k = idNorm(t.soTo) + '|' + idNorm(t.soThua);
      const a = by.get(k) || [];
      if (!a.includes(String(x.tb))) a.push(String(x.tb));
      by.set(k, a);
    })
  );
  const out = new Map<string, { tb: string; soThua: string; soTo: string }[]>();
  for (const [k, ids] of by) {
    if (ids.length < 2) continue;
    const [to, th] = k.split('|');
    ids.forEach((id) => {
      const arr = out.get(id) || [];
      ids.filter((o) => o !== id).forEach((o) => arr.push({ tb: o, soThua: th, soTo: to }));
      out.set(id, arr);
    });
  }
  return out;
}
// gốc: panel.js:496
export const dupText = (list: { tb: string; soThua: string; soTo: string }[]): string => {
  const g = new Map<string, string[]>();
  list.forEach((d) => g.set(d.tb, (g.get(d.tb) || []).concat(`${d.soThua}/${d.soTo}`)));
  return [...g].map(([tb, ts]) => `TB ${tb} (thửa ${ts.join(', ')})`).join('; ');
};

// gốc: panel.js:1884 – tên người nộp (không có thì chủ đầu)
export const whoOf = (x: Tb | null | undefined): string =>
  (x && ((x.nguoiNop && x.nguoiNop.hoTen) || (x.chu && x.chu[0] && x.chu[0].hoTen))) || '';

// gốc: panel.js:2922 – dữ liệu chủ còn thiếu
export function chuGaps(p: TbChu): string[] {
  const g: string[] = [];
  if (!digitsOf(p.soGiayTo)) g.push('số giấy tờ');
  if (!String(p.gioiTinh || '').trim()) g.push('giới tính');
  if (!String(p.namSinh || '').trim() && !/(\d{4})$/.test(String(p.ngaySinh || ''))) g.push('năm sinh');
  if (!String(p.diaChi || '').trim()) g.push('địa chỉ');
  return g;
}

// gốc: panel.js:2263 – MĐSD sẽ điền (Lục Nam giữ nguyên ONT)
export function thuaMdsd(t: TbThua): string {
  const m = String((t && t.mdsd) || '').trim();
  if (isNP()) return m;
  if (/^(ONT|ONT\s*[+,\/;&]\s*CLN|CLN\s*[+,\/;&]\s*ONT)$/i.test(m)) return 'ODT';
  return m;
}
// gốc: panel.js:2270
export function isDatO(t: TbThua): boolean {
  const m = thuaMdsd(t);
  return /^(ONT|ODT)\b/i.test(m) || /^dat o\b/.test(norm(m));
}
// gốc: panel.js:2278
const npVyDefault = (v: string) =>
  isNP() && [XA_DEF.vy.nguonGoc, XA_DEF.vy.datONguonGoc, XA_DEF.vy.thoiHan].some((x) => norm(x).replace(/\s+/g, '') === norm(v).replace(/\s+/g, ''));
// gốc: panel.js:2279
export function thuaNguonGoc(t: TbThua): string {
  let v = String((t && t.nguonGoc) || '').trim();
  if (npVyDefault(v)) v = '';
  if (isDatO(t) && (!v || norm(v) === norm(XD().nguonGoc))) return XD().datONguonGoc;
  return v || XD().nguonGoc;
}
// gốc: panel.js:2285
export function thuaThoiHan(t: TbThua): string {
  let v = String((t && t.thoiHan) || '').trim();
  if (npVyDefault(v)) v = '';
  const k = (s: string) => norm(s).replace(/\s+/g, '');
  if (isDatO(t) && (!v || k(v) === k(XD().thoiHan))) return XD().datOThoiHan;
  return v || XD().thoiHan;
}
// gốc: panel.js:2301
export function thuaErrors(t: TbThua, tb: Tb, who: string): string[] {
  const errs: string[] = [];
  if (!String(t.soThua || '').trim()) errs.push(`${who}: thiếu số thửa`);
  if (!String(t.soTo || '').trim()) errs.push(`${who}: thiếu số tờ`);
  const a = normArea(t.dienTich);
  if (a.err) errs.push(`${who}: ${a.err}`);
  if (t.dienTichPL) {
    const b = normArea(t.dienTichPL);
    if (b.err) errs.push(`${who} (diện tích PL): ${b.err}`);
  }
  if (!String(t.diaChi || (tb.nguoiNop && tb.nguoiNop.diaChi) || '').trim()) errs.push(`${who}: thiếu địa chỉ`);
  return errs;
}

// ---------------- bảng tính (mỗi hàng một Người nộp / Chủ / Thửa) ----------------

// gốc: panel.js:7745 – [khóa, tiêu đề] theo thứ tự xuất
export const XL_COLS: [string, string][] = [
  ['tb', 'TB'], ['dong', 'Dòng'], ['hoTen', 'Họ tên'], ['ngaySinh', 'Ngày sinh'], ['namSinh', 'Năm sinh'], ['gioiTinh', 'Giới tính'], ['loaiGiayTo', 'Loại giấy tờ'],
  ['soGiayTo', 'Số giấy tờ'], ['noiCap', 'Nơi cấp'], ['soTo', 'Số tờ'], ['soThua', 'Số thửa'], ['dienTich', 'Diện tích'],
  ['dienTichPL', 'Diện tích PL'], ['mdsd', 'MĐSD'], ['nguonGoc', 'Nguồn gốc'], ['thoiHan', 'Thời hạn'], ['diaChi', 'Địa chỉ'],
  ['soBienNhan', 'Số biên nhận'], ['diaChiTaiSan', 'Địa chỉ tài sản'], ['giayTo', 'Giấy tờ'], ['ghiChu', 'Ghi chú'],
  ['phuongXa', 'Phường/Xã'], ['quyTrinh', 'Quy trình'], ['dieuKienCapGiay', 'Điều kiện cấp giấy'], ['dangKyLanDau', 'Đăng ký lần đầu'],
  ['loaiDoiTuong', 'Loại đối tượng'], ['danToc', 'Dân tộc'], ['quocTich', 'Quốc tịch'], ['canXem', 'Cần xem'],
];
// gốc: panel.js:7753 – chỉ xuất khi có TB dùng
export const XL_OPT = ['ngaySinh', 'dienTichPL', 'phuongXa', 'quyTrinh', 'dieuKienCapGiay', 'dangKyLanDau', 'loaiDoiTuong', 'danToc', 'quocTich'];
// gốc: panel.js:7754 – ô của cả TB
export const XL_TB = ['soBienNhan', 'diaChiTaiSan', 'giayTo', 'ghiChu', 'phuongXa', 'quyTrinh', 'dieuKienCapGiay', 'dangKyLanDau'];
// gốc: panel.js:7755
export const XL_CHU = ['hoTen', 'ngaySinh', 'namSinh', 'gioiTinh', 'loaiGiayTo', 'soGiayTo', 'noiCap', 'diaChi', 'loaiDoiTuong', 'danToc', 'quocTich'];
// gốc: panel.js:7756 – thứ tự ô như dữ liệu JSON
export const XL_THUA = ['soThua', 'soTo', 'dienTich', 'dienTichPL', 'mdsd', 'diaChi', 'thoiHan', 'nguonGoc'];
// gốc: panel.js:7757
export const XL_NOP = ['hoTen', 'soGiayTo', 'diaChi'];
// gốc: panel.js:7758 – khóa bảng tính quản; khóa khác của bản cũ được giữ khi nạp
export const XL_KNOWN = new Set(['tb', 'nguoiNop', 'chu', 'thua', ...XL_TB]);

// gốc: panel.js:7760 – so nội dung hai TB: không kể thứ tự ô, ô trống / mảng rỗng, số = chữ
export const xlCanon = (o: unknown): string =>
  JSON.stringify(o, (k, v) => {
    if (v === '' || v == null || (Array.isArray(v) && !v.length)) return undefined;
    if (v && typeof v === 'object' && !Array.isArray(v)) return Object.fromEntries(Object.keys(v).sort().map((kk) => [kk, v[kk]]));
    return typeof v === 'number' ? String(v) : v;
  });

// gốc: panel.js:7767 – tên cột quen gọi (đã xlNorm) → khóa
export const XL_ALIAS: Record<string, string> = {
  'so tb': 'tb', 'tb so': 'tb', 'so thong bao': 'tb', 'loai dong': 'dong', 'ho va ten': 'hoTen', 'ten': 'hoTen', 'so cccd': 'soGiayTo',
  'cccd': 'soGiayTo', 'so dinh danh': 'soGiayTo', 'to': 'soTo', 'to ban do': 'soTo', 'so to ban do': 'soTo', 'thua': 'soThua',
  'thua so': 'soThua', 'dien tich m2': 'dienTich', 'muc dich': 'mdsd', 'muc dich su dung': 'mdsd', 'loai dat': 'mdsd',
  'mdsd cap giay': 'mdsd', 'so bn': 'soBienNhan', 'dia chi thua': 'diaChi', 'thoi han sd': 'thoiHan', 'nguon goc dat': 'nguonGoc',
};
// gốc: panel.js:7774
export const xlKeyOf = (h: unknown): string => {
  const n = xlNorm(h);
  if (!n) return '';
  const c = XL_COLS.find(([, lab]) => xlNorm(lab) === n);
  return c ? c[0] : XL_ALIAS[n] || '';
};

// gốc: panel.js:7783 – số giấy tờ từ Excel: bỏ cách / chấm / gạch; thêm số 0 đầu bị mất; số mũ thì báo
export function xlId(v: unknown, loai: unknown, who: string, notes: string[], bad: string[]): string {
  const t = xlText(v);
  if (!t) return '';
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(t)) {
    bad.push(`${who}: số giấy tờ “${t}” bị Excel đổi thành số mũ – định dạng cột Số giấy tờ là Văn bản (Text) rồi gõ lại`);
    return t;
  }
  let d = /^\d+\.0+$/.test(t) ? t.replace(/\.0+$/, '') : t.replace(/[\s.\-]/g, '');
  if (!/^\d+$/.test(d)) return t;
  if (d.length === 11 && (!loai || /can cuoc/.test(norm(loai)))) {
    notes.push(`${who}: số giấy tờ thiếu số 0 đầu (Excel bỏ mất) – đã thêm`);
    d = '0' + d;
  }
  return d;
}

/** CCCD 12 số: số thứ 4 = thế kỷ + giới tính, số 5–6 = năm sinh. `cccdThay` = cau-hinh.local.json “cccdThay” */
// gốc: panel.js:7799
export function cccdLech(p: TbChu, cccdThay: string[] = []): string[] {
  const d = digitsOf(p.soGiayTo);
  if (d.length !== 12 || cccdThay.includes(d)) return [];
  const g = +d[3];
  if (g > 3) return [];
  const year = (g < 2 ? '19' : '20') + d.slice(4, 6);
  const nam = g % 2 === 0;
  const out: string[] = [];
  const ns = String(p.namSinh || (/(\d{4})$/.exec(String(p.ngaySinh || '')) || [])[1] || '');
  if (/^\d{4}$/.test(ns) && ns !== year) out.push(`số CCCD ứng năm sinh ${year}, dữ liệu ghi ${ns}`);
  const gt = norm(p.gioiTinh || '');
  if (/^(nam|nu)$/.test(gt) && (gt === 'nam') !== nam) out.push(`số CCCD ứng giới tính ${nam ? 'Nam' : 'Nữ'}, dữ liệu ghi ${p.gioiTinh}`);
  return out;
}

// gốc: panel.js:7814 – các hàng của trang tính → danh sách TB kèm báo cáo; hàng lỗi thì bỏ hàng đó
export function tbsFromSheet(rows: unknown[][]): TbList {
  rows = (rows || []).map((r) => (r || []).map(csvUnwrap));
  let hi = -1;
  let map: string[] = null;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const keys = (rows[i] || []).map(xlKeyOf);
    if (keys.includes('tb') && keys.includes('dong')) {
      hi = i;
      map = keys;
      break;
    }
  }
  if (hi < 0) {
    const head = rows
      .slice(0, 10)
      .map((r) => (r || []).map(xlNorm).join('|'))
      .join('\n');
    if (/trang thai/.test(head)) throw new Error('đây là file tiến độ – nạp ở ☰ Tiến độ → “⬆ Nạp tiến độ…”');
    throw new Error('không thấy hàng tiêu đề có cột “TB” và cột “Dòng” – dùng file mẫu (nút “⬇ Xuất CSV”)');
  }
  type Acc = { tb: string; chu: any[]; thua: any[]; tbv: Record<string, string>; nop: any };
  const by = new Map<string, Acc>();
  const errs: string[] = [];
  const notes: string[] = [];
  const bad: string[] = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const v: Record<string, string> = {};
    map.forEach((k, j) => {
      if (k && k !== 'canXem' && !v[k]) v[k] = xlText(r[j]);
    });
    if (!Object.values(v).some(Boolean)) continue; // hàng trống
    const where = `hàng ${i + 1}`;
    const tb = xlNum(v.tb).replace(/^tb\s*/i, '');
    if (!tb) {
      errs.push(`${where}: thiếu số TB – bỏ hàng`);
      continue;
    }
    const d = xlNorm(v.dong);
    const kind = /^nguoi nop/.test(d) ? 'nop' : /^chu\b/.test(d) ? 'chu' : /^thua\b/.test(d) ? 'thua' : /^(tb|ho so|chung)?$/.test(d) ? 'tb' : '';
    if (!kind) {
      errs.push(`${where} (TB ${tb}): cột Dòng ghi “${v.dong}” – không hiểu (ghi Người nộp / Chủ / Thửa), bỏ hàng`);
      continue;
    }
    let o = by.get(tb);
    if (!o) by.set(tb, (o = { tb, chu: [], thua: [], tbv: {}, nop: null }));
    XL_TB.forEach((k) => {
      if (!v[k]) return;
      if (!o.tbv[k]) o.tbv[k] = v[k];
      else if (o.tbv[k] !== v[k]) notes.push(`TB ${tb}: ô “${XL_COLS.find((c) => c[0] === k)[1]}” ghi khác nhau ở nhiều hàng – lấy hàng đầu`);
    });
    const pick = (keys: string[]) => Object.fromEntries(keys.filter((k) => v[k]).map((k) => [k, v[k]]));
    if (kind === 'nop') o.nop = pick(XL_NOP);
    else if (kind === 'chu') o.chu.push(pick(XL_CHU));
    else if (kind === 'thua') o.thua.push(pick(XL_THUA));
  }
  const items: any[] = [];
  let fixed = 0;
  for (const o of by.values()) {
    const x: any = { tb: o.tb };
    XL_TB.forEach((k) => {
      if (!o.tbv[k]) return;
      x[k] = k === 'giayTo' ? o.tbv[k].split(/\s*[;\n]\s*/).filter(Boolean) : o.tbv[k];
    });
    x.chu = o.chu.map((p, i) => {
      const who = `TB ${o.tb} chủ ${i + 1}`;
      const q = { ...p };
      if (q.soGiayTo) q.soGiayTo = xlId(q.soGiayTo, q.loaiGiayTo, who, notes, bad);
      if (q.ngaySinh) {
        // ô ngày của Excel: số seri → dd/mm/yyyy; “1962-09-09” → 09/09/1962; d/m/yyyy → thêm số 0
        const t = xlText(q.ngaySinh);
        let d: number[] = null;
        if (/^\d{4,5}(\.\d+)?$/.test(t)) {
          const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 86400000);
          d = [dt.getUTCDate(), dt.getUTCMonth() + 1, dt.getUTCFullYear()];
        } else {
          const a = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(t);
          const b = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
          if (a) d = [+a[1], +a[2], +a[3]];
          else if (b) d = [+b[3], +b[2], +b[1]];
        }
        if (d && d[0] >= 1 && d[0] <= 31 && d[1] >= 1 && d[1] <= 12) {
          q.ngaySinh = `${String(d[0]).padStart(2, '0')}/${String(d[1]).padStart(2, '0')}/${d[2]}`;
          if (!q.namSinh) q.namSinh = String(d[2]);
        } else bad.push(`${who}: ngày sinh “${t}” không đọc được (ghi dd/mm/yyyy)`);
      }
      if (q.namSinh) {
        const ns = xlNum(q.namSinh);
        const m = /(\d{4})$/.exec(ns);
        q.namSinh = m ? m[1] : ns;
        if (!m) bad.push(`${who}: năm sinh “${ns}” không phải 4 chữ số`);
      }
      if (q.gioiTinh) {
        const g = norm(q.gioiTinh);
        q.gioiTinh = g === 'nam' ? 'Nam' : /^nu$/.test(g) ? 'Nữ' : q.gioiTinh;
      }
      return q;
    });
    x.thua = o.thua.map((t, i) => {
      const q = { ...t };
      if (q.soTo) q.soTo = xlNum(q.soTo);
      if (q.soThua) q.soThua = xlNum(q.soThua);
      for (const key of ['dienTich', 'dienTichPL']) {
        if (!q[key]) continue;
        const a = normArea(q[key]);
        if (a.v && a.v !== q[key]) {
          q[key] = a.v;
          fixed++;
        } else if (a.err) bad.push(`TB ${o.tb} thửa ${i + 1} (${q.soThua || '?'}/${q.soTo || '?'}): ${a.err}`);
      }
      return q;
    });
    if (o.nop) {
      const n = { ...o.nop };
      if (n.soGiayTo) n.soGiayTo = xlId(n.soGiayTo, '', `TB ${o.tb} người nộp`, notes, bad);
      x.nguoiNop = n;
    } else if (x.chu[0]) {
      x.nguoiNop = { hoTen: x.chu[0].hoTen, soGiayTo: x.chu[0].soGiayTo, diaChi: x.chu[0].diaChi };
      notes.push(`TB ${o.tb}: không có hàng Người nộp – lấy chủ thứ nhất`);
    }
    items.push(x);
  }
  const out = items as TbList;
  out.fixed = fixed;
  out.bad = bad;
  out.autofix = notes;
  out.errs = errs;
  out.xl = true;
  return out;
}

// ---------------- nhận diện file ----------------

// gốc: panel.js:8026
export const isSheetFile = (f: { name: string; type?: string }): boolean =>
  /\.(csv|tsv|txt)$/i.test(f.name) || (!/\.json$/i.test(f.name) && /text\/csv|tab-separated/.test(f.type || ''));
// gốc: panel.js:8027 – nhận cả .xlsb (bản cũ cũng nhận, nhưng không đọc được)
export const isXlsxFile = (f: { name: string }): boolean => /\.xls[xmb]?$/i.test(f.name) && !/\.xls$/i.test(f.name);
// gốc: panel.js:8028
export const XLSX_NO = 'file Excel đời cũ (.xls) – mở bằng Excel, “Lưu thành” Excel Workbook (.xlsx) rồi nạp lại';

// gốc: panel.js:8029 – file chữ (csv / tsv / txt); file Excel đổi đuôi (PK / D0 CF) → XLSX_NO
export function csvRows(buf: ArrayBuffer | Uint8Array): string[][] {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if ((u8[0] === 0x50 && u8[1] === 0x4b) || (u8[0] === 0xd0 && u8[1] === 0xcf)) throw new Error(XLSX_NO);
  return parseDelimited(decodeText(u8));
}

