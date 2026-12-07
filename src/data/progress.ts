// Tiến độ: mức hiện cho bạn, bảng tiến độ (file Excel/CSV), sao lưu / nạp tiến độ, nạp trạng thái từ bảng Excel.
// Chép từ panel.js 1.0.3 – hàm thuần (tiến độ `stage` = giá trị khóa tbStage, dữ liệu `data` = tbData).
import type { Opts, Stage, StageRec, Tb, TplRec } from '../shared/types';
import { fmtIso, fmtTime, norm, stamp, utf16Tsv } from './text';
import { dupMap, dupText, whoOf } from './tb-parse';

export type StageMap = Record<string, StageRec>;

// gốc: panel.js:50
export const PANEL_VERSION = 'LN-1.0.3';

// gốc: panel.js:264 – chuỗi tự động: ○ chưa tiếp nhận → ◐ đã tiếp nhận → ✓ Xong; ⏸ hoãn
export const stageOf = (tb: { tb: unknown } | null | undefined, stage: StageMap): Stage => {
  const s = tb && stage[String(tb.tb)];
  return s && s.xong ? 'xong' : s && s.hoan ? 'hoan' : s && (s.tn || s.don) ? 'tn' : 'chua';
};
// gốc: panel.js:268
export const STAGE_ICON: Record<Stage, string> = { chua: '○', tn: '◐', xong: '✓', hoan: '⏸' };
// gốc: panel.js:272
export const STAGE_TEXT: Record<Stage, string> = { chua: 'Chưa xong', tn: 'Đã nhập nhưng chưa xong', xong: 'Xong', hoan: 'Tạm hoãn' };
// gốc: panel.js:273 – mức HIỆN cho bạn (4 mức): ◐ = đã chuyển lãnh đạo / chặng cuối mà chưa Trả hồ sơ
export const showStage = (tb: { tb: unknown } | null | undefined, stage: StageMap): Stage => {
  const st = stageOf(tb, stage);
  if (st === 'xong' || st === 'hoan') return st;
  const s = tb && stage[String(tb.tb)];
  return s && (s.ld || s.daDung || s.kd || s.kq || s.trk || s.sot || (s.fwd && (/^(trk|tra)$/.test(s.fwd.k) || (s.fwd.k === 'ld' && !s.fwd.bad && !s.fwd.tt))))
    ? 'tn'
    : 'chua';
};

// gốc: panel.js:294
export const FWD_LONG: Record<string, string> = {
  cv: 'Thực thi chuyển chuyên viên',
  ld: 'Thực thi chuyển lãnh đạo',
  trk: 'Thực thi chuyển bước Trả kết quả',
  tra: 'Thực hiện Trả hồ sơ',
  iso: 'Thực hiện Kết ISO',
  oth: 'Thực thi chuyển sang bước khác',
};
// gốc: panel.js:2503 – lãnh đạo đã trả về, chưa Trả hồ sơ
export const traPhase = (s: StageRec | null | undefined): boolean => !!s && !s.tra && !!(s.kq || s.trk || (s.fwd && /^(trk|tra)$/.test(s.fwd.k)));

/** Mức + dấu + các chỗ cần xem của một TB (giờ theo múi giờ máy) */
// gốc: panel.js:13353
export function progressInfo(x: Tb, data: Tb[], stage: StageMap): { st: Stage; s: StageRec; warn: string[] } {
  const s: StageRec = stage[String(x.tb)] || {};
  const d = dupMap(data).get(String(x.tb));
  const warn = [
    s.hoan && `tạm hoãn: ${s.hoan.lyDo || 'không ghi lý do'}`,
    s.boQua && s.boQua.length && `bỏ qua thửa ${s.boQua.map((k) => k.split('|').reverse().join('/')).join(', ')}`,
    d && `trùng thửa với ${dupText(d)}`,
    s.lech ? `lệch ${s.lech} ô` : '',
    s.tnClick && !s.tn && `đã bấm Lưu hồ sơ lúc ${fmtTime(s.tnClick)}, chưa thấy “Lưu hồ sơ thành công” – kiểm tra trên VBDLIS (hồ sơ có thể đã có)`,
    s.htClick && !s.don && `đã bấm Hoàn tất lúc ${fmtTime(s.htClick)}, chưa thấy “Lưu đơn đăng ký thành công” – kiểm tra đơn trên VBDLIS`,
    s.fwd &&
      !s[s.fwd.k] &&
      `đã bấm ${FWD_LONG[s.fwd.k] || 'chuyển tiếp'} lúc ${fmtTime(s.fwd.at)} nhưng chưa xác nhận${s.fwd.bad ? ' (trang báo lỗi / chưa rõ)' : ''} – xem lại trên VBDLIS`,
    s.ld && s.ldBy === 'suy' && !s.kq && 'chuyển lãnh đạo: tiện ích suy ra (không thấy câu báo thành công) – nên kiểm tra trên VBDLIS',
    s.cv && !s.ld && !s.fwd && 'đã chuyển chuyên viên, chưa chuyển lãnh đạo',
    s.daDung && !s.ld && !s.xong && `lúc ${fmtTime(s.daDung)} trang báo số biên nhận đã được dùng cho hồ sơ khác – hồ sơ đã có trên VBDLIS, nên kiểm tra`,
    traPhase(s) && !s.fwd && 'lãnh đạo đã trả về – chưa Trả hồ sơ',
    s.xong &&
      s.xongBy === 'ds' &&
      (s.ldUnk
        ? 'Xong suy ra: không thấy hồ sơ trong Danh sách hồ sơ thụ lý (chưa chắc đã trả hồ sơ) – 🤖 tìm lại mỗi 30 phút, hồ sơ hiện lại thì đổi về ◐ làm tiếp'
        : 'Xong suy ra: không còn hồ sơ trong Danh sách hồ sơ thụ lý – sai thì đổi ô Trạng thái về ◐'),
    s.sot &&
      (s.sot.dup
        ? `lúc ${fmtTime(s.sot.at)} kiểm lại: còn ${s.sot.dup} hồ sơ cùng số biên nhận trong Danh sách hồ sơ thụ lý – bạn xem`
        : s.sot.khac
        ? `lúc ${fmtTime(s.sot.at)} kiểm lại: còn hồ sơ cùng số trong Danh sách hồ sơ thụ lý nhưng có thể của TB khác / tiếp nhận sau – bạn xem`
        : s.sot.lai
        ? `lúc ${fmtTime(s.sot.at)} kiểm lại: hồ sơ vẫn còn trong Danh sách hồ sơ thụ lý dù đã đổi về ◐ làm lại một lần – bạn xem`
        : !s.xong && `đã ✓ Xong mà lúc ${fmtTime(s.sot.at)} kiểm lại vẫn còn hồ sơ trong Danh sách hồ sơ thụ lý – đã đổi về ◐ để làm tiếp`),
    s.xong && s.chkN >= 3 && s.chk >= s.xong && 'kiểm lại 3 lần chưa chắc (danh sách chưa rõ) – tiện ích thôi kiểm TB này',
    x.ghiChu ? `ghi chú: ${x.ghiChu}` : '',
  ].filter(Boolean) as string[];
  return { st: showStage(x, stage), s, warn };
}

// gốc: panel.js:13647 (tiêu đề của progressTsv)
export const PROGRESS_HEAD = ['TB', 'Trạng thái', 'Người nộp', 'Số thửa', 'Tiếp nhận lúc', 'Nhập đơn xong lúc', 'Chuyển lãnh đạo lúc', 'Xong lúc', 'Cần xem'];

/** Bảng tiến độ: hàng tiêu đề + mỗi TB một hàng; ô đã đổi Tab / xuống dòng thành dấu cách. `data` theo thứ tự hiện (byTb) */
// gốc: panel.js:13646 (progressTsv)
export function progressRows(data: Tb[], stage: StageMap): string[][] {
  const rows = data.map((x) => {
    const p = progressInfo(x, data, stage);
    return [x.tb, STAGE_TEXT[p.st], whoOf(x), (x.thua || []).length, fmtIso(p.s.tn), fmtIso(p.s.don), fmtIso(p.s.ld), fmtIso(p.s.xong), p.warn.join('; ')];
  });
  return [PROGRESS_HEAD, ...rows].map((r) => r.map((c) => String(c ?? '').replace(/[\t\r\n]+/g, ' ')));
}
// gốc: panel.js:13646 – chữ Tab / CRLF (nút “Sao chép”)
export const progressTsv = (data: Tb[], stage: StageMap): string => progressRows(data, stage).map((r) => r.join('\t')).join('\r\n');
// gốc: panel.js:13666 (downloadTsv) – file `tien-do-vbdlis-ln-<stamp>.csv` (UTF-16LE có BOM)
export const progressCsvFile = (data: Tb[], stage: StageMap, now: Date = new Date()) => ({
  name: `tien-do-vbdlis-ln-${stamp(now)}.csv`,
  bytes: utf16Tsv(progressTsv(data, stage)),
});

// ---------------- sao lưu tiến độ ----------------

// gốc: panel.js:795 – khóa cửa sổ (số hồ sơ / mã / ngày → '#')
export const winKey = (k: unknown): string =>
  String(k || '')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/kh\s*\d+(?:\s*[.\-]\s*\d+)+[.\-]*/g, '#')
    .replace(/\d+(?:\s*[.\-\/]\s*\d+){2,}/g, '#')
    .replace(/\d{4,}/g, '#')
    .replace(/\(\s*\d+\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// gốc: panel.js:1488
const PII_LAB = /(ho ten|ho va ten|so giay to|dinh danh|cccd|cmnd|can cuoc|dien thoai|email|dia chi|ngay sinh|nam sinh)/;
// gốc: panel.js:1489
const TAI_KHOAN = /\b[a-z]{2,8}\.[a-z0-9_]{3,}\b/i;

/** Mẫu tab Trường đưa vào file sao lưu: bỏ giá trị / mẫu có thể là dữ liệu cá nhân (tên người trong `data`, tài khoản, dãy số dài) */
// gốc: panel.js:1490
export function tplForBackup(all: Record<string, TplRec> | null | undefined, data: Tb[], opts: Opts = {}): { out: Record<string, TplRec>; dropped: number; droppedTpl: number } {
  let dropped = 0;
  let droppedTpl = 0;
  const out: Record<string, TplRec> = {};
  const names = [
    ...new Set(
      data
        .flatMap((x) => [x && x.nguoiNop && x.nguoiNop.hoTen, ...((x && x.chu) || []).map((c) => c && c.hoTen)])
        .filter(Boolean)
        .map((n) => norm(n))
        .filter((n) => n.split(' ').length >= 2)
    ),
  ];
  const accs = [opts.ctCV, opts.ctLD, opts.ctB4].filter(Boolean).map((a) => norm(a));
  const badS = (s: unknown) => {
    const raw = String(s || '');
    const v = norm(raw);
    return /\d{9,}/.test(raw) || /\bbgi\.[\w.]+/i.test(raw) || accs.some((a) => v.includes(a)) || names.some((n) => v.includes(n));
  };
  for (const [k, t] of Object.entries(all || {})) {
    if (!t || !Array.isArray(t.items)) continue;
    const isDlg = /^d:/.test(k) || /^d:/.test(t.titleKey || '');
    const legacyFull = /^w:/.test(k) && t.scope === 'modal' && /\d/.test(t.titleKey || '') && winKey(t.titleKey) !== t.titleKey;
    if (legacyFull || (isDlg && (badS(k) || badS(t.titleKey) || badS(t.name))) || badS(t.titleKey)) {
      droppedTpl++;
      continue;
    }
    const items = t.items
      .filter((x) => {
        if (!x.on && !x.key && badS(x.label)) {
          dropped++;
          return false;
        }
        return true;
      })
      .map((x) => {
        const y: any = {
          label: x.label,
          nth: x.nth || 0,
          kind: x.kind,
          key: x.key || '',
          kname: x.kname || '',
          ban: !!x.ban,
          on: !!x.on,
          src: x.src,
          by: x.by || '',
          loc: x.loc || null,
          ctl: x.ctl || null,
          multi: !!x.multi,
          vang: !!x.vang,
          locked: !!x.locked,
          uv: !!x.uv,
          amb: !!x.amb,
          lostTb: !!x.lostTb,
        };
        if (x.on && !x.ban && x.src !== 'tb' && x.val !== undefined) {
          const v = String(x.val);
          const acc = [opts.ctCV, opts.ctLD, opts.ctB4].filter(Boolean).some((a) => norm(v).includes(norm(a)));
          if (/\d{9,}/.test(v) || PII_LAB.test(norm(x.label)) || TAI_KHOAN.test(v) || acc || badS(v)) dropped++;
          else y.val = x.val;
        }
        return y;
      });
    const btns = (t.btns || [])
      .filter((b) => {
        if (!b.on) return false;
        if (/\d{9,}/.test(String(b.text || '') + String(b.key || '')) || [b.text, b.tip, b.ctx, b.row].some(badS)) {
          dropped++;
          return false;
        }
        return true;
      })
      .map((b) => ({
        text: b.text,
        key: b.key,
        nth: b.nth,
        id: b.id || '',
        tip: b.tip || '',
        row: b.row || '',
        rnth: b.rnth || 0,
        ctx: b.ctx || '',
        on: true,
        ord: b.ord || '',
        vang: !!b.vang,
        lock: b.lock === 'link' ? 'link' : '',
        off: !!b.off,
        pos: !!b.pos,
      }));
    const name = badS(t.name) ? (t.scope === 'page' ? 'Màn hình (tên đã ẩn)' : 'Cửa sổ (tên đã ẩn)') : t.name;
    out[k] = { key: t.key, name, base: t.base || '', scope: t.scope, titleKey: t.titleKey || '', dlg: !!t.dlg, items, btns, at: t.at || 0, kv: t.kv || 1 };
  }
  return { out, dropped, droppedTpl };
}

export interface ProgressBackup {
  loai: 'vbdlis-ln-tien-do';
  phienBan: string;
  luc: string; // ISO
  soTB: number;
  tienDo: StageMap;
  soMau: number;
  mauTruong: Record<string, TplRec>;
}

/**
 * Nội dung file sao lưu tiến độ (chỉ số TB + giờ + trạng thái, kèm mẫu tab Trường đã lọc).
 * File: `tien-do-vbdlis-ln-<stamp>.json`, ghi `JSON.stringify(obj, null, 1)`; sau đó bản cũ ghi `tbBakAt = Date.now()`.
 */
// gốc: panel.js:13425 (backupStage)
export function buildBackup(
  state: { stage: StageMap; tpl?: Record<string, TplRec>; data?: Tb[]; opts?: Opts },
  now: Date = new Date(),
  version: string = PANEL_VERSION
): { obj: ProgressBackup; name: string; text: string; dropped: number; droppedTpl: number } {
  const mt = tplForBackup(state.tpl, state.data || [], state.opts || {});
  const obj: ProgressBackup = {
    loai: 'vbdlis-ln-tien-do',
    phienBan: version,
    luc: now.toISOString(),
    soTB: Object.keys(state.stage).length,
    tienDo: state.stage,
    soMau: Object.keys(mt.out).length,
    mauTruong: mt.out,
  };
  return { obj, name: `tien-do-vbdlis-ln-${stamp(now)}.json`, text: JSON.stringify(obj, null, 1), dropped: mt.dropped, droppedTpl: mt.droppedTpl };
}

/** Chữ file sao lưu → phần tiến độ / mẫu. JSON sai → lỗi JSON.parse nguyên bản (như bản cũ); không phải file sao lưu → lỗi tiếng Việt */
// gốc: panel.js:13435 (đầu restoreStage)
export function parseBackup(text: string): { tienDo: StageMap; mauTruong: unknown; luc: string | undefined } {
  const j = JSON.parse(text);
  const inc = j && j.loai === 'vbdlis-ln-tien-do' ? j.tienDo : null;
  if (!inc || typeof inc !== 'object') throw new Error('không phải file sao lưu tiến độ của tiện ích (tien-do-vbdlis-ln-….json)');
  return { tienDo: inc, mauTruong: j.mauTruong, luc: j.luc };
}

/** Gộp tiến độ từ file sao lưu vào bản đang có: TB đã có dấu thì giữ, chỉ bổ sung phần thiếu (quy tắc của restoreStage) */
// gốc: panel.js:13442 (phần gộp của restoreStage)
export function mergeStage(latest0: StageMap | null | undefined, inc: StageMap): { stage: StageMap; add: number; upd: number } {
  const latest: StageMap = { ...(latest0 || {}) };
  let add = 0;
  let upd = 0;
  for (const [id, v] of Object.entries(inc)) {
    if (!v || typeof v !== 'object') continue;
    const cur = latest[id];
    if (!cur) {
      latest[id] = v;
      add++;
      continue;
    }
    const m: StageRec = { ...cur };
    const noX = (cur.sot && !cur.xong && +cur.sot.at) || +cur.dsNo || 0;
    ['tn', 'tnBy', 'don', 'donBy', 'lech', 'quet', 'quetBy', 'xong', 'xongBy', 'hoan', 'ack', 'boQua', 'cv', 'cvBy', 'ld', 'ldBy', 'kq', 'trk', 'trkBy', 'tra', 'traBy', 'daDung', 'kd'].forEach(
      (k) => {
        if (noX && /^(xong|xongBy|tra|traBy)$/.test(k) && Math.max(+v.xong || 0, +v.tra || 0) < noX) return;
        if (cur.sot && !cur.xong && /^(kq|trk|trkBy|kd)$/.test(k) && (+v[k === 'trkBy' ? 'trk' : k] || 0) < (+cur.sot.at || 0)) return;
        if (m[k] == null && v[k] != null) m[k] = v[k];
      }
    );
    if (m.fwd && m[m.fwd.k]) delete m.fwd;
    if (Array.isArray(v.nhap)) m.nhap = [...new Set([...(m.nhap || []), ...v.nhap])];
    if (m.hoan && Math.max(m.tn || 0, m.don || 0, m.quet || 0, m.xong || 0) > (m.hoan.at || 0)) delete m.hoan;
    if (m.xong && m.hoan) {
      if ((m.hoan.at || 0) > m.xong) {
        delete m.xong;
        delete m.xongBy;
      } else delete m.hoan;
    }
    if (m.tra && !m.xong && !m.hoan) {
      m.xong = m.tra;
      m.xongBy = 'auto';
    }
    if (JSON.stringify(m) !== JSON.stringify(cur)) {
      latest[id] = m;
      upd++;
    }
  }
  return { stage: latest, add, upd };
}

/**
 * Mẫu tab Trường trong file sao lưu: chỉ THÊM mẫu máy này chưa có; mẫu đã xóa sau lúc sao lưu không sống lại.
 * Chưa chuyển khóa mẫu sang bản 1.20 (tplMigrateAll của bộ máy mẫu – chưa chép): người gọi tự chạy nếu tplAdd > 0.
 */
// gốc: panel.js:1589 (phần gộp của tplRestore)
export function mergeTplRestore(
  cur0: Record<string, TplRec> | null | undefined,
  del: Record<string, number> | null | undefined,
  inc: unknown
): { tpl: Record<string, TplRec>; tplAdd: number; tplKeep: number } {
  const cur = { ...(cur0 || {}) };
  if (!inc || typeof inc !== 'object' || Array.isArray(inc)) return { tpl: cur, tplAdd: 0, tplKeep: 0 };
  const dl = del || {};
  let tplAdd = 0;
  let tplKeep = 0;
  for (const [k, t] of Object.entries(inc as Record<string, any>)) {
    if (/^(__proto__|constructor|prototype)$/.test(k) || !t || typeof t !== 'object' || t.key !== k || !Array.isArray(t.items) || !Array.isArray(t.btns || [])) continue;
    if (!/^(w:|d:|chu|thua|donDK|giayTo|bienNhan)/.test(k)) continue;
    if (cur[k]) {
      tplKeep++;
      continue;
    }
    if (dl[k] && dl[k] >= (t.at || 0)) continue;
    cur[k] = { ...t, btns: t.btns || [] };
    tplAdd++;
  }
  return { tpl: cur, tplAdd, tplKeep };
}

// ---------------- nạp trạng thái từ bảng Excel / CSV ----------------

// gốc: panel.js:13631 – chữ ô Trạng thái → mức; '' = ô trống (không đổi); null = không hiểu
export function stageFromText(v: unknown): Stage | '' | null {
  const raw = String(v ?? '').replace(/^\uFEFF/, '').trim();
  if (!raw) return '';
  if (/◐/.test(raw)) return 'tn';
  if (/⏸/.test(raw)) return 'hoan';
  if (/[✓✔]/.test(raw)) return 'xong';
  if (/○/.test(raw)) return 'chua';
  const t = norm(raw).replace(/[^a-z0-9? ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/ho.n th.nh/.test(t)) return 'xong';
  if (/t.m ho.n|^ho.n$/.test(t)) return 'hoan';
  if (/(^| ).a nh.p|nh.p nh.ng|chuy.n l.nh/.test(t)) return 'tn';
  if (/ch.a|ti.p nh.n/.test(t)) return 'chua';
  if (/^(da )?xong$|^xong |^x$/.test(t)) return 'xong';
  return null;
}

// gốc: panel.js:13903 – mốc tiến độ mới nhất của một TB
export const stageLatest = (s: StageRec | null | undefined): number =>
  !s
    ? 0
    : Math.max(
        0,
        ...['tn', 'don', 'quet', 'cv', 'ld', 'kq', 'trk', 'tra', 'xong', 'dsNo'].map((k) => +s[k] || 0),
        (s.hoan && +s.hoan.at) || 0,
        (s.sot && !s.xong && +s.sot.at) || 0
      );

export interface StageChange {
  id: string;
  from: Stage;
  to: Stage;
  lyDo: string;
}
export interface ProgressSheetPlan {
  name: string;
  change: StageChange[]; // sẽ đổi (đánh dấu tay)
  same: StageChange[]; // đã đúng
  miss: string[]; // TB không có trong dữ liệu
  bad: string[]; // ô Trạng thái không hiểu
  newer: string[]; // tiến độ mới hơn file → giữ nguyên
}

/**
 * Bảng Excel / CSV tiến độ → kế hoạch đổi. Hàng tiêu đề (10 hàng đầu) có cột “TB” + “Trạng thái” (cột “Cần xem” để lấy lý do tạm hoãn).
 * `fileAt` = lastModified của file (0 = không so). Việc đổi thật (applyStageTo → markStage) là của bộ máy.
 */
// gốc: panel.js:13905 (excelPlan)
export function parseProgressSheet(rows: unknown[][], data: Tb[], stage: StageMap, fileAt = 0, name = 'file Excel'): ProgressSheetPlan {
  const clean = (s: unknown) => norm(String(s ?? '').replace(/^\uFEFF/, ''));
  let hi = -1;
  let cTb = -1;
  let cSt = -1;
  let cNote = -1;
  for (let i = 0; i < Math.min(10, rows.length) && hi < 0; i++) {
    const r = rows[i] || [];
    const a = r.findIndex((c) => /^(tb|so tb|tb so|so thong bao|thong bao)$/.test(clean(c)));
    const b = r.findIndex((c) => /^(trang thai|tinh trang)$/.test(clean(c)));
    if (a >= 0 && b >= 0) {
      hi = i;
      cTb = a;
      cSt = b;
      cNote = r.findIndex((c) => /^can xem$/.test(clean(c)));
    }
  }
  if (hi < 0) throw new Error('không thấy hàng tiêu đề có cột “TB” và cột “Trạng thái” – dùng file tiện ích xuất ra (nút “⬇ Tải file Excel”)');
  const byId = new Map(data.map((x) => [String(x.tb), x]));
  const want = new Map<string, { v: Stage; lyDo: string }>();
  const miss: string[] = [];
  const bad: string[] = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const raw = String(r[cTb] ?? '').replace(/^\uFEFF/, '').trim();
    if (!raw) continue;
    const id = byId.has(raw) ? raw : /^\d+(\.0+)?$/.test(raw) ? String(parseInt(raw, 10)) : raw;
    if (!byId.has(id)) {
      miss.push(raw);
      continue;
    }
    const v = stageFromText(r[cSt]);
    if (v === '') continue;
    if (v === null) {
      bad.push(`TB ${id}: “${String(r[cSt]).slice(0, 30)}”`);
      continue;
    }
    const note = cNote >= 0 ? String(r[cNote] ?? '') : '';
    const m = /t[ạa]m ho[ãa]n:\s*([^;]*)/i.exec(note);
    want.set(id, { v, lyDo: m && !/không ghi lý do/i.test(m[1]) ? m[1].trim() : 'theo file Excel' });
  }
  const change: StageChange[] = [];
  const same: StageChange[] = [];
  const newer: string[] = [];
  for (const x of data) {
    const id = String(x.tb);
    const w = want.get(id);
    if (!w) continue;
    const now = showStage(x, stage);
    if (now === w.v) same.push({ id, from: now, to: w.v, lyDo: w.lyDo });
    else if (fileAt && stageLatest(stage[id]) > fileAt) newer.push(id);
    else change.push({ id, from: now, to: w.v, lyDo: w.lyDo });
  }
  return { name, change, same, miss, bad, newer };
}
