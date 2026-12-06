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
        console.warn('[auto-vbdlis] đã tự đóng hộp lỗi của trang:', text);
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

// (06/12) Máy chủ từ chối yêu cầu vì mã xác thực của trang đã cũ: trả {"success":false,"Error":"Invalid Token"} – có chỗ trang hiện hộp báo,
// có chỗ (tìm ở Danh sách hồ sơ thụ lý) im lặng, danh sách đứng yên. Báo máy điền (sự kiện `vdn-invalid-token`) để nó tải lại trang.
(() => {
  const X = window.XMLHttpRequest;
  if (typeof X !== 'function' || !X.prototype || X.prototype.__vdnTok) return;
  const send = X.prototype.send;
  X.prototype.send = function vdnSend(...args) {
    try {
      this.addEventListener('loadend', () => {
        try {
          if (this.responseType && this.responseType !== 'text') return;
          const t = String(this.responseText || '');
          if (t.length < 120 && /"Error"\s*:\s*"Invalid Token"/.test(t)) document.dispatchEvent(new CustomEvent('vdn-invalid-token'));
        } catch (e) {}
      });
    } catch (e) {}
    return send.apply(this, args);
  };
  X.prototype.__vdnTok = true;
})();
