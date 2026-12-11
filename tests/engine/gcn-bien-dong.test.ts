// (08/12, người dùng: “extension hay nhảy nhầm vào chọn gcn biến động, fix lại”) VBDLIS tự mở cửa sổ “Chọn giấy chứng nhận thực hiện biến động”
// ngay sau Lưu hồ sơ khi thửa đã có GCN. 🤖 từng đứng chờ ở đó: (1) sau Lưu hồ sơ chỉ chờ nút “Xử lý hồ sơ”, (2) bấm Đóng xong VBDLIS hỏi
// “bỏ qua bước chọn GCN?” mà 🤖 không trả lời, (3) lúc rảnh 🤖 coi cửa sổ đó là hộp hỏi chưa dạy.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[*:：?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function cut(start: string, end: string) {
  const a = panel.indexOf(start);
  const b = panel.indexOf(end, a + start.length);
  if (a < 0 || b < a) throw new Error(`không thấy ${start.trim()}`);
  return panel.slice(a, b);
}

const bdWin = new Function(`return ${/const BD_WIN = (\/.*\/);/.exec(panel)![1]}`)() as RegExp;
const bdSkip = new Function(`return ${/const BD_SKIP = (\{.*\});/.exec(panel)![1]}`)() as { re: string; btn: string[] };

describe('cửa sổ chọn GCN biến động: 🤖 không đứng chờ', () => {
  it('hộp “bỏ qua bước chọn GCN” khớp luật Đồng ý; hộp khác thì không', () => {
    const re = new RegExp(bdSkip.re);
    expect(re.test(norm('Thông báo Bạn có thật sự muốn bỏ qua bước chọn giấy chứng nhận thực hiện biến động hay không? Đồng ý Không'))).toBe(true);
    expect(re.test(norm('Xác nhận Bạn có thật sự muốn thêm mới hồ sơ hay không? Đồng ý Không'))).toBe(false);
    expect(re.test(norm('Thông báo Vui lòng chọn giấy chứng nhận Đồng ý'))).toBe(false);
    expect(bdSkip.btn[0]).toBe('Đồng ý');
    expect(bdSkip.btn).not.toContain('Chọn');
  });

  it('tiêu đề cửa sổ khớp BD_WIN', () => {
    expect(bdWin.test(norm('Chọn giấy chứng nhận thực hiện biến động'))).toBe(true);
    expect(bdWin.test(norm('Chọn giấy chứng nhận'))).toBe(false);
  });

  it('luật Đồng ý nằm trong bộ trả lời hộp của Tự động hết (cvGoBack, waitDialogs dùng chung)', () => {
    expect(/const AUTO_DIALOGS = \[[^\]]*BD_SKIP,[^\]]*BLANK_DLG,?\s*\]/s.test(panel)).toBe(true);
  });

  it('bdGuard: bấm Đóng xong thì Đồng ý hộp bỏ qua bước chọn GCN; không đóng được thì thử các cách khác rồi mới hỏi bạn / tạm hoãn', () => {
    const g = cut('    const bdSkipAns = async (shut) => {', '    const dlgNow = async');
    const yes = g.indexOf("act('answerDialog', { rules: [BD_SKIP], learned: [] })");
    const close = g.indexOf("act('closeTop', { win: BD_WIN.source })");
    const more = g.indexOf("act('closeWin', { win: BD_WIN.source, k })");
    const still = g.indexOf('if (!AUTO()) throw ask(');
    expect(yes).toBeGreaterThan(0);
    expect(close).toBeGreaterThan(yes);
    expect(more).toBeGreaterThan(close);
    expect(still).toBeGreaterThan(more);
  });

  it('sau “Lưu hồ sơ thành công”: vòng chờ nút Xử lý hồ sơ gọi bdGuard (đóng cửa sổ chọn GCN, chờ tiếp)', () => {
    const f = cut("cur = step('Chờ màn hình hồ sơ (nút “Xử lý hồ sơ”)');", 'await runHoso(true);');
    expect(f).toMatch(/for \(let i = 0; i < 50 && !hv; i\+\+\) \{[\s\S]*?await bdGuard\(tb, '', '', cur\);[\s\S]*?hv = /);
  });

  it('cửa sổ chọn GCN không bị coi là hộp hỏi chưa dạy; rời TB tạm hoãn được đóng cửa sổ này', () => {
    expect(panel).toMatch(/const BOX_WIN = \[[^\n]*BD_WIN\];/);
    expect(panel).toMatch(/const CV_LEAVE_WIN = \[[^\n]*BD_WIN\];/);
  });

  it('🤖 rảnh mà cửa sổ chọn GCN đang mở → chữ ký bd:<TB>; runAll xử lý bằng bdGuard', () => {
    const scr = cut('  async function autoScreen() {', '    if (top && CHOOSER_MODAL.test(k)) {');
    expect(scr).toMatch(/if \(top && BD_WIN\.test\(k\)\) \{[\s\S]*?return x \? `bd:\$\{x\.tb\}` : '';/);
    expect(scr).toMatch(/act\('answerDialog', \{ rules: \[BD_SKIP\], learned: \[\] \}\)/);
    const run = cut("if (fromAuto && fromAuto.startsWith('cvback:')) {", "if (fromAuto && fromAuto.startsWith('golist:')) {");
    expect(run).toMatch(/if \(top0 && BD_WIN\.test\(k0\)\) \{[\s\S]*?fromAuto\.startsWith\('bd:'\)[\s\S]*?await bdGuard\(tb, '', '', cur\);/);
  });

  it('(08/12 TB 1528) trước “Xử lý hồ sơ”: cửa sổ chọn GCN hiện chậm, bộ điền đếm là hộp → bdGuard đóng rồi xem lại hộp, không hỏi bạn', () => {
    const f = cut('    const openQt = async (wantSo) => {', "cur = step('Bấm “Xử lý hồ sơ”');");
    const d0 = f.indexOf('let d0 = await dlgNow([], true);');
    const bd = f.indexOf("if (d0 && BD_WIN.test(norm(d0.title || d0.text || '')", d0);
    const guard = f.indexOf("if (await bdGuard(tb, '', '', cur)) d0 = await dlgNow([], true);", bd);
    const ask = f.indexOf('if (d0) throw ask(', d0);
    expect(d0).toBeGreaterThan(0);
    expect(bd).toBeGreaterThan(d0);
    expect(guard).toBeGreaterThan(bd);
    expect(ask).toBeGreaterThan(guard);
    expect(bdWin.test(norm('Chọn giấy chứng nhận thực hiện biến động: Chọn giấy chứng nhận thực hiện biến động#Số phát hànhSố hồ sơ gốc'))).toBe(true);
  });

  it('lý do tạm hoãn “Thửa biến động” không tự làm lại', () => {
    const m = /const HOAN_KHONG_LAI = (\/.*\/);/.exec(panel)!;
    const re = new Function(`return ${m[1]}`)() as RegExp;
    expect(re.test(norm('Thửa biến động: đã có GCN (số phát hành AB 123) – VBDLIS hỏi “Chọn giấy chứng nhận thực hiện biến động”'))).toBe(true);
  });
});
