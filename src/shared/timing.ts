// Thời gian máy điền đã chạy cho từng TB (khóa `vdnTime`): TB → 5 số ms theo 5 bước
// Tiếp nhận · Nhập đơn · Duyệt · Lưu kho · Trả. Chỉ tính lúc máy đang chạy TB đó (không tính lúc chờ, lúc hộp xác thực hiện).
import type { StageRec, Tb } from './types';

export type TbTime = number[];
export type TimeMap = Record<string, TbTime | number | undefined>;

/** 5 số ms của một TB (dữ liệu cũ dạng một số → dồn vào bước đầu) */
export function stepMs(v: TbTime | number | null | undefined): number[] {
  const out = [0, 0, 0, 0, 0];
  if (typeof v === 'number') out[0] = Math.max(0, v);
  else if (Array.isArray(v)) for (let i = 0; i < 5; i++) out[i] = Math.max(0, Number(v[i]) || 0);
  return out;
}

export const totalMs = (v: TbTime | number | null | undefined): number => stepMs(v).reduce((a, b) => a + b, 0);

/** “45 giây”, “3,2 phút”, “1 giờ 05” */
export function fmtDur(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} giây`;
  if (s < 3600) return `${(s / 60).toFixed(1).replace('.', ',').replace(/,0$/, '')} phút`;
  const m = Math.round(s / 60);
  return `${Math.floor(m / 60)} giờ ${String(m % 60).padStart(2, '0')}`;
}

/** “0:45”, “3:12”, “1:05:00” – dùng dưới từng bước */
export function fmtClock(ms: number): string {
  const s = Math.round(ms / 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return s < 3600 ? `${Math.floor(s / 60)}:${p(s % 60)}` : `${Math.floor(s / 3600)}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

export interface Speed {
  /** số TB đã xong có đo */
  n: number;
  /** trung bình một hồ sơ, ms; null khi chưa đủ 3 hồ sơ có đo */
  avg: number | null;
  /** trung bình từng bước, ms */
  steps: number[];
  /** ước lượng thời gian máy còn phải chạy, ms; null khi chưa có avg */
  left: number | null;
}

const MIN_MS = 15000; // TB xong mà máy chạy dưới 15 giây (đánh dấu tay, khôi phục tiến độ) không tính

/** Tốc độ xử lý: trung bình trên các TB đã xong có đo; phần còn lại tính cho TB chưa xong và không tạm hoãn */
export function speedOf(data: Tb[], stage: Record<string, StageRec> | null | undefined, time: TimeMap | null | undefined): Speed {
  const st = stage || {};
  const tm = time || {};
  const steps = [0, 0, 0, 0, 0];
  let n = 0;
  let sum = 0;
  for (const x of data) {
    const id = String(x.tb);
    const t = totalMs(tm[id]);
    if (!(st[id] && st[id].xong) || t < MIN_MS) continue;
    n++;
    sum += t;
    stepMs(tm[id]).forEach((v, i) => (steps[i] += v));
  }
  if (n < 3) return { n, avg: null, steps: steps.map((v) => (n ? v / n : 0)), left: null };
  const avg = sum / n;
  let left = 0;
  for (const x of data) {
    const r = st[String(x.tb)] || {};
    if (r.xong || r.hoan) continue;
    left += Math.max(avg - totalMs(tm[String(x.tb)]), 0);
  }
  return { n, avg, steps: steps.map((v) => v / n), left };
}
