import { describe, expect, it } from 'vitest';
import { ldInFilter, ldMatch, ldView, tbOfSo } from '../../src/shared/ld';
import type { LdItem, LdLive } from '../../src/shared/protocol';
import type { Tb } from '../../src/shared/types';

// dữ liệu bịa
const data: Tb[] = [
  { tb: '1', soBienNhan: 'KH 2959.07444.163.324', nguoiNop: { hoTen: 'Nguyễn Văn An' }, chu: [{ hoTen: 'Nguyễn Văn An' }], thua: [{ soTo: '163', soThua: '324' }, { soTo: '163', soThua: '325' }] },
  { tb: '2', soBienNhan: 'KH 2959.07444.158.12', nguoiNop: { hoTen: 'Lê Văn Cường' }, chu: [{ hoTen: 'Lê Văn Cường' }], thua: [{ soTo: '158', soThua: '12' }] },
  { tb: '3', soBienNhan: 'KH 2959.07444.171.80-171.81', nguoiNop: { hoTen: 'Phạm Thị Dung' }, chu: [{ hoTen: 'Phạm Thị Dung' }], thua: [{ soTo: '171', soThua: '80' }, { soTo: '171', soThua: '81' }] },
];
const NOW = new Date(2026, 11, 5, 9, 0).getTime();
const min = (m: number) => NOW - m * 60000;
const it0 = (p: Partial<LdItem> & { key: string }): LdItem => ({ so: p.key, st: 'cho', at: min(30), okAt: 0, fwdAt: 0, n: 0, retryAt: 0, msg: '', wait: false, ...p });
const live = (p: Partial<LdLive>): LdLive => ({ items: [], cur: null, block: '', max: 3, to4: 'bgi.cv_demo', idleAt: 0, waitMs: 60000, tt: null, ...p });
const clock = (ts: number) => `@${Math.round((NOW - ts) / 60000)}`;

describe('Lãnh đạo: hồ sơ ↔ TB', () => {
  it('khớp đúng bộ tờ.thửa của số biên nhận, không phân biệt cách viết', () => {
    // TB 1 có 2 thửa nhưng số biên nhận chỉ ghi một → khớp theo số biên nhận
    expect(tbOfSo('KH2959.07444.163.324', data)?.tb).toBe('1');
    expect(tbOfSo('KH 2959.07444.163.324.', data)?.tb).toBe('1');
    expect(tbOfSo('KH2959.07444.171.81-171.80', data)?.tb).toBe('3');
    expect(tbOfSo('KH2959.07444.999.1', data)).toBeNull();
    expect(tbOfSo('', data)).toBeNull();
  });
});

describe('Lãnh đạo: số liệu, thẻ, hàng chờ', () => {
  const items = [
    it0({ key: 'KH2959.07444.163.324' }),
    it0({ key: 'KH2959.07444.158.12', st: 'loi', n: 1, msg: 'Không thấy bước 4' }),
    it0({ key: 'KH2959.07444.171.80-171.81', st: 'ok', okAt: min(5) }),
    it0({ key: 'KH2959.07444.1.1', st: 'ok', okAt: NOW - 86400000 * 2 }),
    it0({ key: 'KH2959.07444.2.2', st: 'bo', n: 3 }),
    it0({ key: 'KH2959.07444.3.3', at: min(50) }),
  ];

  it('đếm đã duyệt hôm nay, chờ, lỗi', () => {
    const v = ldView(live({ items }), data, NOW, clock);
    expect([v.ok, v.cho, v.loi, v.pct]).toEqual([1, 2, 2, 20]);
  });

  it('hồ sơ đang làm: bước theo phase, tài khoản bước 4, TB + tên từ dữ liệu', () => {
    const v = ldView(live({ items, cur: { key: 'KH2959.07444.163.324', so: 'KH 2959.07444.163.324', phase: 'ct', at: min(1) } }), data, NOW, clock);
    expect(v.cur && [v.cur.tb, v.cur.who, v.cur.meta]).toEqual(['1', 'Nguyễn Văn An', 'KH 2959.07444.163.324 · 2 thửa']);
    expect(v.cur!.steps.map((s) => s.state)).toEqual(['done', 'done', 'now', 'todo', 'todo']);
    expect(v.ask).toBeNull();
    expect(v.idle).toBe(false);
    // hàng chờ: không có hồ sơ đang làm; lỗi trước chờ, chờ cũ trước; bỏ qua sau; rồi hồ sơ vừa duyệt
    expect(v.queue.map((r) => [r.key, r.tag])).toEqual([
      ['KH2959.07444.158.12', 'Lỗi 1/3'],
      ['KH2959.07444.3.3', 'Chờ'],
      ['KH2959.07444.2.2', 'Bỏ qua'],
      ['KH2959.07444.171.80-171.81', '✓ @5'],
      ['KH2959.07444.1.1', '✓ 03/12'], // duyệt hôm trước: ghi ngày
    ]);
    expect(v.queueN).toBe(3);
    expect(v.queue[0].msg).toBe('Không thấy bước 4');
    expect(v.queue[0].sub).toBe('158.12 · 1 thửa');
    // danh sách: hồ sơ đang làm đứng đầu, ghi “Đang làm”
    expect([v.rows[0].key, v.rows[0].tag, v.rows[0].cur]).toEqual(['KH2959.07444.163.324', 'Đang làm', true]);
  });

  it('chờ bạn bấm Thực thi: bước Chọn người “!”, hỏi kèm tài khoản đã chọn sẵn', () => {
    const its = items.map((x) => (x.key === 'KH2959.07444.163.324' ? { ...x, wait: true } : x));
    const v = ldView(live({ items: its, tt: { key: 'KH2959.07444.163.324', so: 'KH2959.07444.163.324' } }), data, NOW, clock);
    expect(v.cur!.steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'ask', 'todo']);
    expect(v.ask).toEqual({ kind: 'wait', text: 'bgi.cv_demo' });
    expect(v.rows[0].tag).toBe('Chờ bạn');
  });

  it('máy dừng hẳn: hỏi kiểu “block”, bước đang làm thành “!”', () => {
    const v = ldView(live({ items, block: 'đăng nhập sai tài khoản', cur: { key: 'KH2959.07444.163.324', so: '', phase: 'qt', at: 0 } }), data, NOW, clock);
    expect(v.ask).toEqual({ kind: 'block', text: 'đăng nhập sai tài khoản' });
    expect(v.cur!.steps.map((s) => s.state)).toEqual(['done', 'ask', 'todo', 'todo', 'todo']);
    expect(v.cur!.so).toBe('KH2959.07444.163.324');
  });

  it('hết hồ sơ chờ: idle, lúc quét lại', () => {
    const v = ldView(live({ items: items.filter((x) => x.st === 'ok' || x.st === 'bo'), idleAt: min(0.5) }), data, NOW, clock);
    expect([v.idle, v.cur, v.scanAt]).toEqual([true, null, min(0.5) + 60000]);
    expect(ldView(null, data, NOW).idle).toBe(true);
  });

  it('lọc + tìm (không dấu, tờ.thửa)', () => {
    const v = ldView(live({ items }), data, NOW, clock);
    expect(v.rows.filter((r) => ldInFilter(r, 'cho')).length).toBe(2);
    expect(v.rows.filter((r) => ldInFilter(r, 'ok')).length).toBe(2);
    expect(v.rows.filter((r) => ldInFilter(r, 'loi')).length).toBe(2);
    expect(v.rows.filter((r) => ldMatch(r, 'cuong')).map((r) => r.tb)).toEqual(['2']);
    expect(v.rows.filter((r) => ldMatch(r, '171.81')).map((r) => r.tb)).toEqual(['3']);
    expect(v.rows.filter((r) => ldMatch(r, '')).length).toBe(6);
  });
});

describe('Lãnh đạo: danh sách đủ cả đợt theo tiến độ chung (05/12)', () => {
  const d2: Tb[] = [
    ...data,
    { tb: '4', soBienNhan: 'KH2959.07444.140.1', nguoiNop: { hoTen: 'Trần Văn Bốn' }, chu: [{ hoTen: 'Trần Văn Bốn' }], thua: [{ soTo: '140', soThua: '1' }] },
    { tb: '5', soBienNhan: 'KH2959.07444.140.2', nguoiNop: { hoTen: 'Đỗ Thị Năm' }, chu: [{ hoTen: 'Đỗ Thị Năm' }], thua: [{ soTo: '140', soThua: '2' }, { soTo: '140', soThua: '3' }] },
    { tb: '6', soBienNhan: 'KH2959.07444.140.4', nguoiNop: { hoTen: 'Vũ Văn Sáu' }, chu: [{ hoTen: 'Vũ Văn Sáu' }], thua: [{ soTo: '140', soThua: '4' }] },
    { tb: '7', soBienNhan: 'KH2959.07444.140.5', nguoiNop: { hoTen: 'Hà Thị Bảy' }, chu: [{ hoTen: 'Hà Thị Bảy' }], thua: [{ soTo: '140', soThua: '5' }] },
  ];
  const stage = {
    '1': { ld: min(40) }, // máy lãnh đạo đã thấy (dòng sống) → không thêm dòng
    '3': { xong: NOW - 86400000, xongBy: 'suy' }, // xong từ hôm qua, chỉ có dấu suy ra
    '4': { ld: min(20), kd: min(10) }, // LĐ ký hôm nay
    '5': { ld: min(15) }, // đã chuyển LĐ, chưa ký
    '6': { ld: min(15), hoan: { at: min(5), lyDo: 'Lỗi: x' } }, // tạm hoãn trước khi ký → không có dòng
    '7': { tn: min(60) }, // chưa tới lãnh đạo
  };

  it('thêm TB đã duyệt / chờ ký mà máy lãnh đạo chưa thấy, kèm tên và số thửa', () => {
    const v = ldView(live({ items: [it0({ key: 'KH2959.07444.163.324' })] }), d2, NOW, clock, stage);
    const by = Object.fromEntries(v.rows.map((r) => [r.tb, r]));
    expect(Object.keys(by).sort()).toEqual(['1', '3', '4', '5']);
    expect(by['1'].tu).toBeUndefined();
    expect(by['4']).toMatchObject({ kind: 'ok', tag: '✓ @10', who: 'Trần Văn Bốn', tu: true });
    expect(by['3']).toMatchObject({ kind: 'ok', tag: '✓ 04/12', sub: '171.80 · 2 thửa' });
    expect(by['5']).toMatchObject({ kind: 'cho', sub: '140.2 · 2 thửa' });
  });

  it('màn Hồ sơ không đổi: chờ / hàng chờ / hết việc chỉ theo hồ sơ máy lãnh đạo thấy; đã duyệt hôm nay tính cả tiến độ', () => {
    const v = ldView(live({ items: [] }), d2, NOW, clock, stage);
    expect(v.cho).toBe(0);
    expect(v.queue.length).toBe(0);
    expect(v.idle).toBe(true);
    expect(v.ok).toBe(1); // TB 4 ký hôm nay; TB 3 xong hôm qua
    expect(v.rows.filter((r) => ldInFilter(r, 'cho')).map((r) => r.tb).sort()).toEqual(['1', '5']); // máy chưa thấy TB 1 → lấy theo tiến độ
  });

  it('không truyền tiến độ → như cũ', () => {
    expect(ldView(live({ items: [] }), d2, NOW, clock).rows.length).toBe(0);
  });
});
