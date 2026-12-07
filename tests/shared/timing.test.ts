import { describe, expect, it } from 'vitest';
import { fmtClock, fmtDur, speedOf, stepMs, totalMs } from '../../src/shared/timing';
import type { Tb } from '../../src/shared/types';

const tb = (id: number): Tb => ({ tb: String(id) });

describe('thời gian xử lý', () => {
  it('định dạng', () => {
    expect([fmtDur(45400), fmtDur(192000), fmtDur(180000), fmtDur(3900000)]).toEqual(['45 giây', '3,2 phút', '3 phút', '1 giờ 05']);
    expect([fmtClock(45000), fmtClock(192000), fmtClock(3900000)]).toEqual(['0:45', '3:12', '1:05:00']);
    expect(stepMs(5000)).toEqual([5000, 0, 0, 0, 0]);
    expect(stepMs([1, 2, 'x' as any, -4])).toEqual([1, 2, 0, 0, 0]);
    expect(totalMs([1000, 2000, 0, 3000, 4000])).toBe(10000);
    expect(totalMs(undefined)).toBe(0);
  });
  it('chưa đủ 3 hồ sơ có đo thì chưa có trung bình', () => {
    const s = speedOf([tb(1), tb(2)], { 1: { xong: 1 }, 2: { xong: 1 } }, { 1: [60000, 0, 0, 0, 0], 2: [60000, 0, 0, 0, 0] });
    expect([s.n, s.avg, s.left]).toEqual([2, null, null]);
  });
  it('trung bình trên TB xong có đo; còn lại = TB chưa xong, không tạm hoãn, trừ phần đã chạy', () => {
    const data = [1, 2, 3, 4, 5, 6, 7, 8].map(tb);
    const stage = { 1: { xong: 1 }, 2: { xong: 1 }, 3: { xong: 1 }, 4: { xong: 1 }, 5: { tn: 1 }, 6: {}, 7: { hoan: { at: 1 } }, 8: { tn: 1 } };
    const time = { 1: [60000, 120000, 0, 30000, 30000], 2: [30000, 60000, 0, 15000, 15000], 3: [90000, 180000, 0, 45000, 45000], 4: [5000, 0, 0, 0, 0], 5: [60000, 20000, 0, 0, 0], 8: [600000, 0, 0, 0, 0] };
    const s = speedOf(data, stage, time);
    expect(s.n).toBe(3); // TB 4 xong nhưng máy chỉ chạy 5 giây → không tính
    expect(s.avg).toBe(240000);
    expect(s.steps).toEqual([60000, 120000, 0, 30000, 30000]);
    expect(s.left).toBe(160000 + 240000); // TB 5 còn 160 giây, TB 6 đủ 240 giây, TB 7 hoãn, TB 8 đã quá trung bình
  });
});
