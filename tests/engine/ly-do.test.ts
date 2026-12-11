// Máy điền ghi lý do tạm hoãn ngắn, đúng chỗ lỗi (người dùng 05/12): “bước: câu lỗi thật”, không icon, không lời dặn.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildEngine } from '../../src/engine/patches.mjs';
import { gonLyDo } from '../../src/shared/ly-do';

const bridge = readFileSync(new URL('../../src/engine/bridge.js', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');

const a = bridge.indexOf('  // --- lý do tạm hoãn ngắn');
const b = bridge.indexOf('  // --- ghi thao tác', a);
if (a < 0 || b < a) throw new Error('không thấy đoạn lý do tạm hoãn trong bridge.js');
const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
const f = new Function('norm', bridge.slice(a, b) + '\nreturn { brGon, brLyDo, brLyDoGcn };');
const { brGon, brLyDo, brLyDoGcn } = f(norm) as {
  brGon: (s: string) => string;
  brLyDo: (buoc: string, loi?: string) => string;
  brLyDoGcn: (tl: string, gcn: string) => string;
};

describe('brLyDo: tên bước + câu lỗi thật', () => {
  it('bước có phần sau “: ” → chỉ giữ tên bước; lời dặn trong câu lỗi bị bỏ', () => {
    expect(
      brLyDo('Giấy tờ đính kèm: Đơn đăng ký + Thông báo xác nhận', 'hàng chờ chưa có file DDK + TBXN của hồ sơ KH2959.07444.150.58 – thả file vào bảng điền rồi bấm lại')
    ).toBe('Giấy tờ đính kèm: hàng chờ chưa có file DDK + TBXN của hồ sơ KH2959.07444.150.58');
  });

  it('câu lỗi có icon và hướng dẫn bấm nút', () => {
    expect(brLyDo('Hồ sơ đang mở', '✗ trang đang hiện hộp “Chọn giấy chứng nhận…” – bạn trả lời hộp đó trước rồi bấm “▶ Chạy cả TB”')).toBe(
      'Hồ sơ đang mở: trang đang hiện hộp “Chọn giấy chứng nhận…”'
    );
  });

  it('chưa có câu lỗi → “Dừng ở bước …”; không biết bước → chỉ câu lỗi', () => {
    expect(brLyDo('Thửa 8 tờ 150 (1/1)', '')).toBe('Dừng ở bước Thửa 8 tờ 150 (1/1)');
    expect(brLyDo('', 'không thấy nút Lưu')).toBe('Không thấy nút Lưu');
    expect(brLyDo('', '')).toBe('Dừng giữa chừng');
  });

  it('không lộ số giấy tờ', () => {
    expect(brLyDo('Chủ 1', 'số CCCD 024076000444 đã có trong hệ thống')).toBe('Chủ 1: số CCCD … đã có trong hệ thống');
  });

  it('cùng luật với bảng bên (src/shared/ly-do.ts)', () => {
    for (const s of [
      '🤖 vướng ở bước “Giấy tờ đính kèm: Đơn đăng ký” – xem dòng báo của lần chạy; sửa xong bỏ tạm hoãn để 🤖 làm lại',
      'Lỗi Lưu kho hồ sơ quét: tập tin TBXN chưa được ký số – ký số tập tin, thả lại file rồi bỏ tạm hoãn để 🤖 làm lại',
      'Tồn tại thửa 2/158: VBDLIS hỏi “Thửa đất đã tồn tại” – tiện ích bấm “Không”, không nhập thửa này; xem lại rồi bỏ tạm hoãn · CCCD 024076000444',
    ])
      expect(brGon(s)).toBe(gonLyDo(s));
  });
});

describe('thửa đã có GCN', () => {
  it('ghi rõ tờ, thửa, số GCN; câu đã gọn sẵn (ghi lại không bị nối trùng)', () => {
    const s = brLyDoGcn('119/139', 'số phát hành Q 773853, số vào sổ H00147, ngày vào sổ 01/10/1999');
    expect(s).toBe('Tờ 139 thửa 119 đã có GCN (số phát hành Q 773853, số vào sổ H00147, ngày vào sổ 01/10/1999): VBDLIS hỏi chọn GCN biến động, chưa nhập thửa này');
    expect(brGon(s)).toBe(s);
  });

  it('không biết thửa nào', () => {
    expect(brLyDoGcn('', '')).toBe('Có thửa đã có GCN: VBDLIS hỏi chọn GCN biến động, chưa nhập thửa này');
  });
});

describe('bản vá ly-do-gon', () => {
  const engine = buildEngine(panel, bridge);

  it('lý do tạm hoãn khi vướng mang câu lỗi thật; câu cũ chung chung không còn', () => {
    expect(engine).toContain('const nsReason = (c, m) => {');
    expect(engine).toContain('return brLyDo(t, m);');
    expect(engine).toContain("lyDo: nsReason(cur, e && e.actHtml ? 'đã bấm nhưng chưa rõ kết quả, cần bạn xác nhận' : m) + kem,");
    expect(engine).toContain('why: nsReason(cur, failMsg),');
    expect(engine).not.toContain('xem dòng báo của lần chạy; sửa xong bỏ tạm hoãn');
  });

  it('máy tự ghi thì làm gọn, bạn tự gõ thì giữ nguyên', () => {
    expect(engine).toContain("lyDo: by === 'auto' ? brGon((extra && extra.lyDo) || '') : (extra && extra.lyDo) || '',");
  });

  it('đứng mãi một cửa sổ dùng câu mới; thửa có GCN không còn tạm hoãn cả TB', () => {
    expect(engine).not.toContain('const lyDo1 = brGon(brLyDoGcn(tl, gcn));');
    expect(engine).toContain("lyDo: `${h && h.why ? h.why : 'Đứng ở ' + w.kind}, tự làm lại ${RESUME_MAX} lần không qua`");
  });

  it('máy điền sau bản vá vẫn là mã JS hợp lệ', () => {
    expect(() => new Function(engine)).not.toThrow();
  });
});
