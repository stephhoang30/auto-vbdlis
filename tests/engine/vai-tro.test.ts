// Lớp nối: vai trò của máy điền theo tài khoản đang đăng nhập trên trang VBDLIS.
// Đoạn mã nằm trong closure của máy điền nên ở đây cắt đúng đoạn đó ra và chạy với các thứ giả.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('../../src/engine/bridge.js', import.meta.url), 'utf8');
const a = src.indexOf('  // --- vai trò theo tài khoản');
const b = src.indexOf('  // --- lệnh từ bảng bên');
const block = src.slice(a, b);

function make(user: string | null, opts: Record<string, unknown>, st: { running?: boolean } = {}) {
  const S = { running: !!st.running, busy: false, opts: { ...opts } };
  const changes: string[] = [];
  const sel = {
    value: '',
    dispatchEvent(e: { type: string }) {
      changes.push(`${e.type}:${this.value}`);
      S.opts.vaiTro = this.value; // như máy điền: ô đổi → lưu vai trò
    },
  };
  class Ev {
    type: string;
    constructor(t: string) {
      this.type = t;
    }
  }
  const env = {
    S,
    host: { isConnected: true },
    root: { querySelector: (q: string) => (q === '#optVaiTro' ? sel : null) },
    document: { querySelector: () => (user == null ? null : { textContent: user }) },
    isLd: () => S.opts.vaiTro === 'ld',
    Event: Ev,
    setInterval: () => 1,
    clearInterval: () => {},
  };
  const f = new Function(...Object.keys(env), block + '\n return { brRoleByUser };');
  const out = f(...Object.values(env)) as { brRoleByUser: () => string };
  return { S, changes, run: out.brRoleByUser };
}

const ACC = { ctCV: 'bgi.damlv_lucnam', ctLD: 'bgi.ducvc_lucnam' };

describe('vai trò theo tài khoản', () => {
  it('cửa sổ thường bị ghi nhầm Lãnh đạo, trang đăng nhập chuyên viên → về Chuyên viên', () => {
    const t = make(' bgi.damlv_lucnam ', { ...ACC, vaiTro: 'ld' });
    expect(t.run()).toBe('cv');
    expect(t.changes).toEqual(['change:cv']);
    expect(t.S.opts.vaiTro).toBe('cv');
  });

  it('cửa sổ ẩn danh đăng nhập lãnh đạo mà đang là Chuyên viên → Lãnh đạo', () => {
    const t = make('BGI.DUCVC_LUCNAM', { ...ACC, vaiTro: 'cv' });
    expect(t.run()).toBe('ld');
    expect(t.S.opts.vaiTro).toBe('ld');
  });

  it('vai trò đã đúng: không đụng', () => {
    expect(make('bgi.ducvc_lucnam', { ...ACC, vaiTro: 'ld' }).run()).toBe('');
    expect(make('bgi.damlv_lucnam', { ...ACC }).run()).toBe(''); // chưa đặt = Chuyên viên
  });

  it('không rõ thì để nguyên: tài khoản lạ, chưa đặt tài khoản, hai ô trùng, trang không hiện tên', () => {
    expect(make('bgi.khac', { ...ACC, vaiTro: 'ld' }).run()).toBe('');
    expect(make('bgi.damlv_lucnam', { ctCV: 'bgi.damlv_lucnam', vaiTro: 'ld' }).run()).toBe('');
    expect(make('bgi.damlv_lucnam', { ctCV: 'bgi.damlv_lucnam', ctLD: 'bgi.damlv_lucnam', vaiTro: 'ld' }).run()).toBe('');
    expect(make(null, { ...ACC, vaiTro: 'ld' }).run()).toBe('');
  });

  it('máy đang chạy: chờ, không đổi giữa chừng', () => {
    const t = make('bgi.damlv_lucnam', { ...ACC, vaiTro: 'ld' }, { running: true });
    expect(t.run()).toBe('');
    expect(t.changes).toEqual([]);
  });
});
