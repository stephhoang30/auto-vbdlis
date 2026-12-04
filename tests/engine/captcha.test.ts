// Lớp nối: hộp “Xác thực người dùng” của VBDLIS – thấy hộp thì dừng + báo, hộp mất thì chạy tiếp.
// Đoạn mã nằm trong closure của máy điền nên ở đây cắt đúng đoạn đó ra và chạy với các thứ giả.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';

const src = readFileSync(new URL('../../src/engine/bridge.js', import.meta.url), 'utf8');
const a = src.indexOf('  const CAP = {');
const b = src.indexOf('  function brSnapshot()');
const block = src.slice(a, b);

function make() {
  const W = { now: 1_000_000, on: false, clicks: [] as string[], beeps: 0, stopNeed: 0, soon: 0, tick: () => {} };
  const S = { running: false, busy: false, stopReq: false };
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
    needYou: () => W.beeps++,
    stopNeed: () => W.stopNeed++,
    setInterval: (f: () => void) => ((W.tick = f), 1),
    clearInterval: () => {},
    Date: { now: () => W.now },
  };
  const f = new Function(...Object.keys(env), block + '\n return { CAP, brCaptchaOn };');
  const out = f(...Object.values(env)) as { CAP: any; brCaptchaOn: () => boolean };
  const step = (sec = 1) => {
    for (let i = 0; i < sec; i++) {
      W.now += 1000;
      W.tick();
    }
  };
  return { W, S, step, ...out };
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
