import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const panel = readFileSync('src/legacy/panel.js', 'utf8');
const norm = (s: string) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

// lấy riêng phần quyết định “TB tạm hoãn này tự làm lại được không” của panel.js
function load() {
  const a = panel.indexOf('  const HOAN_LAI_MAX = 2;');
  const b = panel.indexOf('  function hoanLai(now) {', a);
  if (a < 0 || b < a) throw new Error('không thấy hoanLaiDuoc trong panel.js');
  return new Function('norm', panel.slice(a, b) + '\nreturn hoanLaiDuoc;')(norm) as (s: any, now: number) => boolean;
}
const NOW = 1_800_000_000_000;
const OLD = NOW - 5 * 60 * 1000;

describe('tự làm lại TB tạm hoãn', () => {
  const f = load();
  it('TB máy hoãn vì lần chạy dừng (trang chậm, hộp báo trống, không thấy thôn…) → làm lại sau 2 phút', () => {
    expect(f({ tn: 1, hoan: { at: OLD, by: 'auto', lyDo: 'Thửa 283 tờ 439 (4/5): đã bấm “Thêm Thửa đất” nhưng sau 15 giây cửa sổ chưa hiện (máy chủ chậm?)' } }, NOW)).toBe(true);
    expect(f({ hoan: { at: OLD, lyDo: 'Chủ 1: thêm Hộ gia đình / Chủ hộ: Không tìm thấy tổ dân phố/thôn "Cương Sơn"' } }, NOW)).toBe(true); // bản cũ chưa ghi `by`
    expect(f({ hoan: { at: NOW - 60 * 1000, by: 'auto', lyDo: 'hộp báo trống' } }, NOW)).toBe(false);
  });
  it('tối đa 2 lần mỗi TB', () => {
    expect(f({ hoanLai: 1, hoan: { at: OLD, by: 'auto', lyDo: 'hộp báo trống' } }, NOW)).toBe(true);
    expect(f({ hoanLai: 2, hoan: { at: OLD, by: 'auto', lyDo: 'hộp báo trống' } }, NOW)).toBe(false);
  });
  it('không tự làm lại: TB người dùng tự hoãn, TB chờ người dùng trả lời, TB không có lý do', () => {
    expect(f({ hoan: { at: OLD, by: 'tay', lyDo: 'chờ dân bổ sung' } }, NOW)).toBe(false);
    expect(f({ hoan: { at: OLD, by: 'auto', lyDo: 'cần bạn xác nhận', ask: 1 } }, NOW)).toBe(false);
    expect(f({ hoan: { at: OLD, by: 'auto', lyDo: '' } }, NOW)).toBe(false);
    expect(f({}, NOW)).toBe(false);
  });
  it('không tự làm lại TB đã bấm Lưu hồ sơ mà chưa chắc đã lưu (làm lại có thể tạo hồ sơ trùng)', () => {
    expect(f({ tnClick: OLD, hoan: { at: OLD, by: 'auto', lyDo: 'hộp báo trống' } }, NOW)).toBe(false);
    expect(f({ hoan: { at: OLD, by: 'auto', lyDo: 'đã bấm Lưu hồ sơ, chưa thấy “Lưu hồ sơ thành công” – kiểm tra trên VBDLIS (hồ sơ có thể đã có)' } }, NOW)).toBe(false);
    expect(f({ tnClick: OLD, tn: OLD, hoan: { at: OLD, by: 'auto', lyDo: 'hộp báo trống' } }, NOW)).toBe(true); // đã có mốc tiếp nhận
  });
  it('không tự làm lại các lý do phải có người xem', () => {
    for (const lyDo of [
      'Tồn tại thửa 12/34: VBDLIS hỏi “…” – tiện ích bấm “Không”',
      'Thửa biến động 12/34: đã có GCN',
      'có nhiều hồ sơ cùng số biên nhận (trùng?) – bạn xem trên VBDLIS',
      'hồ sơ chưa được ký số',
      'Lỗi Cập nhật dữ liệu pháp lý: …',
    ])
      expect(f({ tn: 1, hoan: { at: OLD, by: 'auto', lyDo } }, NOW)).toBe(false);
  });
  it('làm lại như nút Bỏ tạm hoãn; tắt được ở Cài đặt; đánh dấu Chưa làm thì đếm lại từ đầu', () => {
    expect(panel).toMatch(/if \(S\.opts\.tuLaiHoan === false \|\| !userQuiet\(20000\)\) return;/);
    expect(panel).toMatch(/s0\.hoanLai = \(s0\.hoanLai \|\| 0\) \+ 1;\s*S\.stage\[id\] = s0;\s*if \(!s0\.ld\) redoSet\(id, true\);/);
    expect(panel).toMatch(/'ldUnk', 'hoanLai',\n/);
    expect(panel).toMatch(/s\.hoan = \{ at: now, lyDo: \(extra && extra\.lyDo\) \|\| '', by: by \|\| '',/);
  });
});

describe('TB còn hoãn mà máy không tự làm lại', () => {
  it('ghi một dòng gom theo lý do, chỉ khi danh sách đổi', () => {
    expect(panel).toMatch(/const hoanLaiDuoc = \(s, now\) => hoanLaiVi\(s, now\) === '';/);
    expect(panel).toMatch(/if \(sig !== hoanLaiSig\) \{\s*hoanLaiSig = sig;/);
    expect(panel).toMatch(/\.filter\(\(\[, vi\]\) => vi && vi !== 'khong-hoan' && vi !== 'chờ'\);/);
  });
});
