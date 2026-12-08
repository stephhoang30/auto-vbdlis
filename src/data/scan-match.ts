// Hàng chờ file quét (phần thuần): tên file → hồ sơ (số biên nhận KH 2959…, DDK / TBXN, thư mục “TB <số>”),
// hình dạng mục scanQ và giá trị khóa `scanF:<id>`, chọn file cho một hồ sơ. Chép từ panel.js 1.0.3.
import type { ScanFileBlob, ScanQEntry, Tb } from '../shared/types';
import { norm, uniq, sameSet } from './text';
import { isNP, khPairs, tbPairs } from './tb-parse';

export type ScanKind = 'don' | 'tbxn';

// gốc: panel.js:9730
export const SCANF = 'scanF:';
// gốc: panel.js:9801 – tối đa 80 MB một file
export const SCAN_MAX = 80 * 1024 * 1024;

// gốc: panel.js:9594
export const isScanFile = (f: { name: string; type?: string }): boolean =>
  /\.(pdf|jpe?g|png|tiff?)$/i.test(f.name) || /^(application\/pdf|image\/)/.test(f.type || '');
// gốc: panel.js:9596 – nhãn loại tập tin trên VBDLIS
export const SCAN_KIND: Record<ScanKind, string> = { don: 'Đơn đăng ký', tbxn: 'Thông báo xác nhận kết quả đăng ký' };
// gốc: panel.js:9597 – tên / nhãn → 'don' | 'tbxn' | ''
export const scanKindOf = (s: unknown): ScanKind | '' => {
  const n = ' ' + norm(s).replace(/[^a-z0-9]+/g, ' ') + ' ';
  if (/ ddk | don dang ky /.test(n)) return 'don';
  if (/ tbxn | thong bao xac nhan /.test(n)) return 'tbxn';
  return '';
};

// gốc: panel.js:9765 – tên rút gọn 8.3 của Windows (đường dẫn > 260 ký tự)
export const SHORT83 = /^[^\s.~]{1,6}~\d{1,6}(\.[^.\s]{1,3})?$/i;
// gốc: panel.js:9766
export const LONG_PATH = 'đường dẫn quá dài – Windows chỉ cho 260 ký tự (thư mục lồng nhiều tầng + tên file dài)';

// gốc: panel.js:9763 – 'f' + giờ (base36) + 5 ký tự ngẫu nhiên
export const newScanId = (now: number = Date.now(), rnd: number = Math.random()): string => 'f' + now.toString(36) + rnd.toString(36).slice(2, 7);
/** Giờ tạo của khóa `scanF:<id>` (0 = không đọc được) */
// gốc: panel.js:9945 (sweepScanOrphans)
export const scanKeyTime = (k: string): number => parseInt(k.slice(SCANF.length + 1, -5), 36) || 0;
/** Khóa `scanF:*` mồ côi cần dọn: không có trong hàng chờ và cũ hơn 10 phút (hoặc không đọc được giờ) */
// gốc: panel.js:9942 (sweepScanOrphans)
export const isScanOrphan = (k: string, queue: ScanQEntry[], now: number = Date.now()): boolean => {
  const keep = new Set(queue.map((x) => SCANF + x.id));
  if (!k.startsWith(SCANF) || keep.has(k)) return false;
  const t = parseInt(k.slice(SCANF.length + 1, -5), 36);
  return !t || now - t > 10 * 60 * 1000;
};

// gốc: panel.js:9736 – lọc hàng chờ đọc từ storage
export const validScanQ = (q: unknown): ScanQEntry[] =>
  Array.isArray(q) ? q.filter((x) => x && x.id && Array.isArray(x.pairs)) : [];

/** File đưa vào (File của trình duyệt có `__path` khi kéo thả thư mục, `webkitRelativePath` khi chọn thư mục) */
export interface ScanFileIn {
  name: string;
  size: number;
  type?: string;
  __path?: string;
  webkitRelativePath?: string;
}

export interface ScanMatch {
  ok: true;
  kind: ScanKind;
  pairs: string[];
  dirTb: string; // số TB của thư mục “TB <số>” ('' = không có)
  path: string;
  where: string;
}
export interface ScanReject {
  ok: false;
  reason: string; // câu báo như bản cũ (đã có tên file ở đầu)
  long: boolean; // vướng đường dẫn quá dài (tên 8.3)
}

/**
 * Một file → hồ sơ. `path` = đường dẫn tương đối (thư mục/…/tên), `data` = tbData.
 * Lục Nam (np): tên nhiều thửa chỉ lấy thửa đầu.
 */
// gốc: panel.js:9782 (thân vòng lặp của queueScanFiles)
export function matchScanFile(path: string, name: string, data: Tb[], size = 0, np: boolean = isNP()): ScanMatch | ScanReject {
  path = String(path || '').replace(/\\/g, '/');
  const dirs = path.split('/').slice(0, -1);
  const dm = dirs.map((d) => /^\s*tb\s*0*(\d+)\b/i.exec(d)).filter(Boolean).pop();
  const dirTb = dm ? dm[1] : '';
  const tbx = dirTb ? data.find((x) => String(x.tb) === dirTb) : null;
  const where = dirTb ? `TB ${dirTb}/${name}` : name;
  const kind = scanKindOf(name);
  let pairs = uniq(khPairs(name) || []);
  if (np && pairs.length > 1) pairs = pairs.slice(0, 1);
  const no = (reason: string, long = false): ScanReject => ({ ok: false, reason, long });
  if (!kind && SHORT83.test(name))
    return no(`${where} – Windows chỉ đưa tên rút gọn “${name}” vì ${LONG_PATH}: không biết số biên nhận, DDK hay TBXN`, true);
  if (!kind) return no(`${where} – tên file không có chữ DDK hoặc TBXN (không biết là Đơn đăng ký hay Thông báo xác nhận)`);
  if (size > SCAN_MAX) return no(`${where} – file quá lớn (${Math.round(size / 1048576)} MB)`);
  if (dirTb && !tbx) {
    if (!pairs.length) return no(`${where} – thư mục TB ${dirTb} không có trong dữ liệu và tên file không có số biên nhận`);
  } else if (tbx) {
    const want = tbPairs(tbx);
    if (!pairs.length) {
      if (!want.length) return no(`${where} – TB ${dirTb} chưa có số biên nhận trong dữ liệu, tên file cũng không có`);
      pairs = want;
    } else if (!pairs.every((p) => want.includes(p))) {
      return no(`${where} – số biên nhận trong tên file KHÔNG khớp số biên nhận của TB ${dirTb} (${tbx.soBienNhan || 'chưa có'}) – không lấy`);
    }
  } else if (!pairs.length) {
    return no(`${name} – tên phải có số biên nhận (KH 2959.07777.tờ.thửa…) hoặc nằm trong thư mục “TB <số>”, vd. “TB 1846/KH 2959.07777.254.13.DDK.pdf”`);
  }
  return { ok: true, kind: kind as ScanKind, pairs, dirTb, path, where };
}

/**
 * Cả lượt thả file: file nhận được (`good`), câu báo file bỏ (`bad`), số file vướng đường dẫn dài,
 * đếm DDK / TBXN theo thư mục TB (để nhắc thư mục thiếu một loại).
 */
// gốc: panel.js:9781 (vòng lặp đầu của queueScanFiles)
export function intakeScanFiles<F extends ScanFileIn>(
  files: Iterable<F> | ArrayLike<F>,
  data: Tb[],
  np: boolean = isNP()
): { good: { f: F; kind: ScanKind; pairs: string[]; dirTb: string; path: string }[]; bad: string[]; longN: number; byTbDir: Map<string, { don: number; tbxn: number }> } {
  const good: { f: F; kind: ScanKind; pairs: string[]; dirTb: string; path: string }[] = [];
  const bad: string[] = [];
  let longN = 0;
  const byTbDir = new Map<string, { don: number; tbxn: number }>();
  for (const f of Array.from(files as ArrayLike<F>)) {
    const path = String(f.__path || f.webkitRelativePath || '').replace(/\\/g, '/');
    const m = matchScanFile(path, f.name, data, f.size, np);
    if (m.ok === false) {
      bad.push(m.reason);
      if (m.long) longN++;
      continue;
    }
    good.push({ f, kind: m.kind, pairs: m.pairs, dirTb: m.dirTb, path });
    if (m.dirTb) {
      const o = byTbDir.get(m.dirTb) || { don: 0, tbxn: 0 };
      o[m.kind]++;
      byTbDir.set(m.dirTb, o);
    }
  }
  return { good, bad, longN, byTbDir };
}

/** (08/12, Phần 5 đợt 07/12: 11 đơn chưa ký số, VBDLIS báo “Tập tin …DDK.pdf chưa được ký số” ở Lưu kho – sau khi máy đã làm hết các bước trước)
 * PDF có chữ ký số: có từ điển chữ ký với khóa /ByteRange. Không có → đơn chưa ký, báo ngay lúc thả file */
export function pdfSigned(bytes: Uint8Array): boolean {
  const pat = [0x2f, 0x42, 0x79, 0x74, 0x65, 0x52, 0x61, 0x6e, 0x67, 0x65]; // “/ByteRange”
  const n = bytes.length - pat.length;
  outer: for (let i = 0; i <= n; i++) {
    if (bytes[i] !== 0x2f) continue;
    for (let j = 1; j < pat.length; j++) if (bytes[i + j] !== pat[j]) continue outer;
    return true;
  }
  return false;
}

// gốc: panel.js:9899 – thư mục TB thiếu DDK / TBXN
export const scanDirNotes = (byTbDir: Map<string, { don: number; tbxn: number }>): string[] =>
  [...byTbDir.entries()].filter(([, o]) => !o.don || !o.tbxn).map(([t, o]) => `TB ${t}: thiếu file ${!o.don ? 'DDK' : 'TBXN'}`);

// gốc: panel.js:9844 – một file trong hàng chờ = tên (chữ thường) + bộ số biên nhận
export const scanQKey = (name: unknown, pairs: string[] | null | undefined): string =>
  String(name || '').toLowerCase() + '|' + uniq(pairs || []).sort().join(',');

/** Đã có đúng file này (cùng tên + bộ thửa + dung lượng) trong hàng chờ → bỏ qua */
// gốc: panel.js:9846
export const isQueued = (q: ScanQEntry[], name: string, pairs: string[], size: number): boolean =>
  q.some((x) => scanQKey(x.name, x.pairs) === scanQKey(name, pairs) && x.size === size);

/** Mục scanQ của một file đã nhận */
// gốc: panel.js:9885
export function queueEntryFor(
  m: { kind: ScanKind; pairs: string[] },
  file: { name: string; size: number; type?: string },
  id: string,
  at: number = Date.now()
): ScanQEntry {
  return { id, name: file.name, size: file.size, type: file.type || 'application/pdf', kind: m.kind, pairs: m.pairs, at };
}

/** Giá trị khóa `scanF:<id>` */
// gốc: panel.js:9852
export const scanFileValue = (type: string | undefined, b64: string): ScanFileBlob => ({ t: type || 'application/pdf', b: b64 });

/**
 * Ghi các mục mới vào hàng chờ (đọc bản mới nhất `q`): mục y hệt đã có → bỏ (xóa nội dung vừa lưu);
 * cùng tên + bộ thửa mà khác dung lượng → thay bản cũ (xóa nội dung cũ). Trả hàng chờ mới + id nội dung cần xóa.
 */
// gốc: panel.js:9871 (hàm truyền vào editScanQ của queueScanFiles)
export function mergeScanQ(
  q: ScanQEntry[],
  entries: ScanQEntry[]
): { queue: ScanQEntry[]; dropIds: string[]; added: number; replaced: number; same: number } {
  const dropIds: string[] = [];
  let added = 0;
  let replaced = 0;
  let same = 0;
  for (const e of entries) {
    const nm = scanQKey(e.name, e.pairs);
    if (q.some((x) => scanQKey(x.name, x.pairs) === nm && x.size === e.size)) {
      dropIds.push(e.id);
      same++;
      continue;
    }
    const old = q.filter((x) => scanQKey(x.name, x.pairs) === nm);
    if (old.length) {
      dropIds.push(...old.map((x) => x.id));
      q = q.filter((x) => !old.includes(x));
      replaced++;
    }
    q = [...q, e];
    added++;
  }
  return { queue: q, dropIds, added, replaced, same };
}

export interface ScanPick {
  don: ScanQEntry | null;
  tbxn: ScanQEntry | null;
  extra: ScanQEntry[]; // bản trùng
  partial: ScanQEntry[]; // chỉ khớp một phần – không lấy
  conflict: ScanQEntry[]; // cùng bộ thửa mà khác dung lượng – không đoán
}

/** Chọn file từng loại cho hồ sơ có bộ thửa `pairs` (đúng bộ / tên dài bị chia nhiều phần / một phần) */
// gốc: panel.js:9972
export function scanPick(pairs: string[], q: ScanQEntry[]): ScanPick {
  const want = uniq(pairs);
  const out: ScanPick = { don: null, tbxn: null, extra: [], partial: [], conflict: [] };
  for (const kind of ['don', 'tbxn'] as const) {
    const cands = q.filter((x) => x.kind === kind && x.pairs.length && x.pairs.every((p) => want.includes(p)));
    const exact = cands.filter((x) => sameSet(x.pairs, want));
    if (exact.length) {
      if (new Set(exact.map((x) => x.size)).size > 1) {
        out.conflict.push(...exact);
        continue;
      }
      const newest = exact.slice().sort((a, b) => (b.at || 0) - (a.at || 0))[0];
      out[kind] = newest;
      out.extra.push(...exact.filter((x) => x !== newest));
      continue;
    }
    const parts = cands.slice(0, 12);
    let best: ScanQEntry[] = null;
    for (let m = 1; m < 1 << parts.length; m++) {
      const sel = parts.filter((_, i) => m & (1 << i));
      if (sel.length < 2 || (best && sel.length >= best.length)) continue;
      if (new Set(sel.map((x) => x.size)).size > 1) continue;
      const all = sel.flatMap((x) => uniq(x.pairs));
      if (all.length === want.length && new Set(all).size === all.length) best = sel;
    }
    if (best) {
      const first = best.find((x) => x.pairs.includes(want[0])) || best[0];
      out[kind] = first;
      out.extra.push(...best.filter((x) => x !== first));
    } else out.partial.push(...cands);
  }
  return out;
}

// gốc: panel.js:9965 – có đủ DDK + TBXN, không xung đột
export const hasScanFor = (pairs: string[], q: ScanQEntry[]): boolean => {
  const p = scanPick(pairs, q);
  return !!(p.don && p.tbxn) && !p.conflict.length;
};

/** Nhóm hàng chờ theo hồ sơ để hiện (TB trong dữ liệu trước, theo số) */
// gốc: panel.js:10008
export function scanGroups(q: ScanQEntry[], data: Tb[]): { key: string; tb: string; items: ScanQEntry[] }[] {
  const g = new Map<string, { key: string; tb: string; items: ScanQEntry[] }>();
  for (const x of q) {
    const t = data.find((y) => {
      const tp = tbPairs(y);
      return tp.length && x.pairs.every((p) => tp.includes(p));
    });
    const key = t ? 'TB ' + t.tb : x.name.replace(/\.(ddk|tbxn)\.[a-z0-9]+$/i, '');
    if (!g.has(key)) g.set(key, { key, tb: t ? String(t.tb) : '', items: [] });
    g.get(key).items.push(x);
  }
  return [...g.values()].sort(
    (a, b) => (a.tb ? 0 : 1) - (b.tb ? 0 : 1) || (a.tb && b.tb ? Number(a.tb) - Number(b.tb) : a.key < b.key ? -1 : 1)
  );
}

// ---------- base64 (bản cũ đọc bằng FileReader.readAsDataURL rồi bỏ phần đầu; atob khi lấy lại) ----------
export function bytesToB64(u8: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000) as unknown as number[]);
  return btoa(s);
}
// gốc: panel.js:9956 (scanFileOf)
export function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
