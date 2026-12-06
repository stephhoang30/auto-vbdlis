// Lớp nối: hộp “Invalid Token” của VBDLIS – Tự động đang bật thì tự tải lại trang (có giới hạn) để lấy mã xác thực mới.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('../../src/engine/bridge.js', import.meta.url), 'utf8');
const a = src.indexOf("  const TOK_KEY = 'vbdlis-ln-dien-nhanh-invtok';");
const b = src.indexOf('  setInterval(tokTick, 1000);');
const block = src.slice(a, b);

function make() {
  const W = { now: 1_000_000, auto: true, body: 'invalid token', reloads: 0, ngam: () => {}, logs: [] as string[], store: {} as Record<string, string> };
  const env = {
    AUTO: () => W.auto,
    pageDialog: () => (W.body ? { box: {} } : null),
    dlgBody: () => W.body,
    log0: (t: string) => W.logs.push(t),
    sessionStorage: { getItem: (k: string) => W.store[k] ?? null, setItem: (k: string, v: string) => (W.store[k] = v) },
    location: { reload: () => W.reloads++ },
    setTimeout: (f: () => void) => f(),
    Date: { now: () => W.now },
    document: { addEventListener: (_n: string, f: () => void) => (W.ngam = f) },
  };
  const mk = () => new Function(...Object.keys(env), block + '\n return tokTick;')(...Object.values(env)) as () => void;
  return { W, mk };
}

describe('hộp Invalid Token', () => {
  it('Tự động bật: tải lại trang một lần cho mỗi lần trang mở (trang tải lại thì máy điền nạp lại)', () => {
    const t = make();
    const tick = t.mk();
    tick();
    tick();
    expect(t.W.reloads).toBe(1);
    expect(t.W.logs[0]).toMatch(/Invalid Token.*lần 1\/3/);
  });
  it('tối đa 3 lần trong 10 phút, hết 10 phút thì lại được', () => {
    const t = make();
    for (let i = 0; i < 5; i++) {
      t.W.now += 30_000;
      t.mk()(); // mỗi lần trang tải lại là một bản máy điền mới
    }
    expect(t.W.reloads).toBe(3);
    t.W.now += 10 * 60 * 1000;
    t.mk()();
    expect(t.W.reloads).toBe(4);
  });
  it('Tự động tắt, hộp khác, không có hộp: không đụng', () => {
    const t = make();
    t.W.auto = false;
    t.mk()();
    t.W.auto = true;
    t.W.body = 'co loi xay ra';
    t.mk()();
    t.W.body = '';
    t.mk()();
    expect(t.W.reloads).toBe(0);
  });
});

describe('Invalid Token bị từ chối ngầm (không hộp báo)', () => {
  it('trang báo qua sự kiện vdn-invalid-token → cũng tải lại, chung giới hạn', () => {
    const t = make();
    t.W.body = '';
    t.mk();
    t.W.ngam();
    t.W.ngam();
    expect(t.W.reloads).toBe(1);
  });
  it('trang: yêu cầu trả {"success":false,"Error":"Invalid Token"} thì phát sự kiện; trả khác thì không', () => {
    const pa = readFileSync(new URL('../../src/engine/page-alert.js', import.meta.url), 'utf8');
    const ev: string[] = [];
    class X {
      responseType = '';
      responseText = '';
      private ls: (() => void)[] = [];
      addEventListener(_n: string, f: () => void) {
        this.ls.push(f);
      }
      send() {
        this.ls.forEach((f) => f());
      }
    }
    const win: any = { alert: () => {}, XMLHttpRequest: X };
    class CE {
      constructor(public type: string) {}
    }
    new Function('window', 'document', 'CustomEvent', 'console', pa)(win, { dispatchEvent: (e: any) => ev.push(e.type) }, CE, { warn() {} });
    const a = new X();
    a.responseText = '{"success":false,"Error":"Invalid Token"}';
    a.send();
    const b = new X();
    b.responseText = '{"data":[],"recordsTotal":0}';
    b.send();
    expect(ev).toEqual(['vdn-invalid-token']);
  });
});
