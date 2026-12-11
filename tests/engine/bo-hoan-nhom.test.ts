// (11/12) bảng bên, màn Hoãn: TB tạm hoãn gom theo nhóm lý do, nút “Bỏ hoãn” cả nhóm → lệnh unhoan của máy điền
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const bridge = readFileSync(new URL('../../src/engine/bridge.js', import.meta.url), 'utf8');
const side = readFileSync(new URL('../../src/sidepanel/main.ts', import.meta.url), 'utf8');

const a = bridge.indexOf("      case 'unhoan': {");
const b = bridge.indexOf("      case 'clearAsks':", a);
const body = bridge.slice(a, b).replace("      case 'unhoan': {", '{');

function run(stage: Record<string, Record<string, unknown>>, tbs: unknown, chay: string[] = []) {
  const saved: string[] = [];
  const redo: string[] = [];
  let pause: boolean | null = null;
  let drawn = 0;
  const S = { stage };
  const fn = new Function('m', 'S', 'doiTienDoDuoc', 'redoSet', 'saveStage', 'setSweepPause', 'renderTop', body);
  const r = fn(
    { cmd: 'unhoan', tbs },
    S,
    (id: string) => !chay.includes(id),
    (id: string, on: boolean) => on && redo.push(id),
    (id: string) => saved.push(id),
    (on: boolean) => (pause = on),
    () => drawn++
  ) as { n: number };
  return { r, S, saved, redo, pause, drawn };
}

describe('lệnh unhoan', () => {
  it('chỉ xóa dấu hoãn, giữ tiến độ; TB chưa chuyển lãnh đạo vào danh sách làm lại', () => {
    const x = run(
      {
        '1': { tn: 5, don: 6, hoan: { at: 1, lyDo: 'a' }, boQua: ['1|2'] },
        '2': { tn: 5, ld: 7, hoan: { at: 1, lyDo: 'b' } },
        '3': { hoan: { at: 1, lyDo: 'c' } },
      },
      ['1', '2', '3']
    );
    expect(x.r).toEqual({ n: 3 });
    expect(x.S.stage['1']).toEqual({ tn: 5, don: 6, boQua: ['1|2'] });
    expect(x.S.stage['2']).toEqual({ tn: 5, ld: 7 });
    expect(x.S.stage['3']).toBeUndefined();
    expect(x.redo).toEqual(['1', '3']);
    expect(x.saved).toEqual(['1', '2', '3']);
    expect(x.pause).toBe(false);
    expect(x.drawn).toBe(1);
  });

  it('bỏ qua TB không hoãn, TB 🤖 đang chạy, dữ liệu lạ', () => {
    const x = run({ '1': { tn: 5 }, '2': { hoan: { at: 1 } }, '3': { hoan: { at: 1 } } }, ['1', '2', '3', '9'], ['3']);
    expect(x.r).toEqual({ n: 1 });
    expect(x.S.stage['3']).toEqual({ hoan: { at: 1 } });
    expect(run({}, 'x').r).toEqual({ n: 0 });
    expect(run({}, 'x').drawn).toBe(0);
  });
});

describe('bảng bên', () => {
  it('Tự Kết ISO bật sẵn (chưa chọn gì thì bật)', () => {
    expect(side).toContain("tog('tuISO', 'Tự Kết ISO', true)");
  });
  it('màn Hoãn gom nhóm, mỗi nhóm một nút Bỏ hoãn, hỏi lại trước khi gửi', () => {
    expect(side).toContain("if (S.filter === 'hoan') return nhomHoanHtml(rows, cur);");
    expect(side).toContain('data-a="unhoanNhom" data-g="${n.k}"');
    const c = side.slice(side.indexOf("    case 'unhoanNhom': {"), side.indexOf("    case 'ldChip':"));
    expect(c).toContain('S.sheet = {');
    expect(c).toContain("{ label: 'Hủy' },");
    expect(c).toContain("send({ cmd: 'unhoan', tbs })");
  });
  it('thẻ Tạm hoãn ở màn Hồ sơ: tiêu đề, câu, dòng nhãn và giá trị, nút Bỏ hoãn cho đúng TB (11/12)', () => {
    expect(side).toContain('askCard = thongBaoHtml(id!, r, !!vm.hoan, lines);');
    expect(side).toContain('data-a="unhoan1" data-tb="${esc(id)}"');
    const c = side.slice(side.indexOf("case 'unhoan1': {"), side.indexOf("case 'unhoanNhom': {"));
    expect(c).toContain('el.dataset.tb || curId()');
    expect(c).toContain("send({ cmd: 'unhoan', tbs: [id] })");
    // câu “TB … đang TẠM HOÃN …” của máy điền không lặp lại trong thẻ, chỉ giữ nút
    expect(side).toContain("hoan && /tam hoan/i.test(khongDau(x.text || '')) ? '' : dongMay(x.text || '')");
  });
});
