// np-lib.js sau bản vá: điền xong ô có lịch chọn ngày (jQuery UI của VBDLIS) thì đóng lịch.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildNpLib } from '../../src/engine/patches.mjs';

const raw = readFileSync(new URL('../../src/legacy/np-lib.js', import.meta.url), 'utf8');
const built: string = buildNpLib(raw);

// Lấy riêng khối "điền ô có định dạng" (readNum, sameVal, hideDp, fill, fillRaw) để chạy ngoài trang
function loadFill(jq: unknown) {
  const a = built.indexOf('  // ---------- điền ô có định dạng');
  const b = built.indexOf('  // ---------- chờ trang tải xong dữ liệu');
  if (a < 0 || b < a) throw new Error('không thấy khối fill trong np-lib.js');
  class Ev {
    type: string;
    constructor(t: string) {
      this.type = t;
    }
  }
  // fillRaw lấy bộ ghi `value` từ HTMLInputElement.prototype rồi gọi trên phần tử → bộ ghi giả ghi vào phần tử giả
  class FakeInput {}
  Object.defineProperty(FakeInput.prototype, 'value', {
    get(this: any) {
      return this._v;
    },
    set(this: any, v: string) {
      if (!this.noStick) this._v = v;
    },
  });
  const body = built.slice(a, b) + '\nreturn { fill };';
  return new Function('J', 'sleep', 'must', 'norm', 'HTMLInputElement', 'Event', 'KeyboardEvent', 'InputEvent', body)(
    () => jq,
    async () => {},
    (el: unknown) => el,
    (s: unknown) => String(s ?? '').trim(),
    FakeInput,
    Ev,
    Ev,
    Ev
  ) as { fill: (el: unknown, v: string, o?: object) => Promise<void> };
}

function setup({ dp, sticks = true }: { dp: boolean; sticks?: boolean }) {
  const calls: string[] = [];
  // phần tử giả: noStick = trang không nhận giá trị (ô luôn trống)
  const el: any = {
    _v: '',
    noStick: !sticks,
    get value() {
      return this._v;
    },
    focus: () => calls.push('focus'),
    dispatchEvent: () => true,
  };
  const $: any = (x: any) => ({
    val: (s: string) => {
      if (!x.noStick) x._v = s;
    },
    hasClass: (c: string) => dp && c === 'hasDatepicker',
    datepicker: (cmd: string) => calls.push('datepicker:' + cmd),
  });
  $.datepicker = {};
  return { el, calls, fill: loadFill($).fill };
}

describe('np-lib: đóng lịch sau khi điền', () => {
  it('bản vá khớp đúng mã np-lib 1.0.3 và đổi số bản', () => {
    expect(built).toMatch(/const VERSION = '37-[0-9a-f]{8}';/);
    expect(built).toContain('async function fillRaw(');
    expect(built.match(/async function fill\(/g)?.length).toBe(1);
  });

  it('ô Ngày sinh có lịch: điền xong thì đóng lịch', async () => {
    const t = setup({ dp: true });
    await t.fill(t.el, '10/12/1971', { label: 'Ngày sinh' });
    expect(t.el.value).toBe('10/12/1971');
    expect(t.calls).toContain('focus');
    expect(t.calls.filter((c) => c === 'datepicker:hide').length).toBe(1);
    expect(t.calls.at(-1)).toBe('datepicker:hide');
  });

  it('ô thường: không đụng tới lịch', async () => {
    const t = setup({ dp: false });
    await t.fill(t.el, '036123', { label: 'Số giấy tờ' });
    expect(t.calls.some((c) => c.startsWith('datepicker'))).toBe(false);
  });

  it('điền không được vẫn đóng lịch, lỗi giữ nguyên', async () => {
    const t = setup({ dp: true, sticks: false });
    await expect(t.fill(t.el, '10/12/1971', { label: 'Ngày sinh' })).rejects.toThrow('Không ghi được "Ngày sinh"');
    expect(t.calls.at(-1)).toBe('datepicker:hide');
  });
});
