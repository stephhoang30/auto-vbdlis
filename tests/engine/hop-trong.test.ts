// Hộp “THÔNG BÁO” trống của VBDLIS (06/12, TB 1205 + 1246): luật BLANK_DLG trong panel.js chỉ khớp hộp không có chữ nội dung.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');
const npLib = readFileSync(new URL('../../src/legacy/np-lib.js', import.meta.url), 'utf8');

const line = /const BLANK_DLG = (\{.*\});/.exec(panel);
if (!line) throw new Error('không thấy BLANK_DLG trong panel.js');
const rule = new Function(`return ${line[1]}`)() as { re: string; btn: string[]; sole: boolean };
const re = new RegExp(rule.re);

// như norm của filler.js: bỏ dấu, chữ thường, gộp khoảng trắng
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[*:：?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('hộp Thông báo trống', () => {
  it('khớp hộp chỉ có tiêu đề và một nút (chữ dính liền, có dấu ×)', () => {
    for (const t of ['Thông báoĐồng ý', '× Thông báo  Đồng ý', 'THÔNG BÁO ĐỒNG Ý', 'Thông báo OK'])
      expect(re.test(norm(t)), t).toBe(true);
  });
  it('không khớp hộp có chữ nội dung hay hộp hỏi', () => {
    for (const t of [
      'Thông báo Thửa đất đã tồn tại Đồng ý',
      'Thông báo Lưu hồ sơ thành công Đồng ý',
      'Xác nhận Bạn có thật sự muốn thêm mới hồ sơ hay không? Đồng ý Không',
      'Thông báo Đồng ý Không',
    ])
      expect(re.test(norm(t)), t).toBe(false);
  });
  it('chỉ bấm khi hộp có đúng một nút', () => {
    expect(rule.sole).toBe(true);
  });
  it('nằm trong bộ trả lời hộp của Tự động hết', () => {
    expect(/const AUTO_DIALOGS = \[[^\]]*BLANK_DLG,?\s*\]/s.test(panel)).toBe(true);
  });
  it('bước Hộ gia đình của np-lib bấm lại khi cửa sổ không mở', () => {
    expect(npLib).toMatch(/for \(let k = 0; k < 3 && !hm; k\+\+\)/);
  });
});

// Lấy riêng hàm nextTodo của panel.js, chạy với dữ liệu giả
function loadNextTodo(S: any, recv: string) {
  const a = panel.indexOf('  function nextTodo(noWrap, fromIdx) {');
  const b = panel.indexOf('\n  }\n', a);
  if (a < 0 || b < a) throw new Error('không thấy nextTodo trong panel.js');
  const body = panel.slice(a, b + 4) + '\nreturn nextTodo;';
  const stageOf = (tb: any) => {
    const s = tb && S.stage[String(tb.tb)];
    return s && s.xong ? 'xong' : s && s.hoan ? 'hoan' : s && (s.tn || s.don) ? 'tn' : 'chua';
  };
  return new Function('S', 'recvTB', 'stageOf', 'AUTO', body)(S, () => S.data.find((x: any) => x.tb === recv), stageOf, () => true);
}

describe('bỏ tạm hoãn không sót TB', () => {
  const data = ['1204', '1205', '1246', '1252', '1253'].map((tb) => ({ tb }));
  it('Tự động không quay lại TB phía trước con trỏ khi không có TB bỏ hoãn', () => {
    const S = { data, stage: { '1204': { xong: 1 }, '1246': { tn: 1 }, '1252': { tn: 1 }, '1253': { tn: 1 } }, autoHold: new Map(), redo: [] };
    expect(loadNextTodo(S, '1253')(true)).toBeNull();
  });
  it('hết TB phía sau thì quay lại tiếp nhận TB vừa bỏ hoãn', () => {
    const S = { data, stage: { '1204': { xong: 1 }, '1246': { tn: 1 }, '1252': { tn: 1 }, '1253': { tn: 1 } }, autoHold: new Map(), redo: ['1205'] };
    expect(loadNextTodo(S, '1253')(true)).toEqual({ tb: '1205' });
  });
  it('TB bỏ hoãn đang bị 🤖 giữ chờ thì chưa lấy', () => {
    const S = { data, stage: { '1204': { xong: 1 }, '1246': { tn: 1 }, '1252': { tn: 1 }, '1253': { tn: 1 } }, autoHold: new Map([['1205', {}]]), redo: ['1205'] };
    expect(loadNextTodo(S, '1253')(true)).toBeNull();
  });
  it('cửa sổ Thêm hiện chậm: cả bước đơn lẫn bước tiếp nhận chờ tới 75 giây, hộp trống thì bấm Thêm lại', () => {
    expect(panel).toMatch(/const waitLateWin = async \(isWin, reopen\) => \{[\s\S]{0,200}k < 75/);
    expect(panel.match(/await waitLateWin\(/g)?.length).toBe(2);
  });
  it('nút Bỏ tạm hoãn đưa TB chưa chuyển lãnh đạo vào danh sách làm lại', () => {
    expect(panel).toMatch(/delete s0\.hoan;[\s\S]{0,400}if \(!s0\.ld\) redoSet\(id, true\);/);
  });
});
