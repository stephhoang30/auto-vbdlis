// (07/12, TB 1318 1330 1386 1387 1390 1395) bấm Thực thi chuyển bước Trả kết quả, mở lại hồ sơ mà Quy trình còn bảng cũ (5 tác vụ đã tích)
// → trước đây tạm hoãn ngay “đã bấm nhưng chưa rõ kết quả”, dù VBDLIS đã chuyển. Nay đóng Quy trình, chờ, tìm lại hồ sơ và mở lại (tối đa 3 lần),
// bỏ qua dòng của bảng cũ trong 15 giây.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync('src/legacy/panel.js', 'utf8');

function cut(start: string, end: string) {
  const a = panel.indexOf(start);
  const b = panel.indexOf(end, a + start.length);
  if (a < 0 || b < a) throw new Error(`không thấy ${start.trim()} trong panel.js`);
  return panel.slice(a, b);
}

const fakeTr = (attr: Record<string, string> = {}) => ({ getAttribute: (k: string) => (k in attr ? attr[k] : null) });

function loadCu() {
  const code = cut('  const QT_CU = ', '  // ô “Nhập tên tác vụ cần tìm…”');
  return new Function('slowK', code + '\nreturn { QT_CU, QT_CU_MS, qtRowCu };')(() => 1) as {
    QT_CU: string;
    QT_CU_MS: number;
    qtRowCu: (tr: ReturnType<typeof fakeTr>) => boolean;
  };
}

describe('Quy trình còn bảng cũ sau khi chuyển Trả kết quả', () => {
  it('dòng vừa đánh dấu là dòng cũ, không đọc; quá 15 giây hoặc chưa đánh dấu thì đọc như thường', () => {
    const { QT_CU, QT_CU_MS, qtRowCu } = loadCu();
    expect(qtRowCu(fakeTr())).toBe(false);
    expect(qtRowCu(fakeTr({ [QT_CU]: String(Date.now()) }))).toBe(true);
    expect(qtRowCu(fakeTr({ [QT_CU]: String(Date.now() - QT_CU_MS - 1000) }))).toBe(false);
  });

  it('qtRows bỏ dòng cũ', () => {
    expect(panel).toMatch(/\.filter\(\(r\) => r\.key && !\/\^\(khong co du lieu\|dang tai\|loading\)\/\.test\(r\.key\) && !qtRowCu\(r\.tr\)\)/);
  });

  it('runForward: đang chờ chuyển Trả kết quả thì mở lại tối đa 3 lần trước khi hỏi', () => {
    const rf = cut('    const runForward = async (q) => {', '      if ((v === \'tn\' && s.cv)');
    const a = rf.indexOf('if (pending(s, F.k)) {');
    const b = rf.indexOf("F.k === 'trk' && !s.fwd.tt && trkLai < TRK_LAI_MS.length && (await qtReopenTrk())) return;");
    const c = rf.indexOf('throw ask(', a);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(panel).toMatch(/const TRK_LAI_MS = \[5000, 15000, 30000\];/);
    expect(panel).toMatch(/let trkLai = 0;/);
  });

  it('(08/12) đã ghi mốc chuyển Trả kết quả (trang báo thành công) mà Quy trình còn bước cũ: cũng mở lại tối đa 3 lần trước khi hỏi', () => {
    const rf = cut("      if ((v === 'tn' && s.cv) || (v === 'cv' && s.ld) || (v === 'kq' && s.trk)) {", "      if (stageOf(tb) === 'chua')");
    const b = rf.indexOf("if (v === 'kq' && trkLai < TRK_LAI_MS.length && (await qtReopenTrk())) return;");
    const c = rf.indexOf('throw ask(`TB ${tb.tb} đã ghi nhận chuyển ${F.who}');
    expect(b).toBeGreaterThan(0);
    expect(c).toBeGreaterThan(b);
  });

  it('qtReopenTrk: đóng Quy trình, chờ, đánh dấu dòng cũ rồi mới tìm lại hồ sơ ở danh sách', () => {
    const f = cut('    const qtReopenTrk = async () => {', '    const runForward = async (q) => {');
    const close = f.indexOf("act('closeTop', { win: '^quy trinh xu ly' })");
    const wait = f.indexOf('await sleep(500)');
    const mark = f.indexOf('old.forEach((tr) => tr.setAttribute(QT_CU, now))');
    const search = f.indexOf('await searchList(tb, alive)');
    const open = f.indexOf('await openFromList(tb, r.row)');
    expect(close).toBeGreaterThan(0);
    expect(wait).toBeGreaterThan(close);
    expect(mark).toBeGreaterThan(wait);
    expect(search).toBeGreaterThan(mark);
    expect(open).toBeGreaterThan(search);
  });
});
