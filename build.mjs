// Build tiện ích ra dist/auto-vbdlis-<bản>/ (thư mục nạp vào Chrome bằng "Tải tiện ích đã giải nén").
//   node build.mjs           build một lần
//   node build.mjs --watch   build lại khi mã đổi
//   node build.mjs --store   bỏ "key" khỏi manifest và đóng gói .zip để nộp Chrome Web Store
//   node build.mjs --preview thêm dist/xem-thu/ – bảng bên chạy ngoài Chrome với dữ liệu bịa (dev/chrome-stub.js)
import { build, context } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEngine, buildFiller, buildNpLib, buildPageSetter } from './src/engine/patches.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const args = new Set(process.argv.slice(2));
const store = args.has('--store');
const watch = args.has('--watch');
const preview = args.has('--preview');

const manifest = JSON.parse(readFileSync(join(root, 'manifest.src.json'), 'utf8'));
const name = `auto-vbdlis-${manifest.version}`;
const out = join(root, 'dist', name);
const p = (...s) => join(root, ...s);

function copyStatic() {
  if (store) delete manifest.key; // cửa hàng tự cấp mã tiện ích
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  // máy điền: mã 1.0.3 + bản vá + lớp nối
  writeFileSync(join(out, 'engine.js'), buildEngine(readFileSync(p('src/legacy/panel.js'), 'utf8'), readFileSync(p('src/engine/bridge.js'), 'utf8')));
  writeFileSync(join(out, 'np-lib.js'), buildNpLib(readFileSync(p('src/legacy/np-lib.js'), 'utf8')));
  writeFileSync(join(out, 'filler.js'), buildFiller(readFileSync(p('src/legacy/filler.js'), 'utf8')));
  writeFileSync(join(out, 'page-setter.js'), buildPageSetter(readFileSync(p('src/legacy/page-setter.js'), 'utf8')));
  for (const f of ['recorder.js', 'offscreen.js', 'offscreen.html']) cpSync(p('src/legacy', f), join(out, f));
  cpSync(p('src/engine/page-alert.js'), join(out, 'page-alert.js')); // chạy trong trang: hộp báo lỗi script của VBDLIS không chặn tab

  // CAPTCHA thanh trượt của VBDLIS: bộ giải chạy cục bộ + bộ điều khiển theo dõi hộp
  mkdirSync(join(out, 'solver'), { recursive: true });
  cpSync(p('src/engine/captcha/solver.js'), join(out, 'solver', 'captcha_slider.js'));
  cpSync(p('src/engine/captcha/controller.js'), join(out, 'captcha.js'));

  mkdirSync(join(out, 'sidepanel'), { recursive: true });
  for (const f of ['index.html', 'panel.css']) cpSync(p('src/sidepanel', f), join(out, 'sidepanel', f));
  cpSync(p('icons'), join(out, 'icons'), { recursive: true });
}

const common = { bundle: true, target: 'chrome116', minify: false, legalComments: 'none', logLevel: 'info', charset: 'utf8' };
const entries = [
  { ...common, entryPoints: [p('src/background/sw.ts')], outfile: join(out, 'background.js'), format: 'iife' },
  { ...common, entryPoints: [p('src/sidepanel/main.ts')], outfile: join(out, 'sidepanel/main.js'), format: 'iife' },
];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
copyStatic();

if (watch) {
  for (const e of entries) await (await context(e)).watch();
  console.log(`Đang theo dõi → ${out}`);
} else {
  for (const e of entries) await build(e);
  if (store) {
    const zip = join(root, 'dist', `${name}.zip`);
    if (existsSync(zip)) rmSync(zip);
    execFileSync('zip', ['-qr', zip, '.'], { cwd: out });
    console.log(`Gói nộp cửa hàng: ${zip}`);
  }
  if (preview) {
    const pv = join(root, 'dist', 'xem-thu');
    rmSync(pv, { recursive: true, force: true });
    cpSync(join(out, 'sidepanel'), pv, { recursive: true });
    cpSync(p('dev/chrome-stub.js'), join(pv, 'chrome-stub.js'));
    const html = readFileSync(join(pv, 'index.html'), 'utf8').replace('<script src="main.js">', '<script src="chrome-stub.js"></script>\n<script src="main.js">');
    writeFileSync(join(pv, 'index.html'), html);
    console.log(`Xem thử → ${join(pv, 'index.html')}`);
  }
  console.log(`Xong → ${out}`);
}
