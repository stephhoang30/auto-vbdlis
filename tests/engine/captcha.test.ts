// Lớp nối: hộp “Xác thực người dùng” của VBDLIS – thấy hộp thì dừng + báo, hộp mất thì chạy tiếp.
// Đoạn mã nằm trong closure của máy điền nên ở đây cắt đúng đoạn đó ra và chạy với các thứ giả.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';

const src = readFileSync(new URL('../../src/engine/bridge.js', import.meta.url), 'utf8');
const a = src.indexOf('  const CAP = {');
const b = src.indexOf('  function brSnapshot()');
const block = src.slice(a, b);

function make(opt: { auto?: boolean; solver?: any } = {}) {
  const W = { now: 1_000_000, on: false, clicks: [] as string[], beeps: 0, stopNeed: 0, soon: 0, tick: () => {} };
  const S: any = { running: false, busy: false, stopReq: false, tabId: 1, opts: opt.auto === false ? { tuCaptcha: false } : {} };
  const root: any = { C4CaptchaExtension: opt.solver };
  const runAll = {
    click() {
      // như máy điền: đang chạy → xin dừng; đang nghỉ → chạy
      if (S.running) {
        S.stopReq = true;
        W.clicks.push('stop');
      } else {
        S.running = true;
        S.stopReq = false;
        W.clicks.push('run');
      }
    },
  };
  const el = { tagName: 'DIV', getClientRects: () => [1] };
  const env = {
    S,
    host: { isConnected: true },
    document: { body: {}, evaluate: () => ({ snapshotLength: W.on ? 1 : 0, snapshotItem: () => ({ parentElement: el }) }) },
    XPathResult: { ORDERED_NODE_SNAPSHOT_TYPE: 7 },
    getComputedStyle: () => ({ visibility: 'visible', opacity: '1' }),
    brEl: () => runAll,
    brSoon: () => W.soon++,
    brTimeTick: () => {},
    needYou: () => W.beeps++,
    stopNeed: () => W.stopNeed++,
    setInterval: (f: () => void) => ((W.tick = f), 1),
    clearInterval: () => {},
    Date: { now: () => W.now, parse: (s: string) => globalThis.Date.parse(s) },
    globalThis: root,
  };
  const f = new Function(...Object.keys(env), block + '\n return { CAP, brCaptchaOn };');
  const out = f(...Object.values(env)) as { CAP: any; brCaptchaOn: () => boolean };
  const step = (sec = 1) => {
    for (let i = 0; i < sec; i++) {
      W.now += 1000;
      W.tick();
    }
  };
  return { W, S, root, step, ...out };
}

describe('hộp xác thực', () => {
  let t: ReturnType<typeof make>;
  beforeEach(() => (t = make()));

  it('đang chạy: dừng, báo ngay, nhắc mỗi 30 giây, hộp mất thì chạy tiếp', () => {
    t.S.running = true;
    t.step(3);
    expect(t.W.clicks).toEqual([]);
    t.W.on = true;
    t.step();
    expect(t.W.clicks).toEqual(['stop']);
    expect(t.CAP.resume).toBe(true);
    expect(t.W.beeps).toBe(1);
    t.S.running = false; // máy điền đã dừng hẳn
    t.step(29);
    expect(t.W.beeps).toBe(1);
    t.step(31);
    expect(t.W.beeps).toBe(3);
    expect(t.W.clicks).toEqual(['stop']); // không bấm gì thêm khi hộp còn
    t.W.on = false;
    t.step();
    expect(t.W.clicks).toEqual(['stop']); // chờ đủ 2 giây
    t.step(2);
    expect(t.W.clicks).toEqual(['stop', 'run']);
    expect(t.CAP.at).toBe(0);
  });

  it('máy điền chưa dừng xong thì chưa chạy tiếp', () => {
    t.S.running = true;
    t.W.on = true;
    t.step();
    t.W.on = false;
    t.step(5);
    expect(t.W.clicks).toEqual(['stop']);
    t.S.running = false;
    t.step();
    expect(t.W.clicks).toEqual(['stop', 'run']);
  });

  it('máy điền vừa tự dừng vì hộp (trong 15 giây): vẫn báo và chạy tiếp', () => {
    t.S.running = true;
    t.step();
    t.S.running = false;
    t.step(5);
    t.W.on = true;
    t.step();
    expect(t.W.clicks).toEqual([]);
    expect([t.CAP.resume, t.W.beeps]).toEqual([true, 1]);
    t.W.on = false;
    t.step(3);
    expect(t.W.clicks).toEqual(['run']);
  });

  it('người dùng đang tự làm (máy điền nghỉ): không báo, không tự chạy', () => {
    t.step(60);
    t.W.on = true;
    t.step(40);
    expect([t.CAP.resume, t.W.beeps, !!t.CAP.at]).toEqual([false, 0, true]);
    t.W.on = false;
    t.step(3);
    expect(t.W.clicks).toEqual([]);
    expect(t.W.stopNeed).toBe(1);
  });

  it('hộp hiện lại ngay sau mỗi lần chạy tiếp: lần thứ 4 thôi tự chạy', () => {
    t.S.running = true;
    for (let i = 0; i < 4; i++) {
      t.W.on = true;
      t.step();
      t.S.running = false;
      t.W.on = false;
      t.step(3);
    }
    expect(t.W.clicks.filter((x) => x === 'run').length).toBe(3);
    expect(t.CAP.loops).toBe(3);
  });
});

describe('tự giải CAPTCHA', () => {
  type FakeSolver = { enabled: boolean | null; phase: string; last: any; setEnabled(v: boolean): void; status(): any; handle(): Promise<{ ok: boolean }> };
  function fake(now: () => number): FakeSolver {
    const solver: FakeSolver = {
      enabled: null,
      phase: 'analyzing',
      last: null,
      setEnabled(v: boolean) {
        solver.enabled = v;
      },
      status: () => ({
        phase: solver.phase,
        widgetCount: 1,
        message: 'thử',
        lastAttempt: solver.last ? { at: new Date(now() - 500).toISOString(), ...solver.last } : null,
      }),
      handle: async () => ({ ok: true }),
    };
    return solver;
  }

  it('đang tự giải: không báo, không kêu; xong thì chạy tiếp', () => {
    const t = make();
    const solver = fake(() => t.W.now);
    t.root.C4CaptchaExtension = solver;
    t.S.running = true;
    t.step();
    t.W.on = true;
    t.step();
    expect(solver.enabled).toBe(true);
    expect([t.W.beeps, t.CAP.auto, t.CAP.help]).toEqual([0, true, false]);
    t.S.running = false;
    solver.phase = 'attempted';
    t.step();
    expect(t.W.beeps).toBe(0);
    t.W.on = false;
    t.step(3);
    expect(t.W.clicks).toEqual(['stop', 'run']);
  });

  it('bộ giải lỗi: báo cho người giải tay', () => {
    const t = make();
    const solver = fake(() => t.W.now);
    solver.phase = 'waiting';
    solver.last = { error: { message: 'Không đọc được ảnh' } };
    t.root.C4CaptchaExtension = solver;
    t.S.running = true;
    t.step();
    t.W.on = true;
    t.step();
    expect([t.W.beeps, t.CAP.auto, t.CAP.help]).toEqual([1, false, true]);
    expect(String(t.CAP.msg)).toContain('Không đọc được ảnh');
  });

  it('tắt Tự giải CAPTCHA: tắt bộ giải và chờ người như bản cũ', () => {
    const t = make({ auto: false });
    const solver = fake(() => t.W.now);
    solver.phase = 'waiting';
    t.root.C4CaptchaExtension = solver;
    t.S.running = true;
    t.step();
    t.W.on = true;
    t.step();
    expect(solver.enabled).toBe(false);
    expect([t.W.beeps, t.CAP.auto, t.CAP.help]).toEqual([1, false, true]);
  });
});

describe('đo thời gian và hộp tiến trình', () => {
  const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  const cut = (from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to));

  it('hộp “Đang xử lý … N%” là hộp tiến trình, hộp hỏi thì không', () => {
    const f = new Function('norm', cut('  function brProgressDlg', '  // --- câu lỗi cuối') + '\n return brProgressDlg;')(norm) as (d: unknown) => boolean;
    expect(f({ title: 'Kiểm tra ngăn chặn trả hồ sơ', text: 'Đang xử lý kiểm tra ngăn chặn...0%' })).toBe(true);
    expect(f({ text: 'Đang xử lý… 35 %' })).toBe(true);
    expect(f({ title: 'Xác nhận', text: 'Bạn có chắc chắn muốn trả hồ sơ này?' })).toBe(false);
    expect(f({ text: 'Đang xử lý' })).toBe(false);
    expect(f({ text: 'Lỗi: 50% dữ liệu chưa hợp lệ' })).toBe(false);
    expect(f(null)).toBe(false);
  });

  it('chỉ cộng thời gian lúc đang chạy đúng TB, bỏ lúc chờ hộp xác thực, nhịp dài chỉ tính 5 giây', () => {
    const store: Record<string, any> = {};
    const S: any = { running: false, stage: { 948: { tn: 1, cv: 1 } } };
    const CAP = { at: 0 };
    const chrome = {
      runtime: { lastError: null },
      storage: { local: { get: (_k: string, cb: (r: any) => void) => cb({ vdnTime: store.vdnTime }), set: (o: any) => Object.assign(store, o) } },
    };
    const { brRunTb, brTimeTick } = new Function('S', 'CAP', 'chrome', cut('  const TM = {', '  // --- hộp “Xác thực người dùng”') + '\n return { brRunTb, brTimeTick };')(S, CAP, chrome);
    let now = 1_000_000;
    const tick = (ms = 1000) => brTimeTick((now += ms));
    tick(); // nhịp đầu chưa có mốc
    tick(); // chưa chạy
    S.running = true;
    brRunTb({ tb: 948 });
    for (let i = 0; i < 12; i++) tick();
    expect(store.vdnTime).toEqual({ 948: [0, 11000, 0, 0, 0] }); // đang ở bước Nhập đơn; ghi ngay nhịp đầu, rồi mỗi 10 giây
    S.stage[948] = { tn: 1, cv: 1, ld: 1, kq: 1 }; // sang bước Lưu kho
    CAP.at = 1;
    for (let i = 0; i < 30; i++) tick(); // chờ hộp xác thực: không tính
    CAP.at = 0;
    tick(60000); // máy ngủ 1 phút → tính 5 giây
    brRunTb({ tb: '949' });
    tick();
    S.running = false;
    tick(3000);
    expect(store.vdnTime).toEqual({ 948: [0, 12000, 0, 5000, 0], 949: [1000, 0, 0, 0, 0] });
  });
});
