// Nối máy điền vào tab VBDLIS đang mở sẵn: chỉ nạp vào tab đã tải xong mà không có máy điền trả lời.
import { describe, expect, it } from 'vitest';
import { NOI_CHO_MS, makeNoi, nenHoi, type TabLite } from '../../src/shared/noi-tab';

const URL = 'https://bgi.mplis.gov.vn/dc/Home/XuLyCongViec';

function make(tabs: TabLite[], pong: Record<number, boolean | boolean[]> = {}, opt: { injectFail?: number[]; queryFail?: boolean } = {}) {
  const injected: number[] = [];
  const pings: number[] = [];
  const waits: number[] = [];
  const noi = makeNoi({
    query: async () => {
      if (opt.queryFail) throw new Error('hỏng');
      return tabs;
    },
    ping: async (id) => {
      pings.push(id);
      const v = pong[id];
      if (Array.isArray(v)) return v.length > 1 ? (v.shift() as boolean) : !!v[0];
      return !!v;
    },
    inject: async (id) => {
      if ((opt.injectFail || []).includes(id)) throw new Error('Cannot access contents of the page');
      injected.push(id);
    },
    wait: async (ms) => void waits.push(ms),
  });
  return { noi, injected, pings, waits };
}

describe('nenHoi', () => {
  it('chỉ tab VBDLIS đã tải xong', () => {
    expect(nenHoi({ id: 1, url: URL, status: 'complete' })).toBe(true);
    expect(nenHoi({ id: 1, url: URL, status: 'loading' })).toBe(false); // Chrome tự nạp theo manifest
    expect(nenHoi({ id: 1, url: 'https://authen.mplis.gov.vn/login', status: 'complete' })).toBe(false);
    expect(nenHoi({ id: 1, url: 'https://example.com/?u=https://bgi.mplis.gov.vn/', status: 'complete' })).toBe(false);
    expect(nenHoi({ url: URL, status: 'complete' })).toBe(false);
  });
});

describe('nối tab đang mở', () => {
  it('tab mở sẵn không có máy điền: nạp vào, sau khi hỏi lại một lần', async () => {
    const t = make([{ id: 7, url: URL, status: 'complete' }]);
    expect(await t.noi.all()).toBe(1);
    expect(t.injected).toEqual([7]);
    expect(t.pings).toEqual([7, 7]);
    expect(t.waits).toEqual([NOI_CHO_MS]);
  });

  it('tab đã có máy điền trả lời: không nạp thêm', async () => {
    const t = make([{ id: 7, url: URL, status: 'complete' }], { 7: true });
    expect(await t.noi.all()).toBe(0);
    expect(t.injected).toEqual([]);
    expect(t.waits).toEqual([]);
  });

  it('trang vừa tải xong, máy điền của manifest lên sau một nhịp: không nạp thành hai', async () => {
    const t = make([{ id: 7, url: URL, status: 'complete' }], { 7: [false, true] });
    expect(await t.noi.all()).toBe(0);
    expect(t.injected).toEqual([]);
  });

  it('hai tab hai tài khoản: tab nào thiếu thì nạp tab đó', async () => {
    const t = make(
      [
        { id: 1, url: URL, status: 'complete' },
        { id: 2, url: URL, status: 'complete' },
        { id: 3, url: 'chrome://newtab/', status: 'complete' },
        { id: 4, url: URL, status: 'loading' },
      ],
      { 1: true }
    );
    expect(await t.noi.all()).toBe(1);
    expect(t.injected).toEqual([2]);
  });

  it('gọi dồn (bộ chạy nền khởi động + bảng bên mở cùng lúc): mỗi tab chỉ nạp một lần', async () => {
    const t = make([{ id: 7, url: URL, status: 'complete' }]);
    const r = await Promise.all([t.noi.all(), t.noi.all(), t.noi.tab(7)]);
    expect(t.injected).toEqual([7]);
    expect(r).toEqual([1, 1, true]);
  });

  it('xong lượt trước rồi gọi lại: hỏi lại từ đầu', async () => {
    const t = make([{ id: 7, url: URL, status: 'complete' }], { 7: [false, false, true] });
    expect(await t.noi.all()).toBe(1);
    expect(await t.noi.all()).toBe(0);
    expect(t.injected).toEqual([7]);
  });

  it('không nạp được (tab vừa đóng, không có quyền): bỏ qua, tab khác vẫn nạp', async () => {
    const t = make(
      [
        { id: 1, url: URL, status: 'complete' },
        { id: 2, url: URL, status: 'complete' },
      ],
      {},
      { injectFail: [1] }
    );
    expect(await t.noi.all()).toBe(1);
    expect(t.injected).toEqual([2]);
  });

  it('không đọc được danh sách tab: không làm gì', async () => {
    const t = make([{ id: 1, url: URL, status: 'complete' }], {}, { queryFail: true });
    expect(await t.noi.all()).toBe(0);
    expect(t.injected).toEqual([]);
  });
});
