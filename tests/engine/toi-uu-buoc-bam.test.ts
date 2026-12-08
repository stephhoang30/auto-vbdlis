// (08/12) rà lỗi đợt 07–08/12 + tối ưu từng bước bấm: không tự tải file TB lỗi mỗi lượt, TB nạp thêm trước con trỏ vẫn được làm, ô bước nhận
// “Đang tải dữ liệu” thì chờ, ô Tốc độ trong trang có Rất nhanh, bỏ các chỗ chờ cứng đo được là dài nhất (lật trang lãnh đạo, đóng Quy trình, tìm hồ sơ).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync('src/legacy/panel.js', 'utf8');

function cut(start: string, end: string) {
  const a = panel.indexOf(start);
  const b = panel.indexOf(end, a + start.length);
  if (a < 0 || b < a) throw new Error(`không thấy ${start.trim()} trong panel.js`);
  return panel.slice(a, b);
}
const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

describe('không tự tải file TB lỗi', () => {
  it('hết lượt chỉ báo số TB lỗi, không gọi tải file', () => {
    const f = cut('  function autoErrExport() {', '  function selectTb(id) {');
    expect(f).not.toMatch(/downloadErrTsv|saveFile/);
    expect(f).toMatch(/sheet “Hoãn - lỗi”/);
  });
  it('nút tải tay vẫn còn', () => {
    expect(panel).toMatch(/id="pgErr"/);
    expect(panel).toMatch(/downloadErrTsv\(er\)/);
  });
});

describe('không tự tải file nào (08/12, bạn: “không muốn nó tải”)', () => {
  const rec = readFileSync('src/legacy/recorder.js', 'utf8');
  const bridge = readFileSync('src/engine/bridge.js', 'utf8');
  it('dừng ghi thao tác chỉ dừng, không xuất file', () => {
    const f = cut('  async function toggleRec() {', '  document.addEventListener(\'vbdlis-ln-rec\'');
    expect(f).toMatch(/await R\.stop\(\);/);
    expect(f).not.toMatch(/stopAndExport|exportFile/);
    expect(f).toMatch(/id="recXuat"/);
    // dải “■ Dừng” trên trang cũng chỉ dừng
    const badge = rec.slice(rec.indexOf('  function showBadge() {'), rec.indexOf('  function updateBadge() {'));
    expect(badge).toMatch(/await stop\(\);/);
    expect(badge).not.toMatch(/stopAndExport|exportFile|alert\(\s*`Đã xuất/);
  });
  it('bật ghi mới không tự xuất bản ghi cũ', () => {
    const f = bridge.slice(bridge.indexOf('  async function brRec() {'), bridge.indexOf("  document.addEventListener('vbdlis-ln-rec'"));
    expect(f).not.toMatch(/exportFile/);
  });
  it('mọi chỗ tải file của bảng điền đều nằm sau một nút bạn bấm', () => {
    // R.exportFile chỉ ở nút “Xuất bản ghi” (Dữ liệu) và “Xuất file bản ghi”
    const ex = [...panel.matchAll(/R\.exportFile\(\)/g)].map((m) => {
      const head = panel.slice(0, m.index!);
      return /id === '(\w+)'\) \{[^]*$/.exec(head.slice(head.lastIndexOf("id === '")))![1];
    });
    expect(ex).toEqual(['dlgRec', 'recXuat']);
    // backupStage / downloadTsv / downloadErrTsv chỉ được gọi từ nút pgBak / pgCsv / pgErr
    for (const [fn, btn] of [
      ['backupStage()', 'pgBak'],
      ['downloadTsv()', 'pgCsv'],
      ['downloadErrTsv(er)', 'pgErr'],
    ]) {
      const at = [...panel.matchAll(new RegExp(fn.replace(/[()]/g, '\\$&'), 'g'))].map((m) => m.index!).filter((i) => !/function\s*$/.test(panel.slice(i - 10, i)));
      expect(at.length, fn).toBe(1);
      expect(panel.slice(panel.lastIndexOf("b.id === '", at[0]), at[0])).toMatch(new RegExp(`^b\\.id === '${btn}'`));
    }
  });
});

describe('TB mới nạp nằm trước con trỏ tiếp nhận', () => {
  it('adoptData đưa TB mới, chưa làm, đứng trước con trỏ vào danh sách làm lại', () => {
    const f = cut('  function adoptData(nv) {', "    setStatus('Dữ liệu vừa được cập nhật (từ tab khác).');");
    const code = f.slice(f.indexOf('{') + 1);
    const redo: string[] = [];
    const S: any = { data: [{ tb: '1300' }, { tb: '1310' }], recv: '1310', stage: { 1222: {} } };
    const run = new Function('S', 'npData', 'byTb', 'stageOf', 'redoSet', 'render', 'nv', code);
    const stageOf = (x: { tb: string }) => (x.tb === '1200' ? 'xong' : 'chua');
    run(S, (d: unknown) => d, (a: { tb: string }, b: { tb: string }) => +a.tb - +b.tb, stageOf, (id: string) => redo.push(String(id)), () => {}, [
      { tb: '1200' },
      { tb: '1222' },
      { tb: '1300' },
      { tb: '1310' },
      { tb: '1320' },
    ]);
    // 1200 đã xong, 1300 có từ trước, 1320 sau con trỏ (đường thường tự tới) → chỉ 1222
    expect(redo).toEqual(['1222']);
  });
  it('lần nạp đầu (bảng chưa có TB nào) không đụng danh sách làm lại', () => {
    const f = cut('  function adoptData(nv) {', "    setStatus('Dữ liệu vừa được cập nhật (từ tab khác).');");
    const code = f.slice(f.indexOf('{') + 1);
    const redo: string[] = [];
    new Function('S', 'npData', 'byTb', 'stageOf', 'redoSet', 'render', 'nv', code)(
      { data: [], recv: '5', stage: {} },
      (d: unknown) => d,
      () => 0,
      () => 'chua',
      (id: string) => redo.push(id),
      () => {},
      [{ tb: '1' }, { tb: '5' }]
    );
    expect(redo).toEqual([]);
  });
});

describe('cửa sổ chọn người: ô bước nhận còn “Đang tải dữ liệu”', () => {
  it('chưa ổn định (chờ tiếp), đọc được bước thật thì ổn định', () => {
    const code = cut('  const stepLoading = ', '  // danh sách người nhận đã ổn định');
    const sig = new Function('norm', 'accNorm', code + '\nreturn chooserSig;')(norm, (s: string) => s) as (i: object) => string;
    const rows = [{ acc: 'bgi.ducvc_lucnam' }];
    expect(sig({ loading: false, step: 'Đang tải dữ liệu', rows })).toBe('');
    expect(sig({ loading: false, step: 'Loading...', rows })).toBe('');
    expect(sig({ loading: false, step: '3. Lãnh đạo UBND xã (Tiếp theo)', rows })).toMatch(/^3\. lanh dao ubnd xa \(tiep theo\)#/);
  });
});

describe('ô Tốc độ trong trang', () => {
  it('có Rất nhanh (bảng bên chọn Rất nhanh thì ô trong trang không hiện sai mức)', () => {
    expect(cut('<select id="optTocDo">', '</select>')).toMatch(/\['ratnhanh', 'Rất nhanh/);
  });
});

describe('bỏ chỗ chờ cứng', () => {
  it('đóng xong chính Quy trình xử lý thì không chờ 6 giây cửa sổ dưới mở lại', () => {
    const f = cut('    const cvGoBack = async () => {', '      cur.ok(shut.length ?');
    expect(f).toMatch(/if \(!tp && shut\.length && !\/\^quy trinh xu ly\/\.test\(lastKey\)\) \{/);
    expect(f.indexOf('lastKey = key;')).toBeGreaterThan(f.indexOf('shut.push(tp.name);'));
  });

  it('lật trang lãnh đạo: dấu trang gồm số trang + chữ mọi dòng (trang không có số KH vẫn nhận ra đã đổi)', () => {
    const f = cut('    const ldNextPage = async () => {', '    // về Danh sách hồ sơ thụ lý');
    expect(f).toMatch(/const before = ldPageSig\(\);/);
    expect(f).toMatch(/waitUntil\(\(\) => !listBusy\(\) && ldPageSig\(\) !== before/);
    expect(f).not.toMatch(/await sleep\(1000\)/);
    const code = cut('  const ldPageSig = ', '  // bảng danh sách đang hiện dòng');
    let rows = [{ textContent: 'H02.174.1-261204-0009  Nguyễn Văn A' }];
    let cur = '3';
    const sig = new Function('ldPager', 'bulkRows', 'norm', code + '\nreturn ldPageSig;')(
      () => ({ cur }),
      () => rows,
      norm
    ) as () => string;
    const a = sig();
    rows = [{ textContent: 'H05.174.1-261204-0001  Trần Thị B' }];
    cur = '4';
    expect(sig()).not.toBe(a);
  });

  it('tìm hồ sơ: không chờ cứng 1,5 giây sau khi bấm tìm; “không có” vẫn chỉ sau ≥ 1,5 giây', () => {
    const f = cut('  async function searchList(x, alive) {', '  // bấm vào một ô CHỮ của dòng');
    expect(f).not.toMatch(/await sleep\(1500\)/);
    expect(f).toMatch(/await waitUntil\(\(\) => moved \|\| listBusy\(\) \|\| pageWorking\(\), 1500, alive\);/);
    expect(f).toMatch(/Date\.now\(\) - clickAt >= NONE_MIN_MS \? none \+ 1 : 0/);
    expect(panel).toMatch(/const NONE_MIN_MS = 1500;/);
  });

  it('mở hồ sơ từ danh sách: khung Thông tin hồ sơ đã đúng thì chỉ nghỉ 400 ms', () => {
    expect(cut('    const openFromList0 = async (x, row) => {', 'return await openQt(x.soBienNhan);')).toMatch(/await sleep\(pr\.panOk \? 400 : 1200\);/);
  });
});

describe('nạp dữ liệu trước file quét', () => {
  it('lỗi “hàng chờ chưa có file” ghi lý do riêng và không đếm vào bộ ngắt 5 TB', () => {
    const f = cut('        if (ns) {', '          if (e && e.actHtml) actHtml = e.actHtml;');
    expect(f).toMatch(/const thieuFile = THIEU_FILE\.test\(norm\(m\)\);/);
    expect(f).toMatch(/if \(!\(e && e\.actHtml\) && !thieuFile\) S\.nsRun = /);
    const re = new Function(cut('  const THIEU_FILE = ', '  const NS_MAX = ') + '\nreturn THIEU_FILE;')() as RegExp;
    // câu lỗi thật (và lý do sau bản vá ly-do-gon: “Bước: câu lỗi”, bỏ lời dặn)
    expect(re.test(norm('hàng chờ chưa có file DDK + TBXN của hồ sơ KH2959.07444.136.117 – thả file vào bảng điền rồi bấm lại'))).toBe(true);
    expect(re.test(norm('Lưu kho hồ sơ quét: hàng chờ chưa có file DDK của hồ sơ KH2959.07444.136.117'))).toBe(true);
  });

  it('thả đủ file → bỏ tạm hoãn các TB đang chờ file, đưa vào danh sách làm lại', () => {
    const f = cut('        // (08/12) TB tạm hoãn vì hàng chờ chưa có file', '        // (24/11) TB 🤖 vừa để lại vì chưa có file quét');
    const body = f.slice(f.indexOf('try {'));
    const S: any = {
      data: [{ tb: '1222' }, { tb: '1300' }, { tb: '1301' }],
      stage: {
        1222: { tn: 1, hoan: { at: 1, lyDo: 'Lưu kho hồ sơ quét: hàng chờ chưa có file DDK + TBXN của hồ sơ KH2959.07444.136.117' } },
        1300: { tn: 1, hoan: { at: 1, lyDo: 'Lỗi Lưu kho hồ sơ quét: tập tin DDK (đơn đăng ký) chưa được ký số' } },
        1301: { tn: 1, hoan: { at: 1, lyDo: 'Gắn giấy tờ: hàng chờ chưa có file TBXN của hồ sơ KH2959.07444.9.10' } },
      },
    };
    const redo: string[] = [];
    new Function('S', 'THIEU_FILE', 'norm', 'hasScanFor', 'tbPairs', 'leasedOther', 'redoSet', 'saveStage', 'log0', body)(
      S,
      /hang cho chua co file/,
      norm,
      (p: string[]) => p[0] !== '1301', // 1301 vẫn chưa đủ file
      (x: { tb: string }) => [x.tb],
      () => false,
      (id: string) => redo.push(id),
      () => {},
      () => {}
    );
    expect(S.stage[1222].hoan).toBeUndefined();
    expect(S.stage[1300].hoan).toBeTruthy();
    expect(S.stage[1301].hoan).toBeTruthy();
    expect(redo).toEqual(['1222']);
  });
});
