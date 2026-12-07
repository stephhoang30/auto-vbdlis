// Đơn không có thửa nào (VBDLIS từ chối mọi thửa của TB, vd. “Thửa đất đã tồn tại”) → 🤖 tạm hoãn TB, không lưu đơn (theo bản gốc 1.22.23).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildEngine } from '../../src/engine/patches.mjs';

const bridge = readFileSync(new URL('../../src/engine/bridge.js', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');
const built = buildEngine(panel, bridge);

const cut = (src: string, from: string, to: string) => {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a);
  if (a < 0 || b < a) throw new Error('không thấy đoạn ' + from);
  return src.slice(a, b);
};
const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
const lib = new Function('norm', cut(bridge, '  // --- lý do tạm hoãn ngắn', '  // --- ghi thao tác') + '\nreturn { brGon, brHetThua, brLyDoHetThua };')(norm) as {
  brGon: (s: string) => string;
  brHetThua: (items: Item[], skippedNow: Set<string>, noId: number) => string[] | null;
  brLyDoHetThua: (list: string[]) => string;
};

interface Item {
  kind: 'chu' | 'thua';
  key: string;
  t?: { soThua: string; soTo: string };
  sk?: { kind: string } | null;
}
const chu: Item = { kind: 'chu', key: 'chu0' };
const thua = (i: number, soThua: string, soTo: string, sk: string | null = null): Item => ({ kind: 'thua', key: `thua${i}`, t: { soThua, soTo }, sk: sk ? { kind: sk } : null });

describe('brHetThua', () => {
  it('thửa duy nhất bị trang từ chối trong lần chạy này', () => {
    expect(lib.brHetThua([chu, thua(0, '139', '119')], new Set(['thua0']), 0)).toEqual(['139/119']);
  });

  it('mọi thửa bị từ chối, một thửa từ lần chạy trước', () => {
    expect(lib.brHetThua([chu, thua(0, '5', '12', 'boQua'), thua(1, '6', '12')], new Set(['thua1']), 0)).toEqual(['5/12', '6/12']);
  });

  it('còn một thửa đã vào đơn → làm tiếp như cũ', () => {
    expect(lib.brHetThua([chu, thua(0, '5', '12'), thua(1, '6', '12')], new Set(['thua1']), 0)).toBeNull();
  });

  it('không thửa nào bị từ chối → làm tiếp như cũ', () => {
    expect(lib.brHetThua([chu, thua(0, '5', '12')], new Set(), 0)).toBeNull();
    expect(lib.brHetThua([chu], new Set(), 0)).toBeNull();
    // thửa đã nhập ở TB khác (không phải trang từ chối)
    expect(lib.brHetThua([chu, thua(0, '5', '12', 'other')], new Set(), 0)).toBeNull();
  });

  it('thửa bị từ chối + thửa đã nhập ở TB khác → đơn vẫn không có thửa', () => {
    expect(lib.brHetThua([chu, thua(0, '5', '12', 'other'), thua(1, '6', '12')], new Set(['thua1']), 0)).toEqual(['6/12']);
  });

  it('còn thửa người dùng tự thêm (dữ liệu thiếu số thửa / số tờ) → không tạm hoãn', () => {
    expect(lib.brHetThua([chu, thua(0, '5', '12')], new Set(['thua0']), 1)).toBeNull();
  });

  it('lý do ngắn, qua bộ làm gọn không đổi', () => {
    const s = lib.brLyDoHetThua(['139/119', '6/12']);
    expect(s).toBe('Đơn không có thửa: VBDLIS không nhận tờ 119 thửa 139, tờ 12 thửa 6');
    expect(lib.brGon(s)).toBe(s);
  });
});

describe('bản vá het-thua trong máy điền', () => {
  const block = cut(built, '      // (bản vá het-thua)', '      // 5 (Tự động hết). Mọi ô khớp');

  function run(o: { auto: boolean; items: Item[]; skipped: string[]; hoan?: string }) {
    const marks: unknown[][] = [];
    const evts: string[] = [];
    const S: { stage: Record<string, { hoan?: { lyDo: string } }>; cvLeave: unknown } = { stage: o.hoan ? { '1054': { hoan: { lyDo: o.hoan } } } : {}, cvLeave: null };
    const env = {
      AUTO: () => o.auto,
      brHetThua: lib.brHetThua,
      brLyDoHetThua: lib.brLyDoHetThua,
      brGon: lib.brGon,
      items: o.items,
      skippedNow: new Set(o.skipped),
      noId: [],
      tb: { tb: 1054 },
      S,
      markStage: (...a: unknown[]) => marks.push(a),
      stageChain: Promise.resolve(),
      setEvt: (h: string) => evts.push(h),
      esc: (x: string) => x,
      whoOf: () => 'Nguyễn Văn A',
    };
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const p = new AsyncFunction(...Object.keys(env), block)(...Object.values(env)) as Promise<void>;
    return { p, marks, evts, S };
  }

  it('đứng ngay trước bước tự bấm “Lưu thông tin đăng ký”, sau phiếu đối chiếu', () => {
    const a = built.indexOf('      // 4b. Phiếu đối chiếu');
    const b = built.indexOf('      // (bản vá het-thua)');
    const c = built.indexOf("const pressDon = async (label, stage, okSay, mark) => {");
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });

  it('🤖 + đơn không có thửa: tạm hoãn TB, không làm tiếp', async () => {
    const r = run({ auto: true, items: [chu, thua(0, '139', '119')], skipped: ['thua0'] });
    await expect(r.p).rejects.toMatchObject({ hoanSkip: true });
    expect(r.marks).toEqual([['1054', 'hoan', 'auto', { lyDo: 'Đơn không có thửa: VBDLIS không nhận tờ 119 thửa 139' }]]);
    expect(r.S.cvLeave).toMatchObject({ tb: '1054', now: 1 });
    expect(r.evts.length).toBe(1);
  });

  it('TB đã có lý do tạm hoãn khác: nối thêm, không ghi trùng', async () => {
    const r = run({ auto: true, items: [chu, thua(0, '139', '119')], skipped: ['thua0'], hoan: 'Lý do cũ' });
    await expect(r.p).rejects.toMatchObject({ hoanSkip: true });
    expect((r.marks[0][3] as { lyDo: string }).lyDo).toBe('Lý do cũ · Đơn không có thửa: VBDLIS không nhận tờ 119 thửa 139');
    const again = run({ auto: true, items: [chu, thua(0, '139', '119')], skipped: ['thua0'], hoan: 'Đơn không có thửa: VBDLIS không nhận tờ 119 thửa 139' });
    await expect(again.p).rejects.toMatchObject({ hoanSkip: true });
    expect((again.marks[0][3] as { lyDo: string }).lyDo).toBe('Đơn không có thửa: VBDLIS không nhận tờ 119 thửa 139');
  });

  it('chạy tay (không 🤖): như cũ, không tạm hoãn', async () => {
    const r = run({ auto: false, items: [chu, thua(0, '139', '119')], skipped: ['thua0'] });
    await expect(r.p).resolves.toBeUndefined();
    expect(r.marks).toEqual([]);
  });

  it('🤖 + còn thửa đã vào đơn: như cũ', async () => {
    const r = run({ auto: true, items: [chu, thua(0, '139', '119'), thua(1, '6', '12')], skipped: ['thua0'] });
    await expect(r.p).resolves.toBeUndefined();
    expect(r.marks).toEqual([]);
    expect(r.S.cvLeave).toBeNull();
  });
});
