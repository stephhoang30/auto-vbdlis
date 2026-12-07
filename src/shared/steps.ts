// Tiến độ một TB (StageRec của máy điền) → luồng 5 bước hiện ở bảng bên:
//   1 Tiếp nhận → 2 Nhập đơn → 3 Duyệt → 4 Lưu kho → 5 Trả
import type { StageRec, Tb } from './types';

export type StepKey = 'tn' | 'don' | 'duyet' | 'kho' | 'tra';
export type StepState = 'todo' | 'now' | 'done' | 'ask';

export interface StepVm {
  key: StepKey;
  label: string;
  state: StepState;
}

export interface TaskVm {
  key: string;
  label: string;
  state: StepState;
  value?: string; // “9 / 14”
  open?: 'chu' | 'thua'; // mở được bảng con
}

export interface StepsVm {
  steps: StepVm[];
  /** bước đang làm 0…4; 5 = xong hết */
  cur: number;
  tasks: TaskVm[];
  hoan: boolean;
  xong: boolean;
}

export const STEP_LABEL: Record<StepKey, string> = { tn: 'Tiếp nhận', don: 'Nhập đơn', duyet: 'Duyệt', kho: 'Lưu kho', tra: 'Trả' };
export const STEP_KEYS: StepKey[] = ['tn', 'don', 'duyet', 'kho', 'tra'];

const idNorm = (s: unknown): string => {
  const t = String(s ?? '').trim();
  return /^\d+$/.test(t) ? String(parseInt(t, 10)) : t.toLowerCase();
};
/** khóa “tờ|thửa” như máy điền ghi vào nhap / boQua / tonTai / bienDong */
export const pairKey = (t: { soTo?: unknown; soThua?: unknown }): string => idNorm(t.soTo) + '|' + idNorm(t.soThua);

/** 5 mốc đã qua của một TB */
export function stepsDone(s: StageRec | null | undefined): boolean[] {
  const r = s || {};
  const fwd = r.fwd && !r.fwd.bad ? r.fwd.k : '';
  const tra = !!(r.tra || r.xong);
  const kho = tra || !!r.trk || fwd === 'trk' || fwd === 'tra';
  const duyet = kho || !!(r.kq || r.kd || r.quet);
  const don = duyet || !!r.ld || fwd === 'ld';
  const tn = don || !!r.cv || !!r.don || fwd === 'cv';
  return [tn, don, duyet, kho, tra];
}

/** bước đang làm 0…4; 5 = xong hết */
export function stepIndex(s: StageRec | null | undefined): number {
  if (s && s.xong) return 5;
  const d = stepsDone(s);
  const i = d.indexOf(false);
  return i < 0 ? 5 : i;
}

/** thửa nào đã nhập ở bước Nhập đơn */
export function thuaDone(tb: Tb, s: StageRec | null | undefined, done: Record<string, unknown>): boolean[] {
  const r = s || {};
  const seen = new Set<string>([...(r.nhap || []), ...(r.tonTai || []), ...(r.boQua || []), ...(r.bienDong || [])]);
  return (tb.thua || []).map((t, i) => done[`${tb.tb}|thua${i}`] === true || seen.has(pairKey(t)));
}

export function chuDone(tb: Tb, done: Record<string, unknown>): boolean[] {
  return (tb.chu || []).map((_, i) => done[`${tb.tb}|chu${i}`] === true);
}

export interface StepCtx {
  /** máy điền đang chờ người dùng ở TB này */
  ask?: boolean;
}

export function stepsOf(tb: Tb, s: StageRec | null | undefined, done: Record<string, unknown> = {}, ctx: StepCtx = {}): StepsVm {
  const r = s || {};
  const passed = stepsDone(r);
  const xong = !!r.xong;
  const hoan = !!r.hoan && !xong;
  const cur = xong ? 5 : stepIndex(r);
  const ask = !!ctx.ask || hoan;
  const steps: StepVm[] = STEP_KEYS.map((key, i) => ({
    key,
    label: STEP_LABEL[key],
    state: xong || passed[i] || i < cur ? 'done' : i === cur ? (ask ? 'ask' : 'now') : 'todo',
  }));

  // việc trong bước đang làm: việc đầu chưa xong là “đang làm”
  const raw: { key: string; label: string; ok: boolean; value?: string; open?: 'chu' | 'thua' }[] = [];
  if (cur === 0) {
    raw.push({ key: 'luu', label: 'Lưu hồ sơ', ok: !!(r.tn || r.cv || r.don) }, { key: 'cv', label: 'Chuyển chuyên viên', ok: passed[0] });
  } else if (cur === 1) {
    const c = chuDone(tb, done);
    const t = thuaDone(tb, r, done);
    const saved = !!r.don;
    const nc = saved ? c.length : c.filter(Boolean).length;
    const nt = saved ? t.length : t.filter(Boolean).length;
    raw.push(
      { key: 'chu', label: 'Chủ sử dụng', ok: saved || (c.length > 0 && nc === c.length), value: `${nc} / ${c.length}`, open: 'chu' },
      { key: 'thua', label: 'Thửa đất', ok: saved || (t.length > 0 && nt === t.length), value: `${nt} / ${t.length}`, open: 'thua' },
      { key: 'don', label: 'Lưu đăng ký', ok: saved },
      { key: 'ht', label: 'Hoàn tất', ok: !!r.htClick || passed[1] },
      { key: 'ld', label: 'Chuyển lãnh đạo', ok: passed[1] }
    );
  } else if (cur === 2) {
    raw.push({ key: 'duyet', label: 'Lãnh đạo ký duyệt', ok: false });
  } else if (cur === 3) {
    raw.push({ key: 'quet', label: 'Hồ sơ quét', ok: !!r.quet }, { key: 'trk', label: 'Chuyển trả kết quả', ok: passed[3] });
  } else if (cur === 4) {
    raw.push({ key: 'tra', label: 'Trả hồ sơ', ok: false });
  }
  let first = true;
  const tasks: TaskVm[] = raw.map((x) => {
    let state: StepState = 'done';
    if (!x.ok) {
      state = first ? (ask ? 'ask' : 'now') : 'todo';
      first = false;
    }
    return { key: x.key, label: x.label, state, ...(x.value ? { value: x.value } : {}), ...(x.open ? { open: x.open } : {}) };
  });
  return { steps, cur, tasks, hoan, xong };
}

/** TB có dấu cần xem (ô lệch, sót thửa, chuyển sai người, không trả được) */
export function hasError(s: StageRec | null | undefined): boolean {
  const r = s || {};
  return !r.xong && !!((r.lech as number) > 0 || r.sot || r.traMiss || (r.fwd && r.fwd.bad));
}
