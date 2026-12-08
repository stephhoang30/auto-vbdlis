// Hộp “THÔNG BÁO” trống của VBDLIS (06/12, TB 1205 + 1246): luật BLANK_DLG trong panel.js chỉ khớp hộp không có chữ nội dung.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');
const npLib = readFileSync(new URL('../../src/legacy/np-lib.js', import.meta.url), 'utf8');

const line = /const BLANK_DLG = (\{.*\});/.exec(panel);
if (!line) throw new Error('không thấy BLANK_DLG trong panel.js');
const rule = new Function(`return ${line[1]}`)() as { re: string; btn: string[]; sole: boolean };
const re = new RegExp(rule.re);

// như norm của filler.js: bỏ dấu, chữ thường, gộp khoảng trắng
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[*:：?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('hộp Thông báo trống', () => {
  it('khớp hộp chỉ có tiêu đề và một nút (chữ dính liền, có dấu ×)', () => {
    for (const t of ['Thông báoĐồng ý', '× Thông báo  Đồng ý', 'THÔNG BÁO ĐỒNG Ý', 'Thông báo OK'])
      expect(re.test(norm(t)), t).toBe(true);
  });
  it('không khớp hộp có chữ nội dung hay hộp hỏi', () => {
    for (const t of [
      'Thông báo Thửa đất đã tồn tại Đồng ý',
      'Thông báo Lưu hồ sơ thành công Đồng ý',
      'Xác nhận Bạn có thật sự muốn thêm mới hồ sơ hay không? Đồng ý Không',
      'Thông báo Đồng ý Không',
    ])
      expect(re.test(norm(t)), t).toBe(false);
  });
  it('chỉ bấm khi hộp có đúng một nút', () => {
    expect(rule.sole).toBe(true);
  });
  it('nằm trong bộ trả lời hộp của Tự động hết', () => {
    expect(/const AUTO_DIALOGS = \[[^\]]*BLANK_DLG,?\s*\]/s.test(panel)).toBe(true);
  });
  it('bước Hộ gia đình của np-lib bấm lại khi cửa sổ không mở', () => {
    // (08/12) vòng mở cửa sổ nay nằm trong openHgd (dùng lại khi phải đóng – mở lại vì danh sách chưa tải)
    expect(npLib).toMatch(/for \(let k = 0; k < 3 && !m; k\+\+\)/);
  });
});

describe('danh sách tổ dân phố chưa tải (TB 1254)', () => {
  it('sel2Search không tìm / không bấm “Thêm tổ dân phố” khi danh sách chưa tải', () => {
    expect(npLib).toMatch(/async function sel2Search\(el, text, log\) \{\s*must\(el, 'dropdown tìm kiếm'\);\s*if \(el\.name === 'toDanPhoId' && \(!\(await tdpReady\(el\)\)[^\n]*throw new Error\(TDP_NOT_LOADED/);
  });
  it('Hộ gia đình: danh sách chưa tải thì đóng cửa sổ (không lưu) trước khi báo lỗi', () => {
    // (08/12) đóng – mở lại tối đa 3 lần (tests/engine/hop-thua-mo-lai.test.ts); lần cuối đóng rồi mới báo
    expect(npLib).toMatch(/throw listsErr\(miss, 'Hộ gia đình', await closeNoSave\(hm\)\)/);
    expect(npLib).toMatch(/TDP_NOT_LOADED : `Danh sách/);
  });
  it('bộ nhớ danh mục rỗng (0 tổ dân phố) thì không tìm, xóa bộ nhớ cho trang nạp lại, mỗi 2 phút một lần', () => {
    expect(npLib).toMatch(/if \(el\.name === 'toDanPhoId' && \(!\(await tdpReady\(el\)\) \|\| dmTdpN\(\) === 0\)\) throw new Error\(TDP_NOT_LOADED \+ dmFix\(\)\);/);
    const fix = /function dmFix\(\) \{[\s\S]*?\n  \}/.exec(npLib)![0];
    expect(fix).toMatch(/if \(dmTdpN\(\) !== 0\) return '';/);
    expect(fix).toMatch(/Date\.now\(\) - last < DM_FIX_MS/);
    expect(npLib).toMatch(/const DM_FIX_MS = 2 \* 60 \* 1000;/);
    expect(fix).toMatch(/localStorage\.removeItem\('VBDLISDB'\)/);
    expect(fix).toMatch(/indexedDB\.deleteDatabase\('VBDLISDB'\)/);
    expect(npLib).toMatch(/if \(k >= LISTS_TRY \|\| dmTdpN\(\) === 0 \|\| resumed\) throw listsErr/);
    expect(/const listsErr = [\s\S]*?dmFix\(\)\s*\);/.test(npLib)).toBe(true);
  });
  it('tên đã có trong danh mục của phường/xã thì không bấm “Thêm tổ dân phố”', () => {
    expect(npLib).toMatch(/const known = el\.name === 'toDanPhoId' && dmHasTdp\(xaIdOf\(el\), core, T\);/);
    expect(npLib).toMatch(/sel2UI\(el, pick, text, \{ addRe: known \? null : addRe,/);
    // chạy thử dmHasTdp với danh mục giả
    const src = /const dmHasTdp = (\([^\n]+);/.exec(npLib)![1];
    const core = (x: string) => x.normalize('NFC').toLowerCase().replace(/^(thôn|tổ dân phố|tdp|tổ|xóm|khu phố|khu|làng|ấp|bản)\s+/, '').trim();
    const dm = { toDanPhos: [{ xaId: 7444, tenToDanPho: 'Thôn Đồng Dinh' }, { xaId: 7339, tenToDanPho: 'Thôn Cương Sơn' }] };
    const has = new Function('dmVal', `return ${src}`)(() => dm);
    expect(has('7444', core, core('Đồng Dinh'))).toBe(true);
    expect(has('7444', core, core('Cương Sơn'))).toBe(false);
    expect(has('', core, core('Đồng Dinh'))).toBe(false);
  });
  it('máy điền xóa bộ nhớ danh mục xong thì 🤖 tải lại trang', () => {
    const dmRe = new Function(`return ${/const DM_RELOAD = (\/.*\/);/.exec(panel)![1]}`)() as RegExp;
    const fixed = /const DM_FIXED = '([^']+)'/.exec(npLib)![1];
    const tdp = /const TDP_NOT_LOADED = '([^']+)'/.exec(npLib)![1];
    expect(dmRe.test(norm('Thêm Hộ gia đình / Chủ hộ: ' + tdp + ' – ' + fixed))).toBe(true);
    expect(dmRe.test(norm(tdp))).toBe(false);
    expect(panel).toMatch(/if \(failMsg && fromAuto && AUTO\(\) && DM_RELOAD\.test\(norm\(failMsg\)\) && userQuiet\(5000\)\) \{[\s\S]{0,300}location\.reload\(\)/);
  });
  it('lỗi này là lỗi chung của VBDLIS: 🤖 chạy lại, không tạm hoãn TB', () => {
    const m = /const NS_GLOBAL = (\/.*\/);/.exec(panel);
    const re = new Function(`return ${m![1]}`)() as RegExp;
    const msg = /const TDP_NOT_LOADED = '([^']+)'/.exec(npLib)![1];
    expect(re.test(norm('Thêm Hộ gia đình / Chủ hộ: ' + msg))).toBe(true);
    expect(re.test(norm('trang chưa nạp danh sách quy trình (VBDLIS lỗi) – 🤖 tải lại trang'))).toBe(true);
  });
});

// Lấy riêng hàm nextTodo của panel.js, chạy với dữ liệu giả
function loadNextTodo(S: any, recv: string) {
  const a = panel.indexOf('  function nextTodo(noWrap, fromIdx) {');
  const b = panel.indexOf('\n  }\n', a);
  if (a < 0 || b < a) throw new Error('không thấy nextTodo trong panel.js');
  const body = panel.slice(a, b + 4) + '\nreturn nextTodo;';
  const stageOf = (tb: any) => {
    const s = tb && S.stage[String(tb.tb)];
    return s && s.xong ? 'xong' : s && s.hoan ? 'hoan' : s && (s.tn || s.don) ? 'tn' : 'chua';
  };
  return new Function('S', 'recvTB', 'stageOf', 'AUTO', 'leasedOther', body)(S, () => S.data.find((x: any) => x.tb === recv), stageOf, () => true, (id: any) => (S.other || []).includes(String(id)));
}

describe('bỏ tạm hoãn không sót TB', () => {
  const data = ['1204', '1205', '1246', '1252', '1253'].map((tb) => ({ tb }));
  it('Tự động không quay lại TB phía trước con trỏ khi không có TB bỏ hoãn', () => {
    const S = { data, stage: { '1204': { xong: 1 }, '1246': { tn: 1 }, '1252': { tn: 1 }, '1253': { tn: 1 } }, autoHold: new Map(), redo: [] };
    expect(loadNextTodo(S, '1253')(true)).toBeNull();
  });
  it('hết TB phía sau thì quay lại tiếp nhận TB vừa bỏ hoãn', () => {
    const S = { data, stage: { '1204': { xong: 1 }, '1246': { tn: 1 }, '1252': { tn: 1 }, '1253': { tn: 1 } }, autoHold: new Map(), redo: ['1205'] };
    expect(loadNextTodo(S, '1253')(true)).toEqual({ tb: '1205' });
  });
  it('TB bỏ hoãn đang bị 🤖 giữ chờ thì chưa lấy', () => {
    const S = { data, stage: { '1204': { xong: 1 }, '1246': { tn: 1 }, '1252': { tn: 1 }, '1253': { tn: 1 } }, autoHold: new Map([['1205', {}]]), redo: ['1205'] };
    expect(loadNextTodo(S, '1253')(true)).toBeNull();
  });
  it('nhiều tab: TB tab khác đang giữ thì bỏ qua, lấy TB sau', () => {
    const S = { data, stage: { '1204': { xong: 1 } }, autoHold: new Map(), redo: [], other: ['1205', '1246'] };
    expect(loadNextTodo(S, '1204')(true)).toEqual({ tb: '1252' });
  });
  it('cửa sổ Thêm hiện chậm: cả bước đơn lẫn bước tiếp nhận chờ tới 75 giây, hộp trống thì bấm Thêm lại', () => {
    expect(panel).toMatch(/const waitLateWin = async \(isWin, reopen\) => \{[\s\S]{0,200}k < 75/);
    expect(panel.match(/await waitLateWin\(/g)?.length).toBe(2);
  });
  it('nút Bỏ tạm hoãn đưa TB chưa chuyển lãnh đạo vào danh sách làm lại', () => {
    expect(panel).toMatch(/delete s0\.hoan;[\s\S]{0,400}if \(!s0\.ld\) redoSet\(id, true\);/);
  });
});
