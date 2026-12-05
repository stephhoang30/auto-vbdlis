// Chạy trong chính trang VBDLIS (world: MAIN), trước mọi script của trang (document_start).
// VBDLIS có bộ bắt lỗi chung: script của trang lỗi → alert("Nội dung lỗi: … Tập tin lỗi: … Dòng: … Vui lòng mở cửa sổ console …").
// Hộp alert chặn cả tab: máy điền đứng tới khi có người bấm OK (05/12: “Cannot read properties of undefined (reading 'buildTimeString')”
// ở Danh sách hồ sơ thụ lý). Chỉ hộp báo lỗi script dạng này không hiện nữa – ghi console + báo máy điền (sự kiện `vdn-page-alert`);
// mọi alert khác của trang (báo thành công, báo lỗi nghiệp vụ…) vẫn hiện như cũ.
(() => {
  const isScriptErr = (msg) => {
    const t = String(msg == null ? '' : msg).normalize('NFC');
    return /^\s*Nội dung lỗi\s*:/i.test(t) && /Tập tin lỗi\s*:/i.test(t) && /Dòng\s*:/i.test(t);
  };
  const orig = window.alert;
  if (typeof orig !== 'function' || orig.__vdn) return;
  const alert = function alert(...args) {
    if (args.length && isScriptErr(args[0])) {
      const text = String(args[0]).normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 500);
      try {
        console.warn('[VBDLIS Điền Nhanh] đã tự đóng hộp lỗi của trang:', text);
      } catch (e) {}
      try {
        document.dispatchEvent(new CustomEvent('vdn-page-alert', { detail: text }));
      } catch (e) {}
      return undefined;
    }
    return orig.apply(window, args);
  };
  alert.__vdn = true;
  window.alert = alert;
})();
