// Báo cáo Bàn giao Kê khai đăng ký: dòng dựng từ dữ liệu BỊA, file .xlsx đọc lại bằng bộ đọc của tiện ích
import { describe, expect, it } from 'vitest';
import * as N from '../../src/data';
import type { StageRec, Tb } from '../../src/shared/types';

const T = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h, 30).getTime();

const data: Tb[] = [
  {
    tb: '301',
    soBienNhan: 'KH 2959.07444.12.34',
    nguoiNop: { hoTen: 'Trần Văn Thử' },
    chu: [{ hoTen: 'Trần  Văn Thử' }, { hoTen: 'Lê Thị Mẫu' }],
    thua: [
      { soTo: '12', soThua: '34', dienTich: '56,5', mdsd: 'LUC' },
      { soTo: '12', soThua: '035', dienTich: '1.712,6', mdsd: 'Đất ở tại nông thôn (ONT)' },
      { soTo: '13', soThua: '7', dienTich: '120', mdsd: 'CLN' },
    ],
  },
  { tb: '302', soBienNhan: 'KH2959.07444.9.10', nguoiNop: { hoTen: 'Phạm Thử Nghiệm' }, chu: [], thua: [{ soTo: '9', soThua: '10', dienTich: 'abc', mdsd: '' }] },
  { tb: '303', chu: [{ hoTen: 'Hoàng Mẫu' }], thua: [{ soTo: '5', soThua: '6a', dienTich: '200.0', mdsd: 'ONT+CLN' }, { soTo: '', soThua: '9' }] },
  { tb: '304', soBienNhan: 'KH 2959.07444.1.2', chu: [{ hoTen: 'Vũ Giả' }], thua: [{ soTo: '1', soThua: '2', dienTich: '10', mdsd: 'BHK' }] },
];
const stage: Record<string, StageRec> = {
  301: { tn: T(2026, 12, 3), xong: T(2026, 12, 4), boQua: ['13|7'] },
  302: { tn: T(2026, 12, 4), tra: T(2026, 12, 4) },
  303: { tn: T(2026, 12, 4) },
  304: { tn: T(2026, 12, 2), xong: T(2026, 12, 3), hoan: { at: T(2026, 12, 4), lyDo: 'chờ' } },
};

describe('ngày và mã', () => {
  it('số seri Excel', () => {
    expect(N.xlSerial(2026, 11, 30)).toBe(46356);
    expect(N.xlSerial(2026, 12, 1)).toBe(46357);
    expect(N.xlSerialOf(T(2026, 12, 3, 23))).toBe(46359);
    expect(N.bcNgay('2026-12-01')).toBe(46357);
    expect(N.bcNgay('1/12/2026')).toBe(46357);
    expect(N.bcNgay('31/02/2026')).toBeNull();
    expect(N.bcNgay('')).toBeNull();
  });
  it('đầu số biên nhận, loại đất, tên cột', () => {
    expect(N.bcPrefix('KH 2959.07444.38.11')).toEqual({ dau: 'KH2959.07444', maXa: '07444' });
    expect(N.bcPrefix('abc')).toBeNull();
    expect(N.bcLoaiDat('Đất trồng lúa (LUC)')).toBe('LUC');
    expect(N.bcLoaiDat(' ONT+CLN ')).toBe('ONT+CLN');
    expect(N.bcLoaiDat('đất vườn')).toBe('đất vườn');
    expect(N.colName(0) + N.colName(23) + N.colName(26)).toBe('AXAA');
    expect(N.BC_COLS.length).toBe(24);
  });
});

describe('baoCaoRows', () => {
  it('chỉ hồ sơ đã trả, mỗi thửa một dòng, bỏ thửa đã bỏ qua và hồ sơ tạm hoãn', () => {
    const r = N.baoCaoRows(data, stage, { ngayTB: '2026-12-04' });
    expect(r.map((x) => [x.tb, x.soBienNhan, x.soTo, x.soThua, x.dienTich, x.loaiDat])).toEqual([
      ['301', 'KH2959.07444.12.34', 12, 34, 56.5, 'LUC'],
      ['301', 'KH2959.07444.12.35', 12, 35, 1712.6, 'ONT'],
      ['302', 'KH2959.07444.9.10', 9, 10, null, ''],
    ]);
    expect(r[0]).toMatchObject({ maXa: '07444', hoTen: 'Trần Văn Thử', ngayTN: 46359, ngayTB: 46360 });
    expect(r[2]).toMatchObject({ hoTen: 'Phạm Thử Nghiệm', ngayTN: 46360 });
  });
  it('tất cả: TB thiếu số biên nhận lấy đầu số chung, thửa thiếu tờ bị bỏ, không ngày thì trống', () => {
    const r = N.baoCaoRows(data, stage, { chi: 'tatca' });
    expect(r.length).toBe(5);
    expect(r[3]).toMatchObject({ tb: '303', maXa: '07444', soBienNhan: 'KH2959.07444.5.6a', soTo: 5, soThua: '6a', dienTich: 200, loaiDat: 'ONT+CLN', ngayTB: null });
    expect(N.baoCaoRows(data, null, { chi: 'tatca' })[0].ngayTN).toBeNull();
    expect(N.baoCaoCount(data, stage)).toEqual({ xong: { tb: 2, thua: 3 }, tatca: { tb: 4, thua: 5 } });
  });
});

describe('baoCaoFile', () => {
  it('đọc lại đúng mẫu: tiêu đề, 24 tên cột, dữ liệu từ dòng 3', async () => {
    const f = N.baoCaoFile(data, stage, { ngayTB: '04/12/2026' }, new Date(2026, 11, 4, 23, 50));
    expect(f.name).toBe('BanGiaoKeKhai-20261204-2350.xlsx');
    expect([f.n, f.tb]).toEqual([3, 2]);
    const rows = await N.xlsxRows(f.bytes.buffer);
    expect(rows[0][0]).toBe('Danh sách bàn giao Kê khai đăng ký phường Lục Nam, TP Bắc Ninh');
    expect(rows[1]).toEqual(N.BC_COLS);
    expect(rows[2]).toEqual(['1', '07444', 'KH2959.07444.12.34', '46359', '46360', 'Trần Văn Thử', '12', '34', '56.5', 'LUC']);
    expect(rows[4]).toEqual(['3', '07444', 'KH2959.07444.9.10', '46360', '46360', 'Phạm Thử Nghiệm', '9', '10', '', '']);
    expect(rows.length).toBe(5);
  });
  it('zip hợp lệ: CRC32 và ký tự đặc biệt', async () => {
    expect(N.crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const bytes = N.xlsxFile([{ name: 'a&b', rows: [['x < y & "z"', 1.5, null, { v: 'đ\u0001ất', s: N.XS.cell }]] }]);
    expect(await N.xlsxRows(bytes.buffer)).toEqual([['x < y & "z"', '1.5', '', 'đất']]);
  });
});

describe('sheet Hoãn - lỗi (08/12: thay file tb-loi tự tải mỗi lượt)', () => {
  const st: Record<string, StageRec> = {
    ...stage,
    303: { tn: T(2026, 12, 4), hoan: { at: T(2026, 12, 7, 22), lyDo: '🤖 vướng ở bước “Lưu kho”' } },
    302: { tnClick: T(2026, 12, 4) },
  };
  const err = { 303: { at: T(2026, 12, 7, 22) - 30000, text: 'Lỗi Lưu kho hồ sơ quét: tập tin DDK chưa được ký số' }, 301: { at: T(2026, 12, 1), text: 'cũ' } };

  it('TB tạm hoãn kèm câu lỗi thật, TB bấm rồi chưa xác nhận; TB đã xong không vào', () => {
    const r = N.baoCaoHoanRows(data, st, err);
    expect(r.map((x) => [x.tb, x.tinhTrang, x.soThua])).toEqual([
      ['302', 'Lỗi', 1],
      ['303', 'Tạm hoãn', 1],
      ['304', 'Tạm hoãn', 1],
    ]);
    expect(r[0].lyDo).toMatch(/đã bấm Lưu hồ sơ/);
    expect(r[1].lyDo).toBe('🤖 vướng ở bước “Lưu kho” · Lỗi Lưu kho hồ sơ quét: tập tin DDK chưa được ký số');
    expect(r[2].lyDo).toBe('chờ');
  });

  // file lưu không nén: đọc thẳng chữ trong gói
  const txt = (b: Uint8Array) => new TextDecoder().decode(b);

  it('file báo cáo có thêm sheet Hoãn - lỗi khi có TB hoãn / lỗi', async () => {
    const f = N.baoCaoFile(data, st, { err });
    expect(f.hoan).toBe(3);
    expect(txt(f.bytes)).toContain(`name="${N.BC_HOAN_SHEET}"`);
    expect(txt(f.bytes)).toContain('xl/worksheets/sheet2.xml');
    expect(txt(f.bytes)).toContain('DDK chưa được ký số');
    // sheet đầu vẫn đúng mẫu nhập của hệ thống
    expect((await N.xlsxRows(f.bytes.buffer))[1]).toEqual(N.BC_COLS);
  });

  it('không có TB hoãn / lỗi thì chỉ một sheet', () => {
    const f = N.baoCaoFile(data, { 301: stage[301] });
    expect(f.hoan).toBe(0);
    expect(txt(f.bytes)).not.toContain('xl/worksheets/sheet2.xml');
  });
});
