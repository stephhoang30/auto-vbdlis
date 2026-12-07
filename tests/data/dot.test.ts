// Đợt mới: lưu đợt cũ để xem lại, làm sạch (giữ hoặc không giữ TB chưa xong) – người dùng 05/12
import { describe, expect, it } from 'vitest';
import { batDauDotMoi, dsDot, tenDotGoiY, tomTatDot } from '../../src/data/dot';
import type { Tb } from '../../src/shared/types';

// dữ liệu bịa
const data: Tb[] = [
  { tb: '10', soBienNhan: 'KH2959.07444.1.1', chu: [{ hoTen: 'A' }], thua: [{ soTo: '1', soThua: '1' }, { soTo: '1', soThua: '2' }] },
  { tb: '11', soBienNhan: 'KH2959.07444.1.3', chu: [{ hoTen: 'B' }], thua: [{ soTo: '1', soThua: '3' }] },
  { tb: '12', soBienNhan: 'KH2959.07444.1.4', chu: [{ hoTen: 'C' }], thua: [{ soTo: '1', soThua: '4' }] },
];
const NOW = new Date(2026, 11, 5, 13, 0).getTime();
const stage = {
  '10': { tn: new Date(2026, 11, 4, 20, 0).getTime(), xong: NOW - 3600000 },
  '11': { tn: NOW - 7200000, hoan: { at: NOW - 600000, lyDo: 'Lỗi TBXN: trống diện tích' } },
};
const st = {
  tbData: data,
  tbStage: stage,
  tbDone: { '10|chu0': true, '11|thua0': true },
  tbCur: '11',
  tbRecv: '12',
  vdnErr: { '11': { at: NOW - 600000, text: 'x' }, '10': { at: 1, text: 'y' } },
  vdnTime: { '10': [1, 2, 3, 4, 5], '11': [1, 0, 0, 0, 0] },
};

describe('Đợt mới', () => {
  it('tóm tắt + tên gợi ý theo ngày tiếp nhận sớm nhất', () => {
    expect(tomTatDot(data, stage)).toEqual({ soTB: 3, soThua: 4, xong: 1, chuaXong: ['11', '12'] });
    expect(tenDotGoiY(stage, NOW)).toBe('Đợt 04/12');
    expect(tenDotGoiY({}, NOW)).toBe('Đợt 05/12');
  });

  it('giữ TB chưa xong: đợt cũ chụp đủ, đợt mới còn TB chưa xong cùng tiến độ, dấu ✓, lỗi của chúng', () => {
    const r = batDauDotMoi(st, ' LN 04-12 ', true, NOW);
    expect(r.snap.meta).toEqual({ id: String(NOW), ten: 'LN 04-12', luc: NOW, soTB: 3, soThua: 4, xong: 1 });
    expect(r.snap.data.length).toBe(3);
    expect(r.snap.stage).toBe(stage);
    expect(r.giuLai).toEqual(['11', '12']);
    expect(r.write.tbData.map((x) => x.tb)).toEqual(['11', '12']);
    expect(r.write.tbStage).toEqual({ '11': stage['11'] });
    expect(r.write.tbDone).toEqual({ '11|thua0': true });
    expect(Object.keys(r.write.vdnErr)).toEqual(['11']);
    expect(Object.keys(r.write.vdnTime)).toEqual(['11']);
    expect(r.write.tbCur).toBe('11');
    expect(Object.keys(r.write.tbDeleted)).toEqual(['10']);
  });

  it('làm sạch hết: không còn TB, tiến độ trống; tên trống → tên gợi ý', () => {
    const r = batDauDotMoi(st, '', false, NOW);
    expect(r.snap.meta.ten).toBe('Đợt 04/12');
    expect(r.write.tbData).toEqual([]);
    expect(r.write.tbStage).toEqual({});
    expect(r.write.tbDone).toEqual({});
    expect(r.write.vdnErr).toEqual({});
    expect(r.write.tbCur).toBeNull();
    expect(r.write.tbRecv).toBeNull();
    expect(r.giuLai).toEqual([]);
  });

  it('danh sách đợt cũ: mới trước, bỏ mục hỏng', () => {
    expect(dsDot([{ id: '1', ten: 'A', luc: 1 }, null, { id: 2 }, { id: '3', ten: 'B', luc: 3 }]).map((x) => x.ten)).toEqual(['B', 'A']);
    expect(dsDot(undefined)).toEqual([]);
  });
});
