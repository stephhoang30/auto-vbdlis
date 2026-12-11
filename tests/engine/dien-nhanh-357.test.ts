// (11/12, người dùng: “check folder mới xem có gì xịn tích hợp vào”) các sửa lỗi chạy thật 07–10/12 của VBDLIS Điền Nhanh 3.5.5–3.5.7
// chuyển sang máy điền: thông báo vô hại không tính lỗi, trang lỗi máy chủ tự tải lại nhanh, lý do tạm hoãn kèm chữ thông báo của trang,
// bớt chờ ở Lưu hồ sơ / Thực thi / thửa tồn tại, TB không còn thửa để nhập thì hoãn trước khi thêm chủ.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildEngine } from '../../src/engine/patches.mjs';

const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');
const bridge = readFileSync(new URL('../../src/engine/bridge.js', import.meta.url), 'utf8');

const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

function cut(start: string, end: string) {
  const a = panel.indexOf(start);
  const b = panel.indexOf(end, a + start.length);
  if (a < 0 || b < a) throw new Error(`không thấy ${start.trim()}`);
  return panel.slice(a, b);
}

interface Toast {
  t: number;
  text: string;
  raw: string;
  cls: string;
  toast: boolean;
}
const toast = (raw: string, cls = 'toast toast-error', t = Date.now()): Toast => ({ t, text: norm(raw), raw, cls, toast: true });

const toastLib = (toasts: Toast[]) =>
  new Function(
    'norm',
    'S',
    cut('  const ERR_TOAST =', '\n\n') + '\n' + cut('  const pageMsgRecent =', '  // hộp báo LỖI bạn đã dạy') + '\nreturn { toastBad, pageMsgRecent };'
  )(norm, { toasts }) as { toastBad: (x: Toast) => boolean; pageMsgRecent: (ms?: number) => string };

describe('thông báo vô hại của trang không tính là lỗi', () => {
  const { toastBad } = toastLib([]);
  it('“Có 0 thửa đất đang được thụ lý…”, “không thể mở tập tin của bạn” → không lỗi, kể cả khung toast-warning', () => {
    expect(toastBad(toast('Có 0 thửa đất đang được thụ lý trong hồ sơ khác', 'toast toast-warning'))).toBe(false);
    expect(toastBad(toast('Xin lỗi! Chúng tôi không thể mở tập tin của bạn. Vui lòng thử lại', 'toast toast-error'))).toBe(false);
  });
  it('lỗi thật vẫn là lỗi', () => {
    expect(toastBad(toast('Lưu hồ sơ không thành công'))).toBe(true);
    expect(toastBad(toast('Có 2 thửa đất đang được thụ lý trong hồ sơ khác', 'toast toast-warning'))).toBe(true);
    expect(toastBad(toast('Lưu hồ sơ thành công', 'toast toast-success'))).toBe(false);
  });
});

describe('lý do tạm hoãn kèm chữ thông báo lỗi của trang', () => {
  it('lấy 2 câu lỗi gần nhất khác nhau, che dãy số dài, bỏ câu cũ và câu thành công', () => {
    const now = Date.now();
    const { pageMsgRecent } = toastLib([
      toast('Lỗi cũ', 'toast toast-error', now - 60000),
      toast('Lưu thành công', 'toast toast-success', now - 1000),
      toast('Không thể lưu: CCCD 001203004567 đã tồn tại', 'toast toast-error', now - 5000),
      toast('Không thể lưu: CCCD 001203004567 đã tồn tại', 'toast toast-error', now - 4000),
      toast('Có 0 thửa đất đang được thụ lý trong hồ sơ khác', 'toast toast-warning', now - 3000),
    ]);
    expect(pageMsgRecent(20000)).toBe('Không thể lưu: CCCD … đã tồn tại');
  });
  it('không có lỗi gần đây → chuỗi rỗng', () => {
    expect(toastLib([]).pageMsgRecent()).toBe('');
  });
  it('bản build ghi kèm vào lý do khi vướng', () => {
    const engine = buildEngine(panel, bridge);
    expect(engine).toContain('const pm = pageMsgRecent(20000);');
    expect(engine).toContain("lyDo: nsReason(cur, e && e.actHtml ? 'đã bấm nhưng chưa rõ kết quả, cần bạn xác nhận' : m) + kem,");
  });
});

describe('trang lỗi máy chủ VBDLIS (502/503/504)', () => {
  const detect = (title: string, body: string) =>
    (new Function('norm', 'document', cut('  function serverErrPage() {', '  setTimeout(() => {') + '\nreturn serverErrPage();')(norm, {
      title,
      body: { innerText: body },
    }) as string);
  it('nhận đúng trang lỗi của bộ cân bằng tải', () => {
    expect(detect('503 Service Unavailable', '503 Service Unavailable\nNo server is available to handle this request.')).toBe('503');
    expect(detect('502 Bad Gateway', '502 Bad Gateway\nnginx')).toBe('502');
    expect(detect('', '504 Gateway Time-out')).toBe('504');
  });
  it('trang VBDLIS bình thường có chữ 503 thì không tính', () => {
    expect(detect('VBDLIS', 'Hồ sơ số 503 đã tiếp nhận')).toBe('');
    expect(detect('VBDLIS', 'x'.repeat(1200) + ' 503 Service Unavailable')).toBe('');
  });
  it('trang lỗi máy chủ không đi vào bộ tải lại chậm 1–10 phút', () => {
    expect(cut('  function deadPageReload() {', '    const now = Date.now();')).toContain('if (serverErrPage()) return;');
  });
});

describe('bớt chờ ở các bước (3.5.6, 3.5.7)', () => {
  it('Lưu hồ sơ: thấy câu thành công trong danh sách thông báo hoặc trang đã sang màn hồ sơ thì đi tiếp; trang báo lỗi quá 3 giây thì dừng', () => {
    const loop = cut("        cur.wait('đã bấm, chờ trang lưu…');", "          if (Date.now() - t0 > (asked ? WAIT_MAX_MS : 90000))");
    expect(loop).toContain('/luu ho so thanh cong/.test(x.text)');
    expect(loop).toContain('btnXuLyHoSo() && !btnLuuHoSo() && !(await topNow())');
    expect(loop).toContain('toastBad(x) && !SBN_USED.test(x.text)');
  });
  it('Thực thi: cửa sổ chọn người đứng yên 20 giây, trang không xử lý, không thông báo → báo sớm', () => {
    const w = cut('    const waitThucThi = async (m, t0) => {', '    // cửa sổ “Chọn người xử lý tác vụ tiếp theo”');
    expect(w).toContain("why: '20 giây cửa sổ chọn người chưa đóng (trang không xử lý, không có thông báo)'");
  });
  it('thửa trang đã báo tồn tại / biến động: chỉ xem lại 1,5 giây', () => {
    expect(panel).toContain('for (let k = 0; k < (tonTai ? 3 : 16) && !ok; k++) {');
    expect(panel).toContain('for (let k = 0; k < (tonTaiT ? 3 : 16) && !inTable; k++) {');
  });
  it('bảng chọn người: dòng khác cũng có dấu chọn → bỏ chọn dòng đó', () => {
    expect(panel).toContain('const others = mk.filter((r) => accNorm(r.acc) !== want);');
  });
  it('số biên nhận đã dùng mà không thấy hồ sơ: 10 phút mới tìm lại, 2 lần thì tạm hoãn', () => {
    expect(panel).toContain("wait: 1, why: 'daDung'");
    expect(panel).toContain('S.daMiss[idD] >= 2');
  });
  it('Hộ gia đình “Hết thời gian chờ” hai lần → xem lại cây đơn trước khi báo lỗi', () => {
    expect(panel).toContain('hgdOk = (await donHasSettled(hgdIt)) === true;');
  });
});

describe('TB không còn thửa để nhập: tạm hoãn trước khi thêm chủ', () => {
  const block = cut('      // (11/12, theo 3.5.6) 🤖: mọi thửa của TB đã biết', "      const hgdIt = isNP() ? items.find((x) => x.key === 'chu0') : null;");
  it('chỉ khi 🤖, mọi thửa đều đã biết bị bỏ qua, không có thửa thiếu số', () => {
    expect(block).toContain('if (fromAuto && AUTO()) {');
    expect(block).toContain('thua0.length && !noId.length && thua0.every((x) => x.sk)');
  });
  it('thửa “lần trước bỏ qua” mà đơn đã có thì làm như cũ', () => {
    expect(block).toContain("x.sk.kind === 'boQua' && (await donHas(x)) === true");
  });
  it('tạm hoãn rồi làm TB khác', () => {
    expect(block).toContain("markStage(id, 'hoan', 'auto'");
    expect(block).toContain('e.hoanSkip = true;');
  });
});
