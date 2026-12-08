// (08/12, người dùng: “có cái hộp mục đích sử dụng, ấn lên không load thôn ra, đóng đi mở lại mới hiện”) cửa sổ Thông tin thửa đất / Hộ gia đình mở
// ra mà ô Tổ dân phố (MĐSD, Nguồn gốc) chỉ có dòng “--Chọn…--” → chờ tới 8 giây, vẫn trống thì đóng KHÔNG lưu và mở lại, tối đa 3 lần.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildNpLib } from '../../src/engine/patches.mjs';

const raw = readFileSync(new URL('../../src/legacy/np-lib.js', import.meta.url), 'utf8');
const built: string = buildNpLib(raw);
const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');

function cut(src: string, start: string, end: string) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + start.length);
  if (a < 0 || b < a) throw new Error(`không thấy ${start.trim()}`);
  return src.slice(a, b);
}

const sel = (vals: string[], extra: Record<string, unknown> = {}) => ({ options: vals.map((value) => ({ value })), ...extra });

type Win = { sel: Record<string, unknown>; visible: boolean; closeBtn?: { onClick: () => void } };

function load(opts: { dm?: { toDanPhos: { xaId: string }[] } | null; xa?: string; s2?: Record<string, unknown> } = {}) {
  const body = cut(built, '  // (08/12, người dùng: “ấn lên không load thôn ra', '  async function sel2Search(') + '\nreturn { optN, tdpFull, listsMissing, closeNoSave, listsErr };';
  const jq = () => ({ data: () => (opts.s2 ? { options: { options: opts.s2 } } : undefined) });
  const clicks: string[] = [];
  const env = {
    J: () => jq,
    q: (s: string, m: Win) => (m && m.sel ? (m.sel[s] ?? null) : null),
    vis: (m: Win) => !!m && m.visible !== false,
    byText: (m: Win, _s: string, t: string) => (t === 'Đóng' && m.closeBtn ? m.closeBtn : null),
    click: (b: { onClick: () => void }) => {
      clicks.push('click');
      b.onClick();
    },
    openJc: () => null,
    jcInfo: () => ({ title: '', text: '' }),
    jcClick: async () => {},
    waitFor: async (fn: () => unknown) => {
      const v = fn();
      if (v) return v;
      throw new Error('Hết thời gian chờ');
    },
    dmVal: () => (opts.dm === undefined ? { toDanPhos: [{ xaId: '25' }, { xaId: '25' }] } : opts.dm),
    xaIdOf: () => opts.xa ?? '25',
    low: (s: unknown) => String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase(),
    TDP_NOT_LOADED: 'Danh sách tổ dân phố chưa tải (VBDLIS lỗi) – không thêm tổ dân phố mới',
    dmFix: () => '',
  };
  const names = Object.keys(env);
  const fns = new Function(...names, body)(...names.map((k) => (env as any)[k]));
  return { ...fns, clicks } as {
    optN: (el: unknown) => number;
    tdpFull: (el: unknown) => boolean;
    listsMissing: (m: Win) => string[];
    closeNoSave: (m: Win) => Promise<boolean>;
    listsErr: (miss: string[], win: string, shut: boolean) => Error;
    clicks: string[];
  };
}

const win = (tdp: string[], md: string[] = ['', '11'], ng: string[] = ['', '3']): Win => ({
  visible: true,
  sel: {
    'select[name="toDanPhoId"]': sel(tdp),
    'select[name="loaiMucDichSuDungId"]': sel(md),
    'select[name="loaiNguonGocSuDungDatId"]': sel(ng),
  },
});

describe('cửa sổ thửa đất / hộ gia đình: danh sách chưa tải thì mở lại', () => {
  it('đếm lựa chọn thật, bỏ dòng “--Chọn…--”', () => {
    const f = load();
    expect(f.optN(sel(['']))).toBe(0);
    expect(f.optN(sel(['', '0']))).toBe(0);
    expect(f.optN(sel(['', '101', '102']))).toBe(2);
  });

  it('ô Tổ dân phố chỉ có “--Chọn tổ dân phố--” mà danh mục phường có tổ dân phố → thiếu', () => {
    const f = load();
    expect(f.listsMissing(win(['']))).toEqual(['tổ dân phố']);
    expect(f.listsMissing(win(['', '7']))).toEqual([]);
  });

  it('MĐSD, nguồn gốc trống cũng là thiếu', () => {
    const f = load();
    expect(f.listsMissing(win(['', '7'], [''], ['']))).toEqual(['mục đích sử dụng', 'nguồn gốc']);
  });

  it('phường không có tổ dân phố nào trong danh mục / ô tìm qua máy chủ → không coi là thiếu', () => {
    expect(load({ dm: { toDanPhos: [{ xaId: '99' }] } }).listsMissing(win(['']))).toEqual([]);
    expect(load({ s2: { ajax: {} } }).listsMissing(win(['']))).toEqual([]);
    expect(load({ s2: { data: [{ id: '' }, { id: '5', text: 'Đồng Dinh' }] } }).listsMissing(win(['']))).toEqual([]);
  });

  // (08/12 tối) phường Lục Nam 7444 có 1.645 tổ dân phố > 100 → VBDLIS hạn chế hiển thị: ô chỉ có “--Chọn…--”, gõ mới lọc ra
  const nhan = (text: string, kinhLup = false) => ({ textContent: text, querySelector: (s: string) => (s === '.fa-search' && kinhLup ? {} : null) });
  const oTdp = (lb: unknown) => sel([''], { parentElement: { querySelectorAll: () => (lb ? [lb] : []), parentElement: null } });
  const winTdp = (el: unknown): Win => ({
    visible: true,
    sel: { 'select[name="toDanPhoId"]': el, 'select[name="loaiMucDichSuDungId"]': sel(['', '11']), 'select[name="loaiNguonGocSuDungDatId"]': sel(['', '3']) },
  });
  const nhieu = { toDanPhos: Array.from({ length: 1645 }, () => ({ xaId: '25' })) };

  it('hạn chế hiển thị: nhãn “Tổ dân phố (Hạn chế hiển thị …)” hoặc kính lúp → đủ, không mở lại', () => {
    const f = load({ dm: nhieu });
    expect(f.listsMissing(winTdp(oTdp(nhan('Tổ dân phố (Hạn chế hiển thị - Nhập nội dung để tìm kiếm)'))))).toEqual([]);
    expect(f.listsMissing(winTdp(oTdp(nhan(' Tổ dân phố', true))))).toEqual([]);
  });

  it('nhãn thường mà ô chỉ có “--Chọn…--” → vẫn là chưa tải (lần mở hỏng), kể cả phường nhiều tổ dân phố', () => {
    expect(load({ dm: nhieu }).listsMissing(winTdp(oTdp(nhan('Tổ dân phố'))))).toEqual(['tổ dân phố']);
  });

  it('không thấy nhãn: phường > 100 tổ dân phố → đủ; ≤ 100 → chưa tải', () => {
    expect(load({ dm: nhieu }).listsMissing(winTdp(oTdp(null)))).toEqual([]);
    expect(load().listsMissing(winTdp(oTdp(null)))).toEqual(['tổ dân phố']);
  });

  it('đóng không lưu: bấm Đóng, cửa sổ tắt → true', async () => {
    const f = load();
    const w = win(['']);
    w.closeBtn = { onClick: () => (w.visible = false) };
    expect(await f.closeNoSave(w)).toBe(true);
    expect(f.clicks).toEqual(['click']);
  });

  it('báo lỗi: thiếu tổ dân phố dùng câu TDP_NOT_LOADED (🤖 coi là lỗi chung), thiếu MĐSD ghi “chưa tải (VBDLIS lỗi)”', () => {
    const f = load();
    expect(f.listsErr(['tổ dân phố'], 'Thông tin thửa đất', true).message).toMatch(/^Danh sách tổ dân phố chưa tải \(VBDLIS lỗi\).*đã đóng cửa sổ Thông tin thửa đất \(mở 3 lần\)/);
    expect(f.listsErr(['mục đích sử dụng'], 'Thông tin thửa đất', false).message).toMatch(/^Danh sách mục đích sử dụng chưa tải \(VBDLIS lỗi\) – cửa sổ Thông tin thửa đất vẫn mở/);
  });

  it('B_addParcel: mở cửa sổ → chờ danh sách (không chờ cứng 700 ms) → hỏng thì đóng không lưu, mở lại → rồi mới điền số thửa', () => {
    const f = cut(built, '    async B_addParcel(a, log) {', '    async B_treeState() {');
    const open1 = f.indexOf('let pm = await openPm();');
    const loop = f.indexOf('for (let k = 1; !(await listsReady(pm)); k++) {');
    const close = f.indexOf("await closeNoSave(pm)", loop);
    const reopen = f.indexOf('pm = await openPm();', close);
    const fill1 = f.indexOf("await fill(q('input[name=\"soThuTuThua\"]', pm)");
    expect(open1).toBeGreaterThan(0);
    expect(loop).toBeGreaterThan(open1);
    expect(close).toBeGreaterThan(loop);
    expect(reopen).toBeGreaterThan(close);
    expect(fill1).toBeGreaterThan(reopen);
    expect(f.slice(open1, fill1)).not.toMatch(/await sleep\(700\)/);
  });

  it('B_addHGD: cũng mở lại tối đa 3 lần trước khi chọn tổ dân phố', () => {
    const f = cut(built, '    async B_addHGD(a, log) {', '      const notices = [];');
    const loop = f.indexOf('for (let k = 1; !(await listsReady(hm)); k++) {');
    const reopen = f.indexOf('hm = await openHgd();', loop);
    const pick = f.indexOf('await sel2Search(tdpSel, a.thon, log)');
    expect(loop).toBeGreaterThan(0);
    expect(reopen).toBeGreaterThan(loop);
    expect(pick).toBeGreaterThan(reopen);
    expect(built).toMatch(/const LISTS_TRY = 3;/);
  });

  it('panel: “Danh sách … chưa tải (VBDLIS lỗi)” là lỗi chung, không tạm hoãn TB', () => {
    const m = /const NS_GLOBAL = (\/.*\/);/.exec(panel);
    expect(m).toBeTruthy();
    const re = new Function(`return ${m![1]}`)() as RegExp;
    expect(re.test('danh sach muc dich su dung, nguon goc chua tai (vbdlis loi) – da dong cua so thong tin thua dat (mo 3 lan), chay lai sau')).toBe(true);
    expect(re.test('danh sach to dan pho chua tai (vbdlis loi) – khong them to dan pho moi')).toBe(true);
  });
});
