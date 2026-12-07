// Vai trò Lãnh đạo: từ dấu hồ sơ của máy điền (Live.ldv) → số liệu, thẻ hồ sơ đang làm, hàng chờ, danh sách.
// Thuần (không DOM, không chrome.*) để kiểm thử.
import { khPairs, tbPairs, whoOf } from '../data';
import type { LdItem, LdLive } from './protocol';
import { stepsDone } from './steps';
import type { StageRec, Tb } from './types';

export const LD_STEPS = ['Mở', 'Ký duyệt', 'Chuyển tiếp', 'Chọn người', 'Kiểm tra'] as const;
const PHASE_AT: Record<string, number> = { open: 0, qt: 1, ct: 2, ch: 3, kt: 4 };

export type LdKind = 'cho' | 'lam' | 'wait' | 'loi' | 'ok';
export type LdFilter = 'all' | 'cho' | 'ok' | 'loi';

export interface LdRow {
  key: string;
  so: string;
  tb: string | null;
  who: string;
  /** tờ.thửa · n thửa */
  sub: string;
  kind: LdKind;
  tag: string;
  msg: string;
  cur: boolean;
  /** để tìm: TB, tên, số biên nhận, tờ.thửa (đã bỏ dấu) */
  hay: string;
  /** dòng lấy từ tiến độ chung (máy lãnh đạo chưa thấy hồ sơ này trong phiên): chỉ hiện ở Danh sách */
  tu?: boolean;
}

export interface LdStep {
  label: string;
  state: 'done' | 'now' | 'ask' | 'todo';
}

export interface LdCur {
  key: string;
  so: string;
  tb: string | null;
  who: string;
  meta: string;
  steps: LdStep[];
}

export interface LdAsk {
  kind: 'wait' | 'block';
  text: string;
}

export interface LdView {
  ok: number;
  cho: number;
  loi: number;
  /** phần trăm đã duyệt trong (đã duyệt + chờ + lỗi) */
  pct: number;
  cur: LdCur | null;
  ask: LdAsk | null;
  /** hàng chờ ở màn Hồ sơ: hồ sơ chưa xong (trừ hồ sơ đang làm), rồi vài hồ sơ vừa duyệt */
  queue: LdRow[];
  queueN: number;
  /** mọi hồ sơ (màn Danh sách) */
  rows: LdRow[];
  /** hết hồ sơ chờ: không có hồ sơ đang làm, không có hồ sơ chưa xong */
  idle: boolean;
  /** lúc máy điền tải lại danh sách (0 = không biết) */
  scanAt: number;
  to4: string;
}

export const fold = (s: unknown): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (ts: number): string => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const sameDay = (a: number, b: number) => !!a && new Date(a).toDateString() === new Date(b).toDateString();

/** TB có bộ tờ.thửa trùng đúng số biên nhận (như máy điền: một TB khớp thì mới nhận) */
export function tbOfSo(so: string, data: Tb[]): Tb | null {
  const p = [...new Set(khPairs(so) || [])].sort();
  if (!p.length) return null;
  const sig = p.join(',');
  const hit = data.filter((x) => [...new Set(tbPairs(x))].sort().join(',') === sig);
  return hit.length === 1 ? hit[0] : null;
}

/** “KH2959.07444.163.324” → “163.324” (thửa đầu) */
const firstPair = (so: string): string => {
  const p = (khPairs(so) || [])[0];
  return p ? p.replace('|', '.') : '';
};

function kindOf(x: LdItem): LdKind {
  if (x.st === 'ok') return 'ok';
  if (x.wait) return 'wait';
  if (x.st === 'lam') return 'lam';
  if (x.st === 'loi' || x.st === 'bo') return 'loi';
  return 'cho';
}

const ddmm = (ts: number): string => {
  const d = new Date(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};

function tagOf(x: LdItem, kind: LdKind, max: number, clock: (ts: number) => string, now: number): string {
  if (kind === 'ok') return x.okAt ? `✓ ${sameDay(x.okAt, now) ? clock(x.okAt) : ddmm(x.okAt)}` : '✓';
  if (kind === 'wait') return 'Chờ bạn';
  if (kind === 'lam') return 'Đang làm';
  if (kind === 'loi') return x.st === 'bo' ? 'Bỏ qua' : `Lỗi ${Math.min(x.n || 1, max)}/${max}`;
  return 'Chờ';
}

// thứ tự trong danh sách: đang làm, chờ bạn, đang chuyển, lỗi, chờ, bỏ qua, đã duyệt (mới trước)
const RANK = (r: LdRow, x: LdItem): number => (r.cur ? 0 : r.kind === 'wait' ? 1 : r.kind === 'lam' ? 2 : r.kind === 'loi' ? (x.st === 'bo' ? 5 : 3) : r.kind === 'cho' ? 4 : 6);

/**
 * TB của đợt mà máy lãnh đạo chưa thấy trong phiên (người dùng 05/12: danh sách lãnh đạo phải đủ cả đợt) → lấy theo tiến độ chung:
 * đã qua bước Duyệt → đã duyệt (giờ LĐ ký, không có thì mốc sau đó); đã chuyển LĐ mà chưa duyệt, không tạm hoãn → chờ ký.
 * TB chưa tới lãnh đạo / đang tạm hoãn trước bước Duyệt thì không có dòng.
 */
export function ldFromStage(data: Tb[], stage: Record<string, StageRec>, seen: Set<string>): LdItem[] {
  const out: LdItem[] = [];
  for (const t of data) {
    const id = String(t.tb);
    const s = stage[id];
    if (!s || seen.has(id)) continue;
    const d = stepsDone(s);
    const so = String(t.soBienNhan || '');
    const base = { key: 'tb:' + id, so, at: 0, okAt: 0, fwdAt: 0, n: 0, retryAt: 0, msg: '', wait: false };
    if (d[2]) out.push({ ...base, st: 'ok', okAt: Number(s.kd || s.kq || s.trk || s.tra || s.xong || s.ld) || 0 });
    else if (d[1] && !s.hoan) out.push({ ...base, st: 'cho', at: Number(s.ld) || 0 });
  }
  return out;
}

export function ldView(
  v: LdLive | null | undefined,
  data: Tb[],
  now = Date.now(),
  clock: (ts: number) => string = hhmm,
  stage?: Record<string, StageRec> | null
): LdView {
  const max = (v && v.max) || 3;
  const items = (v && v.items) || [];
  const curKey = v ? (v.cur && v.cur.key) || (v.tt && v.tt.key) || '' : '';

  const mkRow = (x: LdItem, tu: boolean) => {
    const t = tu ? data.find((y) => 'tb:' + y.tb === x.key) || null : tbOfSo(x.so || x.key, data);
    const n = t ? (t.thua || []).length : 0;
    const who = t ? whoOf(t) : '';
    let kind = kindOf(x);
    const cur = !!curKey && x.key === curKey && kind !== 'ok';
    if (cur && kind !== 'wait') kind = 'lam';
    const row: LdRow = {
      key: x.key,
      so: x.so || x.key,
      tb: t ? String(t.tb) : null,
      who,
      sub: [firstPair(x.so || x.key), n ? `${n} thửa` : ''].filter(Boolean).join(' · '),
      kind,
      tag: tagOf(x, kind, max, clock, now),
      msg: kind === 'loi' ? x.msg : '',
      cur,
      hay: fold([t ? t.tb : '', who, x.so, ...(khPairs(x.so) || []).map((p) => p.replace('|', '.'))].join(' ')),
    };
    if (tu) row.tu = true;
    return { row, x };
  };
  const live = items.map((x) => mkRow(x, false));
  const seen = new Set(live.map((b) => b.row.tb).filter((id): id is string => !!id));
  const built = [...live, ...(stage ? ldFromStage(data, stage, seen).map((x) => mkRow(x, true)) : [])];
  built.sort((a, b) => {
    const d = RANK(a.row, a.x) - RANK(b.row, b.x);
    if (d) return d;
    if (a.row.kind === 'ok') return (b.x.okAt || 0) - (a.x.okAt || 0);
    if (a.row.kind === 'cho') return (a.x.at || 0) - (b.x.at || 0);
    return (b.x.at || 0) - (a.x.at || 0);
  });
  const rows = built.map((b) => b.row);
  // màn Hồ sơ (chờ, lỗi, hàng chờ, hết việc) chỉ theo hồ sơ máy lãnh đạo thấy; dòng lấy từ tiến độ chỉ thêm vào Danh sách và số đã duyệt
  const rowsLive = rows.filter((r) => !r.tu);

  const ok = built.filter((b) => b.row.kind === 'ok' && sameDay(b.x.okAt, now)).length;
  const loi = rowsLive.filter((r) => r.kind === 'loi').length;
  const cho = rowsLive.filter((r) => r.kind === 'cho' || r.kind === 'lam' || r.kind === 'wait').length;
  const all = ok + cho + loi;

  // hồ sơ đang làm: theo máy điền; đang chờ bạn bấm Thực thi mà máy đã thôi giữ hồ sơ → vẫn hiện hồ sơ đó
  let cur: LdCur | null = null;
  let ask: LdAsk | null = null;
  const waitItem = curKey ? items.find((x) => x.key === curKey && x.wait && x.st !== 'ok') : undefined;
  if (v && v.block) ask = { kind: 'block', text: v.block };
  else if (waitItem || (v && v.tt && v.tt.key === curKey)) ask = { kind: 'wait', text: v ? v.to4 : '' };
  if (v && curKey) {
    const so = (v.cur && v.cur.key === curKey ? v.cur.so : '') || (v.tt && v.tt.key === curKey ? v.tt.so : '') || (items.find((x) => x.key === curKey) || { so: '' }).so || curKey;
    const t = tbOfSo(so, data);
    const n = t ? (t.thua || []).length : 0;
    const at = ask && ask.kind === 'wait' ? 3 : v.cur && v.cur.key === curKey && v.cur.phase in PHASE_AT ? PHASE_AT[v.cur.phase] : 0;
    cur = {
      key: curKey,
      so,
      tb: t ? String(t.tb) : null,
      who: t ? whoOf(t) : '',
      meta: t ? [so, n ? `${n} thửa` : ''].filter(Boolean).join(' · ') : '',
      steps: LD_STEPS.map((label, i) => ({ label, state: i < at ? 'done' : i > at ? 'todo' : ask ? 'ask' : 'now' })),
    };
  }

  const pending = rowsLive.filter((r) => !r.cur && r.kind !== 'ok');
  const recent = rowsLive.filter((r) => r.kind === 'ok').slice(0, 3);
  const idle = !cur && !rowsLive.some((r) => r.kind === 'cho' || r.kind === 'lam' || r.kind === 'wait');
  return {
    ok,
    cho,
    loi,
    pct: all ? Math.round((ok / all) * 100) : 0,
    cur,
    ask,
    queue: [...pending, ...recent],
    queueN: pending.length,
    rows,
    idle,
    scanAt: v && v.idleAt ? v.idleAt + (v.waitMs || 60000) : 0,
    to4: v ? v.to4 : '',
  };
}

export function ldInFilter(r: LdRow, f: LdFilter): boolean {
  if (f === 'ok') return r.kind === 'ok';
  if (f === 'loi') return r.kind === 'loi';
  if (f === 'cho') return r.kind === 'cho' || r.kind === 'lam' || r.kind === 'wait';
  return true;
}

export function ldMatch(r: LdRow, q: string): boolean {
  const w = fold(q).split(/\s+/).filter(Boolean);
  return w.every((x) => r.hay.includes(x));
}
