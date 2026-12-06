// (07/12) nút trả lời / đổi tiến độ bấm lúc máy đang chạy: trước đây bị bỏ qua im lặng (🤖 chạy liên tục thì gần như lúc nào cũng đang chạy).
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const panel = readFileSync('src/legacy/panel.js', 'utf8');
const bridge = readFileSync('src/engine/bridge.js', 'utf8');

function load() {
  const a = panel.indexOf('  const doiTienDoDuoc = ');
  const b = panel.indexOf("  root.addEventListener('click', async (e) => {", a);
  if (a < 0 || b < a) throw new Error('không thấy bamAct trong panel.js');
  const S: any = {
    running: false,
    busy: false,
    runTb: '',
    chainTb: null,
    cur: '1300',
    recv: '1300',
    data: [{ tb: '1205' }, { tb: '1244' }, { tb: '1300' }],
    stage: { '1205': { tn: 1, hoan: { at: 1, lyDo: 'x' } }, '1244': { tn: 1, hoan: { at: 1, ask: 1 } } },
    ld: { items: {}, block: 'x' },
    autoFail: new Set(['a']),
  };
  const f = {
    renderTop: vi.fn(),
    markStage: vi.fn((id: string, st: string) => (S.stage[id] = { ...(S.stage[id] || {}), [st]: 1 })),
    redoSet: vi.fn(),
    saveStage: vi.fn(async () => {}),
    setStatus: vi.fn(),
    selectTb: vi.fn((id: string) => !S.running && ((S.cur = String(id)), true)),
    runAll: vi.fn(() => (S.running = true)),
    setSweepPause: vi.fn(),
    dropHold: vi.fn(),
    setEvt: vi.fn(),
    ldSave: vi.fn(),
    renderLd: vi.fn(),
  };
  const env: Record<string, unknown> = {
    S,
    ...f,
    prompt: () => 'lý do',
    confirm: () => true,
    unXongTay: (s: any) => s,
    fmtTime: () => '',
    setChainTb: () => {},
    STAGE_TEXT: {},
    showStage: () => '',
    isAlive: () => true,
    setResult: () => {},
    esc: (s: string) => s,
    DEAD_MSG: '',
    stageOf: () => '',
    setMark: () => {},
    curTB: () => S.data.find((x: any) => x.tb === S.cur),
    audioReady: () => {},
    setInterval: () => 0,
  };
  const names = Object.keys(env);
  const api = new Function(...names, panel.slice(a, b) + '\nreturn { bamAct, bamTiep, ldRedo, doiTienDo, doiTienDoDuoc };')(...names.map((k) => env[k]));
  return { S, f, ...api } as any;
}

describe('bấm nút lúc máy đang chạy', () => {
  it('bỏ hoãn TB khác TB đang chạy → ghi ngay, không đổi TB đang chọn, không chạy', async () => {
    const t = load();
    t.S.running = true;
    t.S.runTb = '1300';
    await t.bamAct({ act: 'unHoan', tb: '1205' });
    expect(t.S.stage['1205'].hoan).toBeUndefined();
    expect(t.f.redoSet).toHaveBeenCalledWith('1205', true);
    expect(t.f.selectTb).not.toHaveBeenCalled();
    expect(t.f.runAll).not.toHaveBeenCalled();
    expect(t.S.bamCho).toEqual([]);
  });
  it('nút của chính TB đang chạy → xếp hàng, lượt chạy xong thì làm', async () => {
    const t = load();
    t.S.running = true;
    t.S.runTb = '1205';
    await t.bamAct({ act: 'unHoan', tb: '1205' });
    expect(t.S.stage['1205'].hoan).toBeTruthy();
    expect(t.S.bamCho).toEqual([{ act: 'unHoan', tb: '1205' }]);
    await t.bamAct({ act: 'unHoan', tb: '1205' });
    expect(t.S.bamCho).toHaveLength(1);
    t.S.running = false;
    t.S.runTb = '';
    await t.bamTiep();
    expect(t.S.stage['1205'].hoan).toBeUndefined();
    expect(t.f.runAll).toHaveBeenCalledTimes(1);
    expect(t.S.bamCho).toEqual([]);
  });
  it('xác nhận (cần chạy TB) → xếp hàng, xong lượt thì chọn TB đó và chạy', async () => {
    const t = load();
    t.S.running = true;
    t.S.runTb = '1300';
    await t.bamAct({ act: 'confirmTn', tb: '1244' });
    expect(t.f.runAll).not.toHaveBeenCalled();
    expect(t.S.stage['1244'].hoan).toBeTruthy();
    t.S.running = false;
    await t.bamTiep();
    expect(t.S.stage['1244']?.hoan).toBeUndefined();
    expect(t.S.cur).toBe('1244');
    expect(t.S.confirmTn).toMatchObject({ tb: '1244' });
    expect(t.f.runAll).toHaveBeenCalledTimes(1);
  });
  it('hai nút cùng hàng chờ: nút đầu chạy TB thì nút ghi tiến độ TB khác vẫn ghi ngay', async () => {
    const t = load();
    t.S.running = true;
    t.S.runTb = '1300';
    await t.bamAct({ act: 'confirmTn', tb: '1244' });
    t.S.busy = true;
    await t.bamAct({ act: 'unHoan', tb: '1205' });
    t.S.busy = false;
    t.S.running = false;
    await t.bamTiep();
    expect(t.S.cur).toBe('1244');
    expect(t.S.stage['1205'].hoan).toBeUndefined();
    expect(t.S.bamCho).toEqual([]);
  });
  it('hồ sơ đang mở (chuỗi) của TB khác cũng chờ', async () => {
    const t = load();
    t.S.running = true;
    t.S.runTb = '1300';
    t.S.chainTb = { tb: '1205' };
    expect(t.doiTienDoDuoc('1205')).toBe(false);
    expect(t.doiTienDoDuoc('1244')).toBe(true);
    await t.bamAct({ act: 'unHoan', tb: '1205' });
    expect(t.S.bamCho).toHaveLength(1);
  });
  it('lãnh đạo: làm lại hồ sơ lúc đang chạy → xếp hàng', async () => {
    const t = load();
    t.S.running = true;
    t.ldRedo('H1');
    expect(t.S.ld.items.H1).toBeUndefined();
    t.S.running = false;
    await t.bamTiep();
    expect(t.S.ld.items.H1).toMatchObject({ so: 'H1', st: 'cho' });
    expect(t.f.runAll).toHaveBeenCalledTimes(1);
  });
  it('đổi tiến độ TB khác lúc đang chạy: đổi ngay, giữ dấu xác nhận của TB đang chạy', () => {
    const t = load();
    t.S.running = true;
    t.S.runTb = '1300';
    t.S.confirmTn = { tb: '1300', at: 1 };
    t.doiTienDo(t.S.data[0], 'hoan');
    expect(t.f.markStage).toHaveBeenCalledWith('1205', 'hoan', 'tay', { lyDo: 'lý do' });
    expect(t.S.confirmTn).toMatchObject({ tb: '1300' });
    t.f.markStage.mockClear();
    t.doiTienDo(t.S.data[2], 'xong');
    expect(t.f.markStage).not.toHaveBeenCalled();
  });
  it('nối vào máy điền', () => {
    expect(panel).toMatch(/S\.running = true;\n\s*S\.stopReq = false;\n\s*S\.runTb = tb \? String\(tb\.tb\) : '';/);
    expect(panel).toMatch(/S\.running = false;\n\s*S\.runTb = '';/);
    expect(panel).toMatch(/if \(S\.pendingData\) adoptData\(S\.pendingData\);\n\s*void bamTiep\(\);/);
    expect(panel).toMatch(/if \(b\.dataset\.act\) \{\n\s*if \(e\.detail > 1\) return;\n\s*return bamAct\(\{ \.\.\.b\.dataset \}\);/);
    expect(panel).toMatch(/if \(b\.dataset\.ldredo\) \{\n\s*if \(e\.detail > 1\) return;\n\s*return ldRedo\(b\.dataset\.ldredo\);/);
    expect(bridge).toMatch(/if \(!tb \|\| !doiTienDoDuoc\(tb\.tb\)\) throw new Error\('Đang chạy TB này – dừng trước đã'\);[\s\S]{0,200}doiTienDo\(tb, String\(m\.v\)\);/);
  });
});
