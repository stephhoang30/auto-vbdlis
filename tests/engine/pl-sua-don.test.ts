// (09/12, bạn: “Sửa tiện ích”) tác vụ Cập nhật dữ liệu pháp lý không qua vì ĐƠN, trước đây TB bị tạm hoãn chờ người sửa tay:
//  TB 1507 (và 1298 ngày 07/12): “chưa đáp ứng nhóm 1 … không có giấy chứng nhận” – đơn còn Điều kiện cấp giấy = Đủ điều kiện
//  TB 1293: “Biến động: KHÔNG CÓ THÔNG TIN”, không có dòng “Đơn đăng ký” – đơn có trên VBDLIS mà không gắn vào hồ sơ
// Nay 🤖 tự sửa đơn rồi làm lại pháp lý MỘT lần; sửa không được → tạm hoãn như cũ.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');

const norm = (s: string) =>
  s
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

const plDk = new Function(`return ${/const PL_DK = (\/.*\/);/.exec(panel)![1]}`)() as RegExp;
const plRoi = new Function(`return ${/const plRoi = (\(t\) => .*);\n/.exec(panel)![1]}`)() as (t: string) => boolean;
const plHoanRe = new Function(`return ${/const PL_HOAN = (\/.*\/);/.exec(panel)![1]}`)() as RegExp;

describe('nhận ra lỗi pháp lý do đơn', () => {
  it('“không có giấy chứng nhận” (TB 1507) là lỗi pháp lý và khớp PL_DK; “không có mã định danh” thì không', () => {
    const t = norm('KHÔNG THỂ CẬP NHẬT DỮ LIỆU PHÁP LÝ Thông tin đăng ký chưa đáp ứng nhóm 1 – Thửa đất số 5(84), 230(91), 507(91): không có giấy chứng nhận');
    expect(plHoanRe.test(t)).toBe(true);
    expect(plDk.test(t)).toBe(true);
    expect(plDk.test(norm('Thông tin đăng ký chưa đáp ứng nhóm 1 – Nguyễn Văn A: không có mã định danh cá nhân'))).toBe(false);
  });

  it('“Biến động: KHÔNG CÓ THÔNG TIN” (TB 1293) là đơn rời; cửa sổ thường (Thông tin biến động: Không có thông tin) thì không', () => {
    expect(plRoi(norm('Cập nhật dữ liệu pháp lý Biến động: KHÔNG CÓ THÔNG TIN Thông tin biến động: Không có thông tin Thực hiện Đóng'))).toBe(true);
    expect(plRoi(norm('Cập nhật dữ liệu pháp lý Biến động:KHÔNG CÓ THÔNG TIN'))).toBe(true);
    expect(
      plRoi(norm('× Cập nhật dữ liệu pháp lý Biến động:CẤP GIẤY LẦN ĐẦU Thông tin biến động:Không có thông tin Thông tin trước biến động Không có thông tin Thực hiện Đóng'))
    ).toBe(false);
  });
});

describe('runTask2: sửa đơn rồi làm lại, không sửa được thì tạm hoãn', () => {
  const t2 = cut('  async function runTask2(ctx) {', '  // ▶ ở cửa sổ Quy trình xử lý (hoặc Cập nhật dữ liệu pháp lý)');

  it('plSua: sửa đơn → làm lại runTask2; lỗi plSuaHong → plHoan(null, …, lý do) (tạm hoãn như cũ)', () => {
    const f = cut('    const plSua = async (kind, d, x) => {', '    };\n');
    const fix = f.indexOf('await plSuaDon(kind, d, ctx, x);');
    const hold = f.indexOf('await plHoan(null, ctx, x, c, why);');
    const again = f.indexOf('return runTask2(ctx);');
    expect(fix).toBeGreaterThan(0);
    expect(f).toMatch(/if \(S\.stopReq \|\| !e\.plSuaHong\) throw e;/);
    expect(hold).toBeGreaterThan(fix);
    expect(again).toBeGreaterThan(hold);
  });

  it('hộp “không có giấy chứng nhận”: sửa đơn (dk) trước khi tạm hoãn; hai chỗ gọi plBox trả về kết quả làm lại', () => {
    const f = cut('    const plBox = async (d) => {', '      throw ask(');
    const dk = f.indexOf("PL_DK.test(norm(`${d.title || ''} ${dlgBody(d)}`)) && plSuaDuoc(hx, 'dk')) return plSua('dk', d, hx);");
    const hoan = f.indexOf('if (hx && plSole(d)) await plHoan(d, ctx, hx, c);');
    expect(dk).toBeGreaterThan(0);
    expect(hoan).toBeGreaterThan(dk);
    expect(t2).toContain('if (PL_HOAN.test(norm(`${d0.title} ${d0.text}`))) return plBox(d0);');
    expect(t2).toContain('if (bad && PL_HOAN.test(t)) return plBox(d);');
  });

  it('không có dòng “Đơn đăng ký”, cửa sổ ghi Biến động: KHÔNG CÓ THÔNG TIN → sửa đơn (roi) trước khi báo lỗi', () => {
    const f = cut("    if (!(await waitUntil(() => donNodes().length && !document.querySelector('#treeGiayChungNhanSBD .jstree-loading'), 20000, alive))) {", '    const nodes = donNodes();');
    const roi = f.indexOf("return plSua('roi', null, hr);");
    const err = f.indexOf("throw new Error('tab “Thông tin sau biến động” chưa hiện dòng “Đơn đăng ký”");
    expect(f).toMatch(/plRoi\(norm\(win \? win\.textContent : ''\)\) && plSuaDuoc\(hr, 'roi'\)/);
    expect(f).toContain('ctx.known && ctx.known() ? ctx.curTb() : null');
    expect(roi).toBeGreaterThan(0);
    expect(err).toBeGreaterThan(roi);
  });
});

describe('plSuaDon: các bước như bạn sửa tay', () => {
  const f = cut('  async function plSuaDon(kind, d, ctx, x) {', '  // hộp “Tập tin … chưa được ký số!');
  const at = (s: string) => {
    const i = f.indexOf(s);
    if (i < 0) throw new Error(`không thấy ${s}`);
    return i;
  };

  it('mỗi TB, mỗi lỗi chỉ sửa một lần: ghi dấu trước mọi cú bấm; plSuaDuoc xem dấu đó', () => {
    expect(at('S.done[plSuaKey(x.tb, kind)] = Date.now();')).toBeLessThan(at('ok.click()'));
    expect(panel).toMatch(/const plSuaDuoc = \(x, kind\) => \{\n\s+if \(!x \|\| !AUTO\(\) \|\| !optOn\('tuQT'\) \|\| S\.done\[plSuaKey\(x\.tb, kind\)\]\) return false;/);
    expect(panel).toContain("const plSuaKey = (tb, kind) => `${tb}|plSua|${kind}`;");
  });

  it('dữ liệu TB để “Đủ điều kiện” thì không sửa lỗi dk', () => {
    const g = cut('  const plSuaDuoc = (x, kind) => {', '  };\n');
    expect(g).toMatch(/!\/\^du dieu kien\/\.test\(dk\)/);
  });

  it('thứ tự: đóng pháp lý → Nhập đăng ký → (roi) Tra cứu theo số giấy tờ, Chọn → Điều kiện cấp giấy → Lưu → Hoàn tất → Đóng → Quy trình', () => {
    const order = [
      'await plCloseWin(alive)',
      "qtTaskLink('NhapDangKy', 'Nhập đăng ký')",
      "btnText(b) === 'tra cuu don dang ky'",
      "el.value = n === 'soGiayTo' ? gt : '';",
      "btnText(b) === 'chon'",
      "await fillSec('donDK', { dieuKienCapGiay: dv.dieuKienCapGiay })",
      "await press('Lưu thông tin đăng ký', 'lt', 'Cập nhật đơn đăng ký thành công');",
      "await press('Hoàn tất', 'don', 'Lưu đơn đăng ký thành công');",
      "act('clickBtn', { texts: ['Đóng'], inModal: true, win: DON_WIN_SRC })",
      "/^quy trinh xu ly\\b/.test(modalKey(tp))",
    ].map(at);
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1]);
  });

  it('chỉ chọn đơn có mã = số biên nhận của TB; danh sách có đơn hồ sơ khác thì không sửa', () => {
    expect(f).toContain('const mine = (r) => tbOfSo(r.ma).list.includes(x);');
    expect(f).toContain("if (rows.some((r) => !mine(r))) throw hong('Danh sách đăng ký của hồ sơ có đơn của hồ sơ khác');");
    expect(f).toMatch(/if \(found\.length === 1\) \{/);
  });

  it('hộp lạ sau Lưu / Hoàn tất → không sửa được (không tự bấm)', () => {
    expect(f).toMatch(/act\('answerDialog', \{ rules: AUTO_DIALOGS, learned: \[\] \}\)\)\.some\(\(r\) => r\.ok\)\) throw hong\(/);
  });
});

describe('plHoan dùng cho sửa đơn không được', () => {
  const f = cut('  async function plHoan(d, ctx, x, c, why0) {', '  // đóng cửa sổ Cập nhật dữ liệu pháp lý (không lưu)');

  it('không có hộp → không bấm Đồng ý; đóng cửa sổ đơn trước cửa sổ pháp lý; còn cửa sổ đơn thì báo bạn', () => {
    expect(f).toContain('const why = why0 || plWhy(d);');
    expect(f.indexOf('if (d) {')).toBeLessThan(f.indexOf('ok.click();'));
    expect(f.indexOf("if (!d && (await plCloseDon(alive))) shut.push('Nhập đơn đăng ký');")).toBeLessThan(f.indexOf("shut.push('Cập nhật dữ liệu pháp lý')"));
    expect(f).toContain("(traCuuWin() || donDsBox()) && 'cửa sổ Nhập đơn đăng ký',");
  });
});

describe('nhập đơn thường: kiểm lại Điều kiện cấp giấy ngay trước Lưu thông tin đăng ký', () => {
  it('fillSec Điều kiện cấp giấy trước pressDon Lưu thông tin đăng ký', () => {
    const chk = panel.indexOf("cur = step('Kiểm lại Điều kiện cấp giấy');");
    const luu = panel.indexOf("await pressDon('Lưu thông tin đăng ký', 'lt', 'Cập nhật đơn đăng ký thành công');");
    expect(chk).toBeGreaterThan(0);
    expect(luu).toBeGreaterThan(chk);
    expect(panel.slice(chk, luu)).toContain("await fillSec('donDK', { dieuKienCapGiay: dk2 })");
  });
});
