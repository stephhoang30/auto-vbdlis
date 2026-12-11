// (08/12 tối, TB 1517 “Thân”) phường Lục Nam hạn chế hiển thị tổ dân phố: 🤖 gõ “Thân” đúng lúc VBDLIS vẽ lại ô → kết quả tìm bị xóa, TB tạm hoãn
// “có trong danh mục VBDLIS nhưng ô chọn không hiện”, rồi cửa sổ Thông tin hộ gia đình còn mở làm cả lô dừng chờ người đóng.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const lib = readFileSync(new URL('../../src/legacy/np-lib.js', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');

function cut(src: string, start: string, end: string) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + start.length);
  if (a < 0 || b < a) throw new Error(`không thấy ${start.trim()}`);
  return src.slice(a, b);
}

describe('ô Tổ dân phố: tên có trong danh mục thì gõ tìm lại, không lấy gợi ý gần đúng', () => {
  const f = cut(lib, '  async function sel2Search(el, text, log) {', '  function resolveMdsd(');

  it('gõ tìm tối đa TDP_TIM_LAI lần khi tên có trong danh mục; lần sau đóng ô, chờ danh sách rồi mới gõ', () => {
    expect(lib).toMatch(/const TDP_TIM_LAI = 3;/);
    const loop = f.indexOf('for (let k = 0; k < (known ? TDP_TIM_LAI : 1); k++) {');
    const close = f.indexOf("$(el).select2('close')", loop);
    const wait = f.indexOf('tdpNhan(el) === 1 || optN(el) > 0', loop);
    const ui = f.indexOf('data = await sel2UI(el, pick, text', loop);
    const stop = f.indexOf('if (data || chosen() || hasExact()) break;', loop);
    expect(loop).toBeGreaterThan(0);
    expect(close).toBeGreaterThan(loop);
    expect(wait).toBeGreaterThan(close);
    expect(ui).toBeGreaterThan(wait);
    expect(stop).toBeGreaterThan(ui);
  });

  it('danh mục có đúng tên: chọn gợi ý chỉ khi trùng hẳn; dự phòng theo ô chọn cũng chỉ lấy tên trùng hẳn', () => {
    const pick = cut(f, '    const pick = (li) => {', '    const known = ');
    expect(pick.indexOf('if (known) return false;')).toBeGreaterThan(pick.indexOf('if (best >= 4) return true;'));
    expect(f).toMatch(/score\(o\.text\) >= \(known \? 4 : 1\)/);
  });
});

describe('rời TB tạm hoãn: tự đóng cửa sổ Thông tin hộ gia đình', () => {
  const hgd = new Function(`return ${/const HGD_MODAL = (\/.*\/);/.exec(panel)![1]}`)() as RegExp;

  it('HGD_MODAL khớp cửa sổ hộ gia đình, không khớp cửa sổ khác', () => {
    expect(hgd.test('thong tin ho gia dinh')).toBe(true);
    expect(hgd.test('them ho gia dinh')).toBe(true);
    expect(hgd.test('thong tin ca nhan')).toBe(false);
    expect(hgd.test('nhap don dang ky')).toBe(false);
  });

  it('CV_LEAVE_WIN có HGD_MODAL', () => {
    expect(panel).toMatch(/const CV_LEAVE_WIN = \[\.\.\.CHAIN_WIN, HGD_MODAL,/);
  });
});
