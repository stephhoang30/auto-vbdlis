// Thửa ONT+CLN (Lục Nam, 05/12): tổng > 360 m² → ONT 360 m² dòng 1 + CLN phần còn lại dòng 2; ≤ 360 m² → cả thửa ONT.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildEngine, buildNpLib } from '../../src/engine/patches.mjs';

const bridge = readFileSync(new URL('../../src/engine/bridge.js', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');
const npRaw = readFileSync(new URL('../../src/legacy/np-lib.js', import.meta.url), 'utf8');

const cut = (src: string, from: string, to: string) => {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a);
  if (a < 0 || b < a) throw new Error('không thấy đoạn ' + from);
  return src.slice(a, b);
};
const block = cut(bridge, '  // --- thửa ONT+CLN', '  // --- ghi thao tác');
// normArea thật của máy điền (đọc diện tích kiểu 2950.7 / 1.712,6)
const normAreaSrc = cut(panel, '  function normArea(s) {', '  // số trên trang');

type Thua = { mdsd: string; dienTich: string };
type Res = { ok: boolean; error?: string } | null;

function make(res: Res = { ok: true }, np = true) {
  const sent: unknown[] = [];
  const waits: string[] = [];
  const env = {
    isNP: () => np,
    thuaMdsd: (t: Thua) => t.mdsd, // bản Lục Nam giữ nguyên mã (phần ≤ 360 đổi ở brMdsdNP)
    XD: () => ({ thoiHan: 'năm 2076', nguonGoc: '3' }),
    send: async (m: unknown) => {
      sent.push(m);
      return res;
    },
  };
  const f = new Function(...Object.keys(env), normAreaSrc + block + '\n return { brOntClnTach, brMdsdNP, brMdsdDien, brOntCln };');
  const out = f(...Object.values(env));
  const cur = { wait: (s: string) => waits.push(s) };
  return { ...out, sent, waits, cur };
}

describe('tách ONT / CLN theo 360 m²', () => {
  it('tổng > 360: ONT 360, CLN phần còn lại', () => {
    const t = make();
    expect(t.brOntClnTach({ mdsd: 'ONT+CLN', dienTich: '2950.7' })).toEqual({ tong: '2950.7', ont: '360', cln: '2590.7' });
    expect(t.brOntClnTach({ mdsd: 'ONT+CLN', dienTich: '1137.3' })).toEqual({ tong: '1137.3', ont: '360', cln: '777.3' });
    expect(t.brOntClnTach({ mdsd: 'CLN + ONT', dienTich: '491' })).toEqual({ tong: '491', ont: '360', cln: '131' });
    expect(t.brOntClnTach({ mdsd: 'ont+cln', dienTich: '1.712,6' })).toEqual({ tong: '1712.6', ont: '360', cln: '1352.6' });
  });

  it('tổng ≤ 360: cả thửa ONT, không có CLN', () => {
    const t = make();
    expect(t.brOntClnTach({ mdsd: 'ONT+CLN', dienTich: '360' })).toEqual({ tong: '360', ont: '360', cln: '' });
    expect(t.brOntClnTach({ mdsd: 'ONT+CLN', dienTich: '89.5' })).toEqual({ tong: '89.5', ont: '89.5', cln: '' });
  });

  it('mã khác hoặc diện tích lỗi: không tách', () => {
    const t = make();
    expect(t.brOntClnTach({ mdsd: 'ONT', dienTich: '500' })).toBeNull();
    expect(t.brOntClnTach({ mdsd: 'CLN', dienTich: '500' })).toBeNull();
    expect(t.brOntClnTach({ mdsd: 'ONT+CLN', dienTich: '' })).toBeNull();
  });

  it('mã đối chiếu: ≤ 360 chỉ còn ONT, > 360 cần cả ONT và CLN', () => {
    const t = make();
    expect(t.brMdsdNP({ mdsd: 'ONT+CLN', dienTich: '300' }, 'ONT+CLN')).toBe('ONT');
    expect(t.brMdsdNP({ mdsd: 'ONT+CLN', dienTich: '500' }, 'ONT+CLN')).toBe('ONT+CLN');
    expect(t.brMdsdNP({ mdsd: 'LUC', dienTich: '500' }, 'LUC')).toBe('LUC');
  });

  it('mã bộ điền chọn ở dòng 1 luôn là ONT', () => {
    const t = make();
    expect(t.brMdsdDien({ mdsd: 'ONT+CLN', dienTich: '500' })).toBe('ONT');
    expect(t.brMdsdDien({ mdsd: 'ONT+CLN', dienTich: '300' })).toBe('ONT');
    expect(t.brMdsdDien({ mdsd: 'BHK', dienTich: '300' })).toBe('BHK');
    expect(make({ ok: true }, false).brMdsdDien({ mdsd: 'ONT+CLN', dienTich: '500' })).toBe('ONT+CLN');
  });
});

describe('thêm dòng CLN trong cửa sổ thửa', () => {
  it('> 360: gọi B_ontCln với diện tích hai dòng, thời hạn + nguồn gốc của đất nông nghiệp', async () => {
    const t = make();
    await t.brOntCln({ mdsd: 'ONT+CLN', dienTich: '2950.7' }, t.cur);
    expect(t.sent).toEqual([
      {
        type: 'vbdlis-ln-np-lib',
        step: 'B_ontCln',
        args: { tong: '2950.7', ont: '360', cln: '2590.7', thoiHan: 'năm 2076', nguonGoc: '3', batBuoc: true },
      },
    ]);
    expect(t.waits[0]).toContain('CLN 2590.7');
  });

  it('cửa sổ Tiếp nhận: không bắt buộc có khung Mục đích sử dụng', async () => {
    const t = make();
    await t.brOntCln({ mdsd: 'ONT+CLN', dienTich: '500' }, t.cur, false);
    expect((t.sent[0] as { args: { batBuoc: boolean } }).args.batBuoc).toBe(false);
  });

  it('≤ 360 hoặc không phải ONT+CLN: không làm gì', async () => {
    const t = make();
    await t.brOntCln({ mdsd: 'ONT+CLN', dienTich: '360' }, t.cur);
    await t.brOntCln({ mdsd: 'ONT', dienTich: '900' }, t.cur);
    expect(t.sent).toEqual([]);
  });

  it('trang không thêm được dòng 2: báo lỗi để TB tạm hoãn, không Lưu', async () => {
    const t = make({ ok: false, error: 'Bấm Thêm (+) của dòng MĐSD mà không có dòng 2' });
    await expect(t.brOntCln({ mdsd: 'ONT+CLN', dienTich: '900' }, t.cur)).rejects.toThrow('MĐSD ONT+CLN: Bấm Thêm');
  });
});

describe('bản vá', () => {
  const engine = buildEngine(panel, bridge);
  const np = buildNpLib(npRaw);

  it('máy điền: đối chiếu theo brMdsdNP, bộ điền chọn brMdsdDien, gọi brOntCln ở Nhập đơn và Tiếp nhận', () => {
    expect(engine).toContain('if (isNP()) return brMdsdNP(t, m);');
    expect(engine).toContain('mdsd: brMdsdDien(t),');
    expect(engine).toContain("if (it.kind === 'thua') await brOntCln(it.t, cur);");
    expect(engine).toContain('await brOntCln(t, cur, false);');
  });

  it('np-lib: có bước B_ontCln, đổi số bản để tab cũ nạp lại', () => {
    expect(np).toContain('async B_ontCln(a, log) {');
    expect(np).toMatch(/const VERSION = '37-[0-9a-f]{8}';/);
    // bước mới nằm trong STEPS, trước B_ensureTicks
    expect(np.indexOf('async B_ontCln(')).toBeLessThan(np.indexOf('async B_ensureTicks('));
    expect(np.indexOf('async B_ontCln(')).toBeGreaterThan(np.indexOf('const STEPS = {'));
  });

  it('np-lib sau bản vá vẫn là mã JS hợp lệ', () => {
    expect(() => new Function(np)).not.toThrow();
  });
});
