// Đợt đơn (người dùng 05/12: “hôm sau xử lý một lượt đơn mới thì reset lại mà vẫn lưu chỗ cũ để mở ra xem lại được”).
// “Đợt mới”: chụp dữ liệu + tiến độ + dấu ✓ từng mục + câu lỗi + thời gian của đợt đang làm vào một khóa riêng (dot:<id>),
// rồi làm sạch để nạp đợt mới (giữ hoặc không giữ TB chưa xong). Đợt cũ mở ra chỉ để xem / xuất báo cáo, máy không chạy.
// Thuần (không chrome.*): người gọi tự đọc / ghi chrome.storage.local.
import type { StageRec, Tb } from '../shared/types';
import type { TimeMap } from '../shared/timing';
import { removeTbs } from './tb-merge';
import type { DataState, DataWrite } from './tb-merge';

export const DOT_DS = 'dotDs';
export const dotKey = (id: string): string => 'dot:' + id;

export interface DotMeta {
  id: string;
  ten: string;
  /** lúc lưu (ms) */
  luc: number;
  soTB: number;
  soThua: number;
  xong: number;
}

export interface DotSnap {
  meta: DotMeta;
  data: Tb[];
  stage: Record<string, StageRec>;
  done: Record<string, unknown>;
  err: Record<string, { at: number; text: string }>;
  time: TimeMap;
}

/** Phần storage của đợt đang làm */
export interface DotState extends DataState {
  tbStage?: Record<string, StageRec>;
  vdnErr?: Record<string, { at: number; text: string }>;
  vdnTime?: TimeMap;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function tomTatDot(data: Tb[], stage: Record<string, StageRec>): { soTB: number; soThua: number; xong: number; chuaXong: string[] } {
  const chuaXong = data.filter((x) => !(stage[String(x.tb)] || {}).xong).map((x) => String(x.tb));
  return { soTB: data.length, soThua: data.reduce((n, x) => n + (x.thua || []).length, 0), xong: data.length - chuaXong.length, chuaXong };
}

/** Tên gợi ý: “Đợt <ngày tiếp nhận sớm nhất>” (không có mốc tiếp nhận thì ngày hôm nay) */
export function tenDotGoiY(stage: Record<string, StageRec>, now: number = Date.now()): string {
  const ts = Object.values(stage)
    .map((s) => Number(s && s.tn) || 0)
    .filter((t) => t > 0);
  const d = new Date(ts.length ? Math.min(...ts) : now);
  return `Đợt ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

const only = <T>(m: Record<string, T> | undefined, ids: Set<string>): Record<string, T> =>
  Object.fromEntries(Object.entries(m || {}).filter(([k]) => ids.has(k)));

/**
 * Chụp đợt đang làm + giá trị mới để ghi khi bắt đầu đợt mới.
 * giu = true: TB chưa xong (tạm hoãn, đang làm, chưa làm) ở lại đợt mới cùng tiến độ của chúng; false: làm sạch hết.
 * Đợt cũ luôn chụp đủ mọi TB (kể cả TB ở lại) để xem lại đúng như lúc lưu.
 */
export function batDauDotMoi(
  st: DotState,
  ten: string,
  giu: boolean,
  now: number = Date.now()
): { snap: DotSnap; write: DataWrite & { tbStage: Record<string, StageRec>; vdnErr: Record<string, { at: number; text: string }>; vdnTime: TimeMap }; giuLai: string[] } {
  const data = st.tbData || [];
  const stage = st.tbStage || {};
  const t = tomTatDot(data, stage);
  const id = String(now);
  const snap: DotSnap = {
    meta: { id, ten: ten.trim() || tenDotGoiY(stage, now), luc: now, soTB: t.soTB, soThua: t.soThua, xong: t.xong },
    data,
    stage,
    done: st.tbDone || {},
    err: st.vdnErr || {},
    time: st.vdnTime || {},
  };
  const keep = new Set(giu ? t.chuaXong : []);
  const gone = data.map((x) => String(x.tb)).filter((x) => !keep.has(x));
  const { summary: _s, ...w } = removeTbs(st, keep.size ? gone : null, now);
  return {
    snap,
    write: { ...w, tbStage: only(stage, keep), vdnErr: only(st.vdnErr, keep), vdnTime: only(st.vdnTime, keep) },
    giuLai: [...keep],
  };
}

/** Danh sách đợt cũ, mới trước; bỏ mục hỏng */
export function dsDot(v: unknown): DotMeta[] {
  return (Array.isArray(v) ? v : [])
    .filter((x) => x && typeof x.id === 'string' && typeof x.ten === 'string')
    .sort((a, b) => (Number(b.luc) || 0) - (Number(a.luc) || 0));
}
