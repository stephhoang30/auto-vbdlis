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
  it('TB đã bấm Lưu hồ sơ mà chưa rõ kết quả: làm lại được (máy tìm ở danh sách trước, không tiếp nhận lại ngay)', () => {
    expect(f({ tnClick: OLD, hoan: { at: OLD, by: 'auto', lyDo: 'hộp báo trống' } }, NOW)).toBe(true);
    expect(f({ tnClick: OLD, hoan: { at: OLD, by: 'auto', lyDo: 'đã bấm Lưu hồ sơ, chưa thấy “Lưu hồ sơ thành công” – kiểm tra trên VBDLIS (hồ sơ có thể đã có)' } }, NOW)).toBe(true);
    expect(f({ tnClick: OLD, hoanLai: 2, hoan: { at: OLD, by: 'auto', lyDo: 'hộp báo trống' } }, NOW)).toBe(false);
    // coi như đã tiếp nhận (chưa chắc) + dấu tnNgo, đưa vào danh sách tìm lại
    expect(panel).toMatch(/if \(luuChuaRo\(s0\)\) \{[\s\S]{0,260}s0\.tnNgo = \{ click: s0\.tnClick, n: 0, at: 0 \};\s*s0\.tn = s0\.tnClick;\s*s0\.tnBy = 'suy';\s*delete s0\.tnClick;/);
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
    expect(panel).toMatch(/s0\.hoanLai = \(s0\.hoanLai \|\| 0\) \+ 1;[\s\S]{0,420}S\.stage\[id\] = s0;\s*if \(!s0\.ld\) redoSet\(id, true\);/);
    expect(panel).toMatch(/'ldUnk', 'hoanLai', 'tnNgo',\n/);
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

// traGone của panel.js: TB tiếp nhận chưa chắc (tnNgo) mà tìm không thấy hồ sơ
describe('TB đã bấm Lưu hồ sơ chưa rõ kết quả: kiểm ở danh sách', () => {
  function make(stage: any, why = '', lanh = true) {
    const a = panel.indexOf('  function traGone(x, r) {');
    const b = panel.indexOf('    if (r && r.row) {', a);
    if (a < 0 || b < a) throw new Error('không thấy traGone trong panel.js');
    const S: any = { stage: { '7': stage }, dsThay: lanh ? Date.now() : 0 };
    const W = { saved: 0, redo: [] as string[] };
    const env = {
      S,
      setMark: (id: string, k: string, v: any) => {
        const s = { ...S.stage[id] };
        if (v == null) delete s[k];
        else s[k] = v;
        S.stage[id] = s;
      },
      goneWhy: () => why,
      saveStage: () => W.saved++,
      redoSet: (id: string, on: boolean) => on && W.redo.push(id),
      renderTop: () => {},
      dsThayGhi: () => {
        S.dsThay = Date.now();
      },
    };
    const f = new Function(...Object.keys(env), panel.slice(a, b) + "\n return { k: 'tiep' }; }\n return traGone;")(...Object.values(env)) as (x: any, r: any) => { k: string; text?: string };
    return { S, W, f };
  }
  const MISS = { none: true, fresh: true };
  it('lần tìm chưa chắc → không đổi gì, lượt sau tìm lại', () => {
    const t = make({ tn: 1, tnBy: 'suy', tnNgo: { click: 1, n: 0, at: 0 } }, 'danh sách chưa tải lại xong');
    expect(t.f({ tb: 7 }, MISS).k).toBe('wait');
    expect(t.S.stage['7'].tnNgo.n).toBe(0);
  });
  it('không thấy hồ sơ lần 1 → tìm lại; lần 2 → bỏ mốc tiếp nhận, tiếp nhận lại (không bao giờ suy ra ✓ Xong)', () => {
    const t = make({ tn: 1, tnBy: 'suy', hoanLai: 1, tnNgo: { click: 1, n: 0, at: 0 } });
    expect(t.f({ tb: 7 }, MISS).k).toBe('wait');
    expect(t.S.stage['7'].tnNgo.n).toBe(1);
    expect(t.S.stage['7'].tn).toBe(1);
    // giữa hai lần tìm chưa có hồ sơ nào khác hiện ra → chưa kết luận
    expect(t.f({ tb: 7 }, MISS).k).toBe('wait');
    expect(t.S.stage['7'].tn).toBe(1);
    expect(t.W.redo).toEqual([]);
    t.S.dsThay = t.S.stage['7'].tnNgo.at + 1; // danh sách vừa tìm ra hồ sơ của TB khác
    expect(t.f({ tb: 7 }, MISS).k).toBe('wait');
    expect(t.S.stage['7']).toEqual({ hoanLai: 1 });
    expect(t.W.redo).toEqual(['7']);
  });
  it('danh sách 10 phút nay chưa tìm ra hồ sơ nào (phiên hỏng): không kết luận, không tiếp nhận lại', () => {
    const t = make({ tn: 1, tnBy: 'suy', tnNgo: { click: 1, n: 1, at: 5 } }, '', false);
    expect(t.f({ tb: 7 }, MISS).k).toBe('wait');
    expect(t.S.stage['7'].tn).toBe(1);
    expect(t.W.redo).toEqual([]);
  });
  it('thấy hồ sơ → đã lưu: bỏ dấu chưa chắc, làm tiếp', () => {
    const t = make({ tn: 1, tnBy: 'suy', tnNgo: { click: 1, n: 1, at: 5 } });
    expect(t.f({ tb: 7 }, { row: {} }).k).toBe('tiep');
    expect(t.S.stage['7']).toEqual({ tn: 1, tnBy: 'suy' });
  });
});

// chkList của panel.js: TB ✓ nào tới lượt kiểm lại ở danh sách
describe('TB ✓ suy ra từ danh sách: kiểm lại định kỳ', () => {
  const PHUT = 60 * 1000;
  function make(stage: any) {
    const a = panel.indexOf('  const CHK_RETRY_MS = ');
    const b = panel.indexOf('  // TB không thấy hồ sơ ở Danh sách hồ sơ thụ lý', a);
    if (a < 0 || b < a) throw new Error('không thấy chkList trong panel.js');
    const S: any = { stage: { '7': stage }, data: [{ tb: 7, soBienNhan: 'x' }], opts: {}, autoHold: new Set(), chkAll: 0 };
    const env = { S, loginName: () => '', accNorm: (x: string) => x };
    const f = new Function(...Object.keys(env), panel.slice(a, b) + '\n return chkList;')(...Object.values(env)) as () => any[];
    return () => f().length;
  }
  const now = Date.now();
  it('✓ suy ra, đã kiểm 40 phút trước → kiểm lại', () => {
    expect(make({ xong: now - 120 * PHUT, xongBy: 'ds', chk: now - 40 * PHUT })()).toBe(1);
  });
  it('✓ suy ra, vừa kiểm 10 phút trước → chưa tới lượt', () => {
    expect(make({ xong: now - 120 * PHUT, xongBy: 'ds', chk: now - 10 * PHUT })()).toBe(0);
  });
  it('✓ suy ra đã quá 1 ngày, đã kiểm → thôi', () => {
    expect(make({ xong: now - 25 * 60 * PHUT, xongBy: 'ds', chk: now - 60 * PHUT })()).toBe(0);
  });
  it('✓ do 🤖 Trả hồ sơ thật, đã kiểm một lần → không kiểm lại', () => {
    expect(make({ xong: now - 120 * PHUT, xongBy: 'auto', chk: now - 40 * PHUT })()).toBe(0);
  });
  it('chưa rõ lãnh đạo trả chưa (ldUnk) → vẫn 10 ngày như cũ', () => {
    expect(make({ xong: now - 3 * 24 * 60 * PHUT, xongBy: 'ds', ldUnk: 1, chk: now - 40 * PHUT })()).toBe(1);
  });
});
