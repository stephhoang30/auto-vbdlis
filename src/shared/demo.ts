// Bản demo nhiều tab (node build.mjs --demo → dist/demo-nhieu-tab/, chạy bằng dev/nhieu-tab-demo/run.mjs với máy chủ VBDLIS giả):
// bật nhiều tab + mở móc cho kịch bản thử gọi thẳng bộ chạy nền. Bản thật không có __AV_DEMO__ → false, esbuild bỏ hẳn nhánh demo.
declare const __AV_DEMO__: boolean | undefined;
export const DEMO: boolean = typeof __AV_DEMO__ === 'boolean' && __AV_DEMO__;
