// Hẹn giờ không bị bóp khi tab bị che: mỗi hẹn giờ đặt ở trang và ở luồng phụ (Worker), bên nào tới trước thì chạy.
// Ở đây dựng một "trang" giả có đồng hồ riêng (bóp được) và một Worker giả chạy đúng mã luồng phụ của hen-gio.js.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildEngine, buildFiller, buildNpLib, buildPageSetter } from '../../src/engine/patches.mjs';

const rd = (f: string) => readFileSync(new URL('../../src/' + f, import.meta.url), 'utf8');
const shim = rd('engine/hen-gio.js');

type Fn = (...a: unknown[]) => void;
interface Api {
  setTimeout: (f: Fn | string, ms?: number, ...a: unknown[]) => number;
  setInterval: (f: Fn | string, ms?: number, ...a: unknown[]) => number;
  clearTimeout: (id?: number) => void;
  clearInterval: (id?: number) => void;
}

/** đồng hồ giả: hẹn giờ chạy khi gọi run(tới lúc nào) */
function clock(time: { t: number }) {
  let seq = 0;
  const q = new Map<number, { at: number; f: Fn; every: number }>();
  return {
    q,
    setTimeout: (f: Fn, ms = 0) => (q.set(++seq, { at: time.t + ms, f, every: 0 }), seq),
    setInterval: (f: Fn, ms = 0) => (q.set(++seq, { at: time.t + ms, f, every: Math.max(1, ms) }), seq),
    clear: (id: number) => void q.delete(id),
    /** chạy mọi hẹn giờ tới hạn trước hoặc đúng `until`, theo thứ tự thời gian */
    step(until: number): boolean {
      let best: [number, { at: number; f: Fn; every: number }] | null = null;
      for (const e of q) if (e[1].at <= until && (!best || e[1].at < best[1].at)) best = e;
      if (!best) return false;
      time.t = Math.max(time.t, best[1].at);
      if (best[1].every) best[1].at += best[1].every;
      else q.delete(best[0]);
      best[1].f();
      return true;
    },
  };
}

interface Opt {
  worker?: 'ok' | 'none' | 'throw';
  /** trang bị che: hẹn giờ của trang không chạy */
  hidden?: boolean;
}

function make(opt: Opt = {}) {
  const time = { t: 0 };
  const page = clock(time);
  const wk = clock(time);
  const blobs = new Map<string, string>();
  const workers: FakeWorker[] = [];
  const sent: unknown[][] = [];
  class FakeWorker {
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: (() => void) | null = null;
    dead = false;
    recv: (e: { data: unknown[] }) => void;
    constructor(url: string) {
      if (opt.worker === 'throw') throw new Error('bị chặn');
      const src = blobs.get(url) || '';
      const post = (d: unknown) => {
        if (!this.dead && this.onmessage) this.onmessage({ data: d });
      };
      this.recv = new Function('postMessage', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'var onmessage;' + src + ';return onmessage;')(
        post,
        wk.setTimeout,
        wk.clear,
        wk.setInterval,
        wk.clear
      );
      workers.push(this);
    }
    postMessage(m: unknown[]) {
      if (this.dead) throw new Error('đã tắt');
      sent.push(m);
      this.recv({ data: m });
    }
    terminate() {
      this.dead = true;
    }
  }
  const G: Record<string, unknown> = {
    setTimeout: page.setTimeout,
    clearTimeout: page.clear,
    setInterval: page.setInterval,
    clearInterval: page.clear,
    performance: { now: () => time.t },
    URL: { createObjectURL: (b: { parts: string[] }) => (blobs.set('blob:' + blobs.size, b.parts.join('')), 'blob:' + (blobs.size - 1)) },
    Blob: class {
      parts: string[];
      constructor(parts: string[]) {
        this.parts = parts;
      }
    },
  };
  if (opt.worker !== 'none') G.Worker = FakeWorker;
  const load = () => new Function('globalThis', shim + '\nreturn { setTimeout, clearTimeout, setInterval, clearInterval };')(G) as Api;
  const api = load();
  /** thời gian trôi tới `until` */
  const run = (until: number) => {
    for (;;) {
      const a = !opt.hidden && page.step(until);
      const b = wk.step(until);
      if (!a && !b) break;
    }
    time.t = until;
  };
  return { api, G, load, run, page, wk, workers, sent, time };
}

describe('hẹn giờ qua luồng phụ', () => {
  it('tab đang hiện: chạy đúng một lần, đúng giờ, kèm tham số', () => {
    const t = make();
    const got: unknown[] = [];
    t.api.setTimeout((a, b) => got.push([t.time.t, a, b]), 300, 'x', 7);
    t.run(299);
    expect(got).toEqual([]);
    t.run(2000);
    expect(got).toEqual([[300, 'x', 7]]);
    expect(t.page.q.size + t.wk.q.size).toBe(0); // không còn hẹn giờ nào treo ở hai bên
  });

  it('tab bị che (hẹn giờ của trang đứng): luồng phụ vẫn gọi đúng giờ', () => {
    const t = make({ hidden: true });
    const got: number[] = [];
    t.api.setTimeout(() => got.push(t.time.t), 300);
    t.run(1000);
    expect(got).toEqual([300]);
    expect(t.page.q.size).toBe(0); // hẹn giờ của trang đã huỷ, lúc tab hiện lại không chạy lần hai
  });

  it('chuỗi chờ nối nhau khi tab bị che không bị dồn', async () => {
    const t = make({ hidden: true });
    const sleep = (ms: number) => new Promise<void>((r) => t.api.setTimeout(r, ms));
    const got: number[] = [];
    const job = (async () => {
      for (let i = 0; i < 5; i++) {
        await sleep(200);
        got.push(t.time.t);
      }
    })();
    for (let i = 1; i <= 5; i++) {
      t.run(i * 200);
      await Promise.resolve();
      await Promise.resolve();
    }
    await job;
    expect(got).toEqual([200, 400, 600, 800, 1000]);
  });

  it('huỷ trước giờ: không bên nào chạy', () => {
    const t = make();
    let n = 0;
    const id = t.api.setTimeout(() => n++, 300);
    t.api.clearTimeout(id);
    t.run(1000);
    expect(n).toBe(0);
    expect(t.page.q.size + t.wk.q.size).toBe(0);
    t.api.clearTimeout(undefined); // mã lạ: bỏ qua
    t.api.clearTimeout(12345);
  });

  it('mã trả về là mã hẹn giờ của trang: clearTimeout của trang huỷ được', () => {
    const t = make({ worker: 'none' });
    let n = 0;
    const id = t.api.setTimeout(() => n++, 300);
    (t.G.clearTimeout as (id: number) => void)(id);
    t.run(1000);
    expect(n).toBe(0);
  });

  it('hẹn lặp: tab hiện mỗi chu kỳ một lần, tab che vẫn đủ nhịp', () => {
    for (const hidden of [false, true]) {
      const t = make({ hidden });
      const got: number[] = [];
      const id = t.api.setInterval(() => got.push(t.time.t), 1000);
      t.run(3500);
      expect(got).toEqual([1000, 2000, 3000]);
      t.api.clearInterval(id);
      t.run(9000);
      expect(got.length).toBe(3);
      expect(t.page.q.size + t.wk.q.size).toBe(0);
    }
  });

  it('hẹn lặp tự huỷ trong lúc chạy', () => {
    const t = make({ hidden: true });
    let n = 0;
    const id = t.api.setInterval(() => {
      if (++n === 2) t.api.clearInterval(id);
    }, 500);
    t.run(5000);
    expect(n).toBe(2);
  });

  it('không tạo được Worker: chạy bằng hẹn giờ của trang như bản cũ', () => {
    for (const worker of ['none', 'throw'] as const) {
      const t = make({ worker });
      const got: number[] = [];
      t.api.setTimeout(() => got.push(t.time.t), 300);
      const iv = t.api.setInterval(() => got.push(t.time.t), 400);
      t.run(900);
      t.api.clearInterval(iv);
      expect(got).toEqual([300, 400, 800]);
      expect(t.sent).toEqual([]);
    }
  });

  it('Worker hỏng giữa chừng: thôi dùng, hẹn giờ của trang vẫn chạy', () => {
    const t = make();
    let n = 0;
    t.api.setTimeout(() => n++, 300);
    t.workers[0].onerror!();
    expect(t.workers[0].dead).toBe(true);
    t.api.setTimeout(() => n++, 500);
    t.run(1000);
    expect(n).toBe(2);
    expect(t.workers.length).toBe(1); // không tạo lại
    expect(t.sent.length).toBe(1);
  });

  it('gọi hàm trong hẹn giờ ném lỗi: các hẹn giờ khác không bị ảnh hưởng', () => {
    const t = make({ hidden: true });
    let n = 0;
    t.api.setTimeout(() => {
      throw new Error('hỏng');
    }, 100);
    t.api.setTimeout(() => n++, 200);
    expect(() => t.run(150)).toThrow('hỏng');
    t.run(1000);
    expect(n).toBe(1);
  });

  it('các tệp của máy điền dùng chung một Worker', () => {
    const t = make();
    const again = t.load();
    expect(again.setTimeout).toBe(t.api.setTimeout);
    t.api.setTimeout(() => {}, 10);
    again.setTimeout(() => {}, 10);
    expect(t.workers.length).toBe(1);
  });

  it('đối số không phải hàm: giao cho trình duyệt', () => {
    const t = make();
    t.api.setTimeout('x()', 10);
    expect(t.page.q.size).toBe(1);
    expect(t.sent).toEqual([]);
  });
});

describe('bộ hẹn giờ có trong bản build', () => {
  const mark = "const KEY = '__vdnHenGio1'";
  const count = (s: string) => s.split(mark).length - 1;

  it('máy điền, bộ điền, thư viện Lục Nam: chèn một lần, ngay đầu closure', () => {
    const outs = [buildEngine(rd('legacy/panel.js'), rd('engine/bridge.js')), buildFiller(rd('legacy/filler.js')), buildNpLib(rd('legacy/np-lib.js'))];
    for (const out of outs) {
      expect(count(out)).toBe(1);
      const open = out.indexOf('\n(() => {\n');
      expect(out.indexOf(mark)).toBeGreaterThan(open);
      // trước bộ hẹn giờ không có lời gọi hẹn giờ nào (vùng chưa khởi tạo sẽ ném lỗi)
      expect(/\b(set|clear)(Timeout|Interval)\(/.test(out.slice(open, out.indexOf('  // --- hẹn giờ không bị bóp')))).toBe(false);
      expect(() => new Function(out)).not.toThrow(); // vẫn là mã hợp lệ
    }
  });

  it('hàm điền ô khó: bộ hẹn giờ nằm trong thân hàm gửi vào trang', () => {
    const out = buildPageSetter(rd('legacy/page-setter.js'));
    expect(count(out)).toBe(1);
    const fn = new Function(out + '\nreturn vbdlisPageSetter;')() as () => unknown;
    expect(count(fn.toString())).toBe(1);
  });

  it('tệp gốc không có sẵn bộ hẹn giờ', () => {
    for (const f of ['legacy/panel.js', 'legacy/filler.js', 'legacy/np-lib.js', 'legacy/page-setter.js']) expect(count(rd(f))).toBe(0);
  });
});
