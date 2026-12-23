// Nối máy điền vào tab VBDLIS đang mở sẵn (phần gọi Chrome). Phần quyết định ở src/shared/noi-tab.ts.
import { VBDLIS_MATCH, makeNoi } from '../shared/noi-tab';

const noi = makeNoi({
  query: () => chrome.tabs.query({ url: VBDLIS_MATCH }),
  // máy điền của bản đang chạy trả lời lệnh ping (bridge.js); máy điền của bản cũ đã mất kết nối thì lời gọi báo lỗi
  ping: async (tabId) => {
    try {
      const r = await chrome.tabs.sendMessage(tabId, { type: 'vdn-cmd', cmd: 'ping' });
      return !!(r && r.ok);
    } catch (e) {
      return false;
    }
  },
  inject: async (tabId) => {
    // hộp báo lỗi script của trang (world MAIN, mọi khung); tệp tự bỏ qua nếu đã có trong trang
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, world: 'MAIN', files: ['page-alert.js', 'mau-lenh.js'] }).catch(() => {});
    // bộ ghi thao tác + máy điền, đúng thứ tự như manifest; máy điền mới tự bỏ khung của máy điền cũ còn sót
    await chrome.scripting.executeScript({ target: { tabId }, files: ['recorder.js', 'engine.js'] });
  },
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
});

/** nạp máy điền vào mọi tab VBDLIS đang mở mà chưa có; gọi lúc bộ chạy nền khởi động và lúc bảng bên mở */
export function noiTabDangMo(): Promise<number> {
  return noi.all();
}
