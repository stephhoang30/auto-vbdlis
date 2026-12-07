// Lớp nối: bật / dừng bộ ghi thao tác cũ từ bảng bên (bảng cũ trên trang đã bị giấu nên nút ● không bấm được).
// Đoạn mã nằm trong closure của máy điền nên ở đây cắt đúng đoạn đó ra và chạy với các thứ giả.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('../../src/engine/bridge.js', import.meta.url), 'utf8');
const a = src.indexOf('  // --- ghi thao tác');
const b = src.indexOf('  // --- vai trò theo tài khoản');
const block = src.slice(a, b);

type Info = { on: boolean; has: boolean; exported: boolean };

function make(info: Info | null, recClass = '') {
  const calls: string[] = [];
  const listeners: string[] = [];
  const R = info && {
    info: async () => ({ ...info }),
    exportFile: async () => {
      calls.push('exportFile');
    },
  };
  const env = {
    root: { querySelector: (q: string) => (q === '#rec' ? { classList: { contains: (c: string) => recClass.split(' ').includes(c) } } : null) },
    recorder: async () => R,
    brPre: (p: { confirm: boolean[] }) => calls.push(`pre:${JSON.stringify(p.confirm)}`),
    toggleRec: async () => {
      calls.push('toggleRec');
    },
    brSoon: () => calls.push('soon'),
    document: { addEventListener: (t: string) => listeners.push(t) },
  };
  const f = new Function(...Object.keys(env), block + '\n return { brRec, brRecOn };');
  const out = f(...Object.values(env)) as { brRec: () => Promise<boolean>; brRecOn: () => boolean };
  return { calls, listeners, ...out };
}

describe('ghi thao tác từ bảng bên', () => {
  it('chưa ghi: bật ghi, trả lời sẵn hộp xác nhận', async () => {
    const t = make({ on: false, has: false, exported: false });
    expect(await t.brRec()).toBe(true);
    expect(t.calls).toEqual(['pre:[true]', 'toggleRec', 'soon']);
  });

  it('còn bản ghi cũ chưa xuất: xuất file trước rồi mới ghi mới', async () => {
    const t = make({ on: false, has: true, exported: false });
    expect(await t.brRec()).toBe(true);
    expect(t.calls).toEqual(['exportFile', 'pre:[true]', 'toggleRec', 'soon']);
  });

  it('đang ghi: bấm là dừng và xuất file (không xuất thêm lần nữa)', async () => {
    const t = make({ on: true, has: true, exported: false });
    expect(await t.brRec()).toBe(false);
    expect(t.calls).toEqual(['pre:[true]', 'toggleRec', 'soon']);
  });

  it('trang không có bộ ghi: báo lỗi, không bấm gì', async () => {
    const t = make(null);
    await expect(t.brRec()).rejects.toThrow('Không bật được bộ ghi');
    expect(t.calls).toEqual([]);
  });

  it('trạng thái ghi lấy theo nút ● của bảng cũ; bộ ghi đổi trạng thái thì báo bảng bên', () => {
    expect(make(null, 'on').brRecOn()).toBe(true);
    expect(make(null, '').brRecOn()).toBe(false);
    expect(make(null).listeners).toEqual(['vbdlis-ln-rec']);
  });
});
