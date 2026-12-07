// Bảng bên thuộc cửa sổ nào: cửa sổ ẩn danh (Lãnh đạo) đọc/ghi `tbOptsAn`, cửa sổ thường (Chuyên viên) đọc/ghi `tbOpts`.
//
// Tiện ích chạy kiểu "spanning" (manifest không khai `incognito`): trang bảng bên luôn chạy ở hồ sơ thường, nên
// chrome.extension.inIncognitoContext = false cả khi bảng mở trong cửa sổ ẩn danh. Bản trước dựa vào cờ đó lúc cửa sổ chưa có
// máy điền chạy (vừa tải lại tiện ích, tab chưa ⌘R) → bảng ẩn danh hiện và GHI tùy chọn của cửa sổ thường: đổi Lãnh đạo bên này
// thì bên kia cũng thành Lãnh đạo (và Tự động bên kia tắt).
/** Bảng bên có đang ở cửa sổ ẩn danh không: theo cửa sổ chứa bảng; chưa biết cửa sổ thì theo tab máy điền; cuối cùng theo ngữ cảnh trang. */
// Tab đã ghim tài khoản (kho cookie riêng) nằm ở cửa sổ thường nhưng là tab Lãnh đạo: bảng đang theo tab đó thì dùng `tbOptsAn`.
export function panelIncog(winIncog: boolean | null, liveIncog: boolean | null, ctxIncog: boolean, liveGhim = false): boolean {
  if (liveGhim) return true;
  if (winIncog != null) return winIncog;
  if (liveIncog != null) return liveIncog;
  return ctxIncog;
}
