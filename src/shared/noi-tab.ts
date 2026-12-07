// Nối máy điền vào tab VBDLIS đang mở sẵn.
// Chrome chỉ nạp content script lúc trang tải: tab VBDLIS mở từ trước khi cài / nạp lại tiện ích không có máy điền, bảng bên báo
// "Chưa mở VBDLIS" tới khi người dùng tải lại trang. Ở đây bộ chạy nền hỏi từng tab VBDLIS đã tải xong; tab nào không có máy điền
// trả lời thì nạp vào. Tệp này chỉ có phần quyết định (không gọi chrome.*) để kiểm thử được; phần gọi Chrome ở src/background/noi-tab.ts.

export const VBDLIS_MATCH = 'https://bgi.mplis.gov.vn/*';
const VBDLIS_RE = /^https:\/\/bgi\.mplis\.gov\.vn\//i;

export interface TabLite {
  id?: number;
  url?: string;
  status?: string;
}

export interface NoiDeps {
  /** các tab đang mở */
  query(): Promise<TabLite[]>;
  /** máy điền của bản tiện ích đang chạy có trả lời ở tab này không */
  ping(tabId: number): Promise<boolean>;
  /** nạp máy điền vào tab */
  inject(tabId: number): Promise<void>;
  wait(ms: number): Promise<void>;
}

/** tab đáng hỏi: trang VBDLIS đã tải xong (đang tải thì Chrome tự nạp theo manifest, nạp thêm sẽ thành hai máy điền) */
export function nenHoi(t: TabLite): boolean {
  return t.id != null && t.status === 'complete' && VBDLIS_RE.test(t.url || '');
}

/** hỏi lại một lần sau nhịp này rồi mới nạp: trang vừa tải xong có thể chưa kịp chạy content script của manifest */
export const NOI_CHO_MS = 700;

export function makeNoi(d: NoiDeps) {
  const busy = new Map<number, Promise<boolean>>();
  /** trả true khi vừa nạp máy điền vào tab */
  function tab(tabId: number): Promise<boolean> {
    const cur = busy.get(tabId);
    if (cur) return cur; // đang hỏi / đang nạp tab này: không làm hai lần
    const p = (async () => {
      try {
        if (await d.ping(tabId)) return false;
        await d.wait(NOI_CHO_MS);
        if (await d.ping(tabId)) return false;
        await d.inject(tabId);
        return true;
      } catch (e) {
        return false; // tab vừa đóng / chuyển trang / không có quyền: bỏ qua
      } finally {
        busy.delete(tabId);
      }
    })();
    busy.set(tabId, p);
    return p;
  }
  /** mọi tab VBDLIS đang mở; trả số tab vừa được nạp */
  async function all(): Promise<number> {
    let tabs: TabLite[] = [];
    try {
      tabs = await d.query();
    } catch (e) {
      return 0;
    }
    const done = await Promise.all(tabs.filter(nenHoi).map((t) => tab(t.id as number)));
    return done.filter(Boolean).length;
  }
  return { tab, all };
}
