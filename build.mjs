// Build tiện ích ra dist/auto-vbdlis-<bản>/ (thư mục nạp vào Chrome bằng "Tải tiện ích đã giải nén").
//   node build.mjs           build một lần
//   node build.mjs --watch   build lại khi mã đổi
//   node build.mjs --store   bỏ "key" khỏi manifest và đóng gói .zip để nộp Chrome Web Store
//   node build.mjs --phat-hanh  bản phát hành: số bản đúng số gốc (1.0.0), không tự lên bản sau
//   node build.mjs --preview thêm dist/xem-thu/ – bảng bên chạy ngoài Chrome với dữ liệu bịa (dev/chrome-stub.js)
import { build, context } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEngine, buildFiller, buildNpLib, buildPageSetter } from './src/engine/patches.mjs';
import { banBuild } from './src/build/so-ban.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const args = new Set(process.argv.slice(2));
const store = args.has('--store');
const watch = args.has('--watch');
const preview = args.has('--preview');
const demo = args.has('--demo'); // bản cho demo nhiều tab (dev/nhieu-tab-demo): thư mục riêng, không đụng bản Chrome đang nạp
// (07/12) bản phát hành: số bản đúng số gốc trong manifest.src.json (build thường tự lên bản sau 1.0.1 … 1.0.9 → 1.1.0 … 1.1.9 → 1.2.0, src/build/so-ban.mjs)
const phatHanh = store || args.has('--phat-hanh');

const manifest = JSON.parse(readFileSync(join(root, 'manifest.src.json'), 'utf8'));
const name = `auto-vbdlis-${manifest.version}`;
const final = join(root, 'dist', demo ? 'demo-nhieu-tab' : name);
// Thư mục này thường đang được Chrome nạp và máy điền đang chạy: xoá trống rồi ghi lại thì trong lúc build tiện ích không đọc được tệp
// (“Could not load file: 'filler.js'”, 05/12). Build một lần → dựng ở thư mục tạm rồi thay từng tệp (đổi tên, không có lúc nào thiếu tệp).
// --watch ghi thẳng vào thư mục chính như cũ.
const out = watch ? final : join(root, 'dist', `.dang-build-${process.pid}`);
const p = (...s) => join(root, ...s);

function copyStatic() {
  if (store) delete manifest.key; // cửa hàng tự cấp mã tiện ích
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  // máy điền: mã 1.0.3 + bản vá + lớp nối
  // bộ đo chỗ tốn thời gian ghi theo dòng engine.js: đánh mã bản + giữ bản sao để dò dòng (dist/engine-ban/<mã>.js)
  let eng = buildEngine(readFileSync(p('src/legacy/panel.js'), 'utf8'), readFileSync(p('src/engine/bridge.js'), 'utf8'));
  const ban = createHash('sha1').update(eng).digest('hex').slice(0, 12);
  eng = eng.replace("'__VDN_BAN__'", JSON.stringify(ban));
  writeFileSync(join(out, 'engine.js'), eng);
  mkdirSync(join(root, 'dist', 'engine-ban'), { recursive: true });
  writeFileSync(join(root, 'dist', 'engine-ban', `${ban}.js`), eng);
  writeFileSync(join(out, 'np-lib.js'), buildNpLib(readFileSync(p('src/legacy/np-lib.js'), 'utf8')));
  writeFileSync(join(out, 'filler.js'), buildFiller(readFileSync(p('src/legacy/filler.js'), 'utf8')));
  writeFileSync(join(out, 'page-setter.js'), buildPageSetter(readFileSync(p('src/legacy/page-setter.js'), 'utf8')));
  for (const f of ['recorder.js', 'offscreen.js', 'offscreen.html']) cpSync(p('src/legacy', f), join(out, f));
  cpSync(p('src/engine/goi-thang.js'), join(out, 'goi-thang.js')); // chạy trong trang: chuyển tiếp hồ sơ bằng API của VBDLIS
  cpSync(p('src/engine/mau-lenh.js'), join(out, 'mau-lenh.js')); // chạy trong trang: ghi lệnh mẫu (công tắc ở Cài đặt)
  cpSync(p('src/engine/page-alert.js'), join(out, 'page-alert.js')); // chạy trong trang: hộp báo lỗi script của VBDLIS không chặn tab

  // CAPTCHA thanh trượt của VBDLIS: bộ giải chạy cục bộ + bộ điều khiển theo dõi hộp
  mkdirSync(join(out, 'solver'), { recursive: true });
  cpSync(p('src/engine/captcha/solver.js'), join(out, 'solver', 'captcha_slider.js'));
  cpSync(p('src/engine/captcha/controller.js'), join(out, 'captcha.js'));

  mkdirSync(join(out, 'sidepanel'), { recursive: true });
  for (const f of ['index.html', 'panel.css']) cpSync(p('src/sidepanel', f), join(out, 'sidepanel', f));
  cpSync(p('icons'), join(out, 'icons'), { recursive: true });
}

const common = { bundle: true, target: 'chrome116', minify: false, legalComments: 'none', logLevel: 'info', charset: 'utf8', define: demo ? { __AV_DEMO__: 'true' } : {} };
const entries = [
  { ...common, entryPoints: [p('src/background/sw.ts')], outfile: join(out, 'background.js'), format: 'iife' },
  { ...common, entryPoints: [p('src/sidepanel/main.ts')], outfile: join(out, 'sidepanel/main.js'), format: 'iife' },
];

/** mọi tệp dưới `dir` (đường dẫn tương đối) */
function filesOf(dir) {
  const list = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const f = join(d, e.name);
      if (e.isDirectory()) walk(f);
      else list.push(relative(dir, f));
    }
  };
  if (existsSync(dir)) walk(dir);
  return list;
}
/** thay nội dung `to` bằng `from`: từng tệp được đổi tên đè lên tệp cũ, tệp thừa của bản trước xoá sau cùng */
function swapInto(from, to) {
  // build.json sau cùng: bộ chạy nền thấy mã mới là mọi tệp của bản mới đã vào chỗ (tự cập nhật, src/shared/cap-nhat.ts)
  const fresh = filesOf(from).sort((a, b) => Number(a === 'build.json') - Number(b === 'build.json'));
  for (const f of fresh) {
    mkdirSync(dirname(join(to, f)), { recursive: true });
    renameSync(join(from, f), join(to, f));
  }
  const keep = new Set(fresh);
  for (const f of filesOf(to)) if (!keep.has(f)) rmSync(join(to, f));
  rmSync(from, { recursive: true, force: true });
}

/**
 * (06/12) build.json = mã nội dung mọi tệp của bản: build lại mà mã không đổi thì tiện ích không tự tải lại.
 * (07/12) mã tính trên manifest số gốc, rồi mới đóng số bản tự tăng (src/build/so-ban.mjs) vào manifest.json.
 */
function writeBuildId(dir) {
  const h = createHash('sha1');
  for (const f of filesOf(dir).filter((x) => x !== 'build.json').sort()) {
    h.update(f + '\0');
    h.update(readFileSync(join(dir, f)));
  }
  const id = h.digest('hex').slice(0, 12);
  const doc = (f) => {
    try {
      return JSON.parse(readFileSync(join(final, f), 'utf8'));
    } catch {
      return null;
    }
  };
  const mf = doc('manifest.json');
  const version = banBuild(id, !phatHanh && mf && { id: (doc('build.json') || {}).id, version: mf.version }, manifest.version);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ ...manifest, version }, null, 2) + '\n');
  writeFileSync(join(dir, 'build.json'), JSON.stringify({ id, at: new Date().toISOString() }) + '\n');
  return `${id} · bản ${version}`;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
try {
  copyStatic();
} catch (e) {
  if (!watch) rmSync(out, { recursive: true, force: true }); // build hỏng: bản đang nạp trong Chrome giữ nguyên
  throw e;
}

if (watch) {
  for (const e of entries) await (await context(e)).watch();
  console.log(`Đang theo dõi → ${out}`);
} else {
  try {
    for (const e of entries) await build(e);
  } catch (e) {
    rmSync(out, { recursive: true, force: true }); // build hỏng: bản đang nạp trong Chrome giữ nguyên
    throw e;
  }
  console.log(`Mã bản: ${writeBuildId(out)}`);
  swapInto(out, final);
  if (store) {
    const zip = join(root, 'dist', `${name}.zip`);
    if (existsSync(zip)) rmSync(zip);
    execFileSync('zip', ['-qr', zip, '.'], { cwd: final });
    console.log(`Gói nộp cửa hàng: ${zip}`);
  }
  if (preview) {
    const pv = join(root, 'dist', 'xem-thu');
    rmSync(pv, { recursive: true, force: true });
    cpSync(join(final, 'sidepanel'), pv, { recursive: true });
    cpSync(p('dev/chrome-stub.js'), join(pv, 'chrome-stub.js'));
    const html = readFileSync(join(pv, 'index.html'), 'utf8').replace('<script src="main.js">', '<script src="chrome-stub.js"></script>\n<script src="main.js">');
    writeFileSync(join(pv, 'index.html'), html);
    console.log(`Xem thử → ${join(pv, 'index.html')}`);
  }
  console.log(`Xong → ${final}`);
}
