// page-alert.js (chạy trong trang): hộp báo lỗi script của VBDLIS không hiện nữa, các alert khác giữ nguyên.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('../../src/engine/page-alert.js', import.meta.url), 'utf8');

function load() {
  const shown: unknown[] = [];
  const events: { type: string; detail: unknown }[] = [];
  const warns: unknown[][] = [];
  const win: any = {
    alert(this: unknown, ...a: unknown[]) {
      if (this !== win) throw new TypeError('Illegal invocation');
      shown.push(a[0]);
    },
  };
  const doc = { dispatchEvent: (e: any) => (events.push({ type: e.type, detail: e.detail }), true) };
  class CE {
    type: string;
    detail: unknown;
    constructor(type: string, o?: { detail?: unknown }) {
      this.type = type;
      this.detail = o && o.detail;
    }
  }
  const run = () => new Function('window', 'document', 'console', 'CustomEvent', src)(win, doc, { warn: (...a: unknown[]) => warns.push(a) }, CE);
  run();
  return { win, shown, events, warns, run };
}

// đúng chữ hộp gặp ngày 05/12 (Danh sách hồ sơ thụ lý)
const ERR =
  "Nội dung lỗi: Uncaught TypeError: Cannot read properties of undefined (reading 'buildTimeString')\n Tập tin lỗi: https://bgi.mplis.gov.vn/dc/Assets/static/bundle.min.js?v=20.109\n Dòng: 1\nVui lòng mở cửa sổ console để xem chi tiết.";

describe('hộp báo lỗi script của VBDLIS', () => {
  it('không hiện, báo máy điền một lần kèm câu lỗi', () => {
    const t = load();
    expect(t.win.alert(ERR)).toBeUndefined();
    expect(t.shown).toEqual([]);
    expect(t.events.length).toBe(1);
    expect(t.events[0].type).toBe('vdn-page-alert');
    expect(String(t.events[0].detail)).toContain("reading 'buildTimeString'");
    expect(String(t.events[0].detail)).not.toContain('\n');
    expect(t.warns.length).toBe(1);
  });

  it('chữ tổ hợp dấu (NFD) vẫn nhận ra', () => {
    const t = load();
    t.win.alert(ERR.normalize('NFD'));
    expect(t.shown).toEqual([]);
    expect(t.events.length).toBe(1);
  });

  it('alert khác của trang vẫn hiện (gọi đúng window)', () => {
    const t = load();
    t.win.alert('Lưu hồ sơ thành công');
    t.win.alert('Nội dung lỗi: Số biên nhận đã tồn tại'); // lỗi nghiệp vụ, không có Tập tin lỗi / Dòng
    t.win.alert();
    expect(t.shown).toEqual(['Lưu hồ sơ thành công', 'Nội dung lỗi: Số biên nhận đã tồn tại', undefined]);
    expect(t.events).toEqual([]);
  });

  it('nạp hai lần không bọc hai lớp', () => {
    const t = load();
    const first = t.win.alert;
    t.run();
    expect(t.win.alert).toBe(first);
    t.win.alert(ERR);
    expect(t.events.length).toBe(1);
  });
});

describe('khóa localStorage riêng từng tab (demo nhiều tab 07/12)', () => {
  function trang(cu: Record<string, string> = {}) {
    class Storage {
      m: Map<string, string>;
      constructor(o: Record<string, string>) {
        this.m = new Map(Object.entries(o));
      }
    }
    const P: any = Storage.prototype;
    P.getItem = function (k: string) {
      return this.m.has(k) ? this.m.get(k) : null;
    };
    P.setItem = function (k: string, v: string) {
      this.m.set(k, String(v));
    };
    P.removeItem = function (k: string) {
      this.m.delete(k);
    };
    const ls: any = new Storage(cu);
    const ss: any = new Storage({});
    const win: any = { alert() {}, Storage, localStorage: ls, sessionStorage: ss };
    const run = () => new Function('window', 'document', 'console', 'CustomEvent', src)(win, { dispatchEvent: () => true }, { warn() {} }, class {});
    run();
    return { ls, ss, run };
  }

  it('cấu hình xử lý công việc, biên nhận vừa tiếp nhận, truy vấn trang: ghi / đọc / xóa ở sessionStorage', () => {
    const t = trang();
    t.ls.setItem('xuLyCongViecConfig', '{"cv":1}');
    t.ls.setItem('bienNhanVuaTiepNhan', '{"so":1}');
    t.ls.setItem('routeManagerQuery', '');
    expect(t.ls.m.size).toBe(0);
    expect(t.ss.getItem('xuLyCongViecConfig')).toBe('{"cv":1}');
    expect(t.ls.getItem('bienNhanVuaTiepNhan')).toBe('{"so":1}');
    t.ls.removeItem('bienNhanVuaTiepNhan');
    expect(t.ss.getItem('bienNhanVuaTiepNhan')).toBeNull();
  });

  it('khóa khác vẫn ở localStorage; bản chung còn sót của tab khác bị bỏ; nạp hai lần không bọc hai lần', () => {
    const t = trang({ xuLyCongViecConfig: '{"ld":1}', VBDLISDB: 'x' });
    expect(t.ls.m.has('xuLyCongViecConfig')).toBe(false);
    expect(t.ls.getItem('xuLyCongViecConfig')).toBeNull();
    t.ls.setItem('orderConfig', 'y');
    expect(t.ls.m.get('orderConfig')).toBe('y');
    expect(t.ls.getItem('VBDLISDB')).toBe('x');
    t.run();
    t.ls.setItem('xuLyCongViecConfig', 'z');
    expect(t.ss.m.get('xuLyCongViecConfig')).toBe('z');
    expect(t.ls.m.has('xuLyCongViecConfig')).toBe(false);
  });
});
