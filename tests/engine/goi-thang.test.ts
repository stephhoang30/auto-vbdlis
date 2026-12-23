// (23/12) chuyển tiếp hồ sơ bằng API của VBDLIS (src/engine/goi-thang.js) + chỗ nối vào máy điền (ldThang, runForward trong panel.js).
// Máy chủ giả trả đúng dạng dữ liệu đọc được trên trang thật ngày 23/12.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync('src/engine/goi-thang.js', 'utf8').replace('const NHIP_MS = 1000;', 'const NHIP_MS = 0;');
const panel = readFileSync('src/legacy/panel.js', 'utf8');
const SO = 'KH2959.07444.139.132';
const S0 = 'BNI_XA_KH2959_DK_KCG';

type Tra = Record<string, unknown> | 'timeout';
interface May {
  goi: { url: string; data: any }[];
  tra: Record<string, (d: any) => Tra>;
  ho: any;
}

function trang(doi: Partial<Record<string, (d: any) => Tra>> = {}, hoSo: Record<string, unknown> = {}) {
  const ho: any = {
    Id: 'id-1', soBienNhan: SO, processId: 'pid-1', tinhId: 24, huyenId: 218, xaId: 7444, choBoSung: false,
    quytrinh: { SchemaCode: S0 }, state: { State: 'UBNDXa', Title: '3. Lãnh đạo UBND xã' }, TacVuDaXuLy: 'TiepNhan|NhapDangKy|GiayToDinhKem', ...hoSo,
  };
  const m: May = {
    ho,
    goi: [],
    tra: {
      'DangKyAjax/GetXuLyCongViec': () => ({ success: true, data: [ho], recordsTotal: 1 }),
      'WorkflowAjax/GetActionByStateCode': () => ({ success: true, value: [{ ActionCode: 'KyDuyetHoSo', ActionName: 'Ký duyệt hồ sơ', Order: 1 }] }),
      'WorkflowAjax/GetListCommandBySchemaCode': () => ({ success: true, value: ['Chuyển tiếp', 'Chuyển lại'] }),
      'WorkflowAjax/GetNextState': () => ({ success: true, value: 'LuuTruHoSo' }),
      'WorkflowAjax/GetActivityBySchemaCode': () => ({
        success: true,
        value: [
          { State: 'PTNMT_ThamDinhHoSo', ActivityName: '2. Chuyên viên' },
          { State: 'UBNDXa', ActivityName: '3. Lãnh đạo UBND xã' },
          { State: 'LuuTruHoSo', ActivityName: '4. Chuyên viên hoàn tất hồ sơ' },
          { State: 'TraKetQua', ActivityName: '5. Trả kết quả' },
        ],
      }),
      'DangKyAjax/GetUserInOuHasPermissionOnActivity': () => ({ success: true, value: [{ UserName: 'bgi.cv_a', FullName: 'Chuyên Viên A' }, { UserName: 'bgi.cv_ab', FullName: 'B' }] }),
      'DangKyAjax/UpdateTacVuDaXuLy': (d) => {
        ho.TacVuDaXuLy += '|' + d.actionCode;
        return { success: true, value: ho.TacVuDaXuLy.split('|') };
      },
      'WorkflowAjax/executeCommand': () => ({ success: true, value: true }),
      ...(doi as Record<string, (d: any) => Tra>),
    },
  };
  const $ = Object.assign(() => ({ val: () => 'ma-trang' }), {
    ajax: (o: any) => {
      const url = String(o.url).replace('/dc/', '');
      const data = typeof o.data === 'string' ? JSON.parse(o.data) : o.data;
      m.goi.push({ url, data });
      const r = m.tra[url](data);
      return { then: (ok: (d: unknown) => void, hong: (x: unknown, st: string) => void) => (r === 'timeout' ? hong({ status: 0 }, 'timeout') : ok(r)) };
    },
  });
  const window: any = { jQuery: $, GLOBAL: { linkRoot: '/dc/' } };
  new Function('window', src)(window);
  return { m, run: (v: string, a: any) => window.__vdnGT.run(v, a) as Promise<any>, dem: (u: string) => m.goi.filter((x) => x.url.endsWith(u)).length };
}
const LD = { so: 'KH 2959.07444.139.132', tai: 'UBNDXa', buoc: 'chuyen vien hoan tat', acc: 'BGI.cv_a ', tacVu: ['^kyduyet'], tich: true };

describe('gọi thẳng API: chuẩn bị', () => {
  it('đúng hồ sơ, đúng bước, đúng người: giữ lệnh lại, chưa ghi gì lên VBDLIS', async () => {
    const t = trang();
    const g = await t.run('chuanBi', LD);
    expect(g).toMatchObject({ ok: true, acc: 'bgi.cv_a', buocTen: '4. Chuyên viên hoàn tất hồ sơ' });
    expect(t.dem('UpdateTacVuDaXuLy') + t.dem('executeCommand')).toBe(0);
    expect(t.m.goi[0].data.query).toBe(SO);
  });

  it.each([
    ['bước nhận khác', { 'WorkflowAjax/GetNextState': () => ({ success: true, value: 'TraKetQua' }) }, {}, /bước nhận/],
    ['không có người nhận', { 'DangKyAjax/GetUserInOuHasPermissionOnActivity': () => ({ success: true, value: [{ UserName: 'bgi.cv_ab' }] }) }, {}, /tài khoản/],
    ['bước có thêm tác vụ lạ', { 'WorkflowAjax/GetActionByStateCode': () => ({ success: true, value: [{ ActionCode: 'KyDuyetHoSo' }, { ActionCode: 'KySo' }] }) }, {}, /tác vụ khác/],
    ['chỉ có lệnh Chuyển lại', { 'WorkflowAjax/GetListCommandBySchemaCode': () => ({ success: true, value: ['Chuyển lại'] }) }, {}, /Chuyển tiếp/],
    ['đang chờ bổ sung', {}, { choBoSung: true }, /chờ bổ sung/],
    ['số biên nhận gần giống', {}, { soBienNhan: 'KH2959.07444.139.13' }, /không tìm được/],
  ])('%s: không chuẩn bị lệnh, để bấm giao diện', async (_ten, doi, ho, why) => {
    const t = trang(doi as any, ho);
    const g = await t.run('chuanBi', LD);
    expect(g).toMatchObject({ ok: false, loai: 'khac' });
    expect(g.why).toMatch(why);
    expect(t.dem('executeCommand')).toBe(0);
  });

  it('hồ sơ đã sang bước khác: báo rời bước kèm tên bước', async () => {
    const t = trang({}, { state: { State: 'LuuTruHoSo', Title: '4. Chuyên viên hoàn tất hồ sơ' } });
    expect(await t.run('chuanBi', LD)).toMatchObject({ ok: false, loai: 'roi', buocTen: '4. Chuyên viên hoàn tất hồ sơ' });
  });

  it('Chuyên viên: tác vụ chưa tích đủ thì không tự tích', async () => {
    const t = trang({}, { TacVuDaXuLy: 'TiepNhan' });
    expect(await t.run('chuanBi', { ...LD, tich: false })).toMatchObject({ ok: false, loai: 'khac' });
  });

  it('danh mục dùng lại cho hồ sơ sau, trạng thái hồ sơ thì luôn hỏi lại', async () => {
    const t = trang();
    await t.run('chuanBi', LD);
    await t.run('chuanBi', LD);
    expect(t.dem('GetActionByStateCode')).toBe(1);
    expect(t.dem('GetActivityBySchemaCode')).toBe(1);
    expect(t.dem('GetUserInOuHasPermissionOnActivity')).toBe(1);
    expect(t.dem('GetXuLyCongViec')).toBe(2);
    expect(t.dem('GetNextState')).toBe(2);
  });
});

describe('gọi thẳng API: thực thi', () => {
  it('tích tác vụ rồi gửi đúng gói lệnh như trang', async () => {
    const t = trang();
    const g = await t.run('chuanBi', LD);
    expect(await t.run('thucThi', { ma: g.ma })).toMatchObject({ ok: true, daGui: true });
    const w = t.m.goi.slice(-2);
    expect(w[0]).toEqual({ url: 'DangKyAjax/UpdateTacVuDaXuLy', data: { hoSoTiepNhanId: 'id-1', actionCode: 'KyDuyetHoSo', daXuLy: true } });
    expect(w[1]).toEqual({
      url: 'WorkflowAjax/executeCommand',
      data: { schemaCode: S0, processId: 'pid-1', commandName: 'Chuyển tiếp', hoSoTiepNhanId: 'id-1', userName: 'bgi.cv_a', moveToState: null, ghiChuChuyenViec: '' },
    });
  });

  it('một lệnh chỉ gửi được một lần', async () => {
    const t = trang();
    const g = await t.run('chuanBi', LD);
    await t.run('thucThi', { ma: g.ma });
    expect(await t.run('thucThi', { ma: g.ma })).toMatchObject({ ok: false, daGui: false });
    expect(t.dem('executeCommand')).toBe(1);
  });

  it.each([
    ['mất mạng lúc gửi', 'timeout', true, 'mang'],
    ['VBDLIS báo lỗi', { success: false, error: 'Không có quyền' }, true, 'may'],
    ['VBDLIS trả value rỗng', { success: true, value: null }, true, 'may'],
    ['đòi xác thực', { success: false, captchaRequired: true, functionId: 'x' }, false, 'captcha'],
    ['mã trang cũ', { success: false, Error: 'Invalid Token' }, false, 'token'],
  ])('%s: daGui đúng để máy điền không gửi lại nhầm', async (_ten, tra, daGui, loai) => {
    const t = trang({ 'WorkflowAjax/executeCommand': () => tra as Tra });
    const g = await t.run('chuanBi', LD);
    expect(await t.run('thucThi', { ma: g.ma })).toMatchObject({ ok: false, daGui, loai });
    expect(t.dem('executeCommand')).toBe(1);
  });

  it('không tích được tác vụ thì chưa gửi lệnh chuyển', async () => {
    const t = trang({ 'DangKyAjax/UpdateTacVuDaXuLy': () => ({ success: true, value: ['TiepNhan'] }) });
    const g = await t.run('chuanBi', LD);
    expect(await t.run('thucThi', { ma: g.ma })).toMatchObject({ ok: false, daGui: false });
    expect(t.dem('executeCommand')).toBe(0);
  });

  it('không hiện và không giải hộp xác thực của VBDLIS', () => {
    expect(src).not.toMatch(/enableRecaptcha|sliderCaptcha|SliderCaptcha|antibot_captcha|vbd-ajax-recaptcha/);
  });
});

// ---------- vai trò Lãnh đạo trong máy điền ----------
function cut(start: string, end: string) {
  const a = panel.indexOf(start);
  const b = panel.indexOf(end, a + start.length);
  if (a < 0 || b < a) throw new Error(`không thấy ${start.trim()} trong panel.js`);
  return panel.slice(a, b);
}
function mayLd(tra: (viec: string, a: any) => any) {
  const S: any = { ld: { items: {}, cur: null }, opts: {}, stopReq: false };
  const nhat: string[] = [];
  const lan: string[] = [];
  let nghi = false;
  const f = new Function(
    'S', 'gtGoi', 'gtDuoc', 'gtLoi', 'ldSet', 'ldOk', 'ldSave', 'step', 'stopIf', 'ldPre', 'GT_TAI', 'GT_TACVU', 'gtRe', 'ldBuocN', 'LD_STEP', 'norm',
    `let title = '', cur = null; const ldPager = () => null, gtMuc = () => 0;\n${cut('    const ldThang = async (cands) => {', '    // Danh sách hồ sơ thụ lý: hồ sơ đầu tiên')}\nreturn ldThang;`
  );
  const ldThang = f(
    S,
    async (v: string, a: any) => (lan.push(v), tra(v, a)),
    () => !nghi,
    (r: any) => (nghi = nghi || ['captcha', 'mang', 'token', 'trang'].includes(r.loai)) && ['captcha', 'mang', 'token', 'trang'].includes(r.loai),
    (k: string, p: any) => (S.ld.items[k] = { ...(S.ld.items[k] || {}), ...p }),
    (k: string) => (S.ld.items[k] = { ...(S.ld.items[k] || {}), st: 'ok' }),
    () => {},
    (t: string) => ({ ok: (m: string) => nhat.push('✓ ' + t + m), skip: (m: string) => nhat.push('• ' + t + m) }),
    () => {},
    () => 'bgi.cv_a',
    { kd: 'UBNDXa' },
    { kd: ['^kyduyet'] },
    (s: string) => s,
    () => 'chuyen vien hoan tat',
    /lanh dao/,
    (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
  ) as (c: any[]) => Promise<any>;
  return { S, ldThang, lan, nhat };
}
const HS = ['A', 'B', 'C'].map((k) => ({ key: k, so: k, step: '3. lanh dao', tr: {} }));
const OK = (v: string, a: any) => (v === 'chuanBi' ? { ok: true, ma: a.so, acc: 'bgi.cv_a', buocTen: '4' } : { ok: true, daGui: true });

describe('Lãnh đạo: làm liền các hồ sơ trên trang', () => {
  it('ký đủ 3 hồ sơ trong một lượt', async () => {
    const m = mayLd(OK);
    expect(await m.ldThang(HS)).toBe('het');
    expect(HS.map((h) => m.S.ld.items[h.key].st)).toEqual(['ok', 'ok', 'ok']);
  });

  it('một hồ sơ không gọi thẳng được: bỏ qua nó, vẫn làm các hồ sơ khác, không ghi là xong', async () => {
    const m = mayLd((v, a) => (v === 'chuanBi' && a.so === 'A' ? { ok: false, loai: 'khac', why: 'lạ' } : OK(v, a)));
    expect(await m.ldThang(HS)).toBe('het');
    expect(m.S.ld.items.A.st).toBe('cho');
    expect(m.S.ld.items.C.st).toBe('ok');
  });

  it('chưa xong hồ sơ nào: trả về hồ sơ đầu để bấm giao diện', async () => {
    const m = mayLd(() => ({ ok: false, loai: 'khac', why: 'lạ' }));
    expect(await m.ldThang(HS)).toBe(HS[0]);
  });

  it('VBDLIS đòi xác thực: thôi gọi ngay, không thử hồ sơ sau', async () => {
    const m = mayLd(() => ({ ok: false, loai: 'captcha', why: 'đòi xác thực' }));
    expect(await m.ldThang(HS)).toBe(HS[0]);
    expect(m.lan).toEqual(['chuanBi']);
  });

  it('đã gửi mà không rõ kết quả: giữ dấu “đã bấm Thực thi”, dừng để tải lại trang', async () => {
    const m = mayLd((v, a) => (v === 'thucThi' ? { ok: false, daGui: true, loai: 'mang', why: 'mất mạng' } : OK(v, a)));
    expect(await m.ldThang(HS)).toBe('dung');
    expect(m.S.ld.items.A).toMatchObject({ st: 'lam' });
    expect(m.lan).toEqual(['chuanBi', 'thucThi']);
  });

  it('rời bước: chỉ ghi xong khi bước mới không còn là lãnh đạo', async () => {
    const roi = (ten: string) => mayLd((v, a) => (v === 'chuanBi' && a.so === 'A' ? { ok: false, loai: 'roi', why: 'x', buocTen: ten } : { ok: false, loai: 'khac', why: 'lạ' }));
    const a = roi('4. Chuyên viên hoàn tất hồ sơ');
    await a.ldThang(HS);
    expect(a.S.ld.items.A.st).toBe('ok');
    const b = roi('3. Lãnh đạo phường');
    await b.ldThang(HS);
    expect(b.S.ld.items.A.st).toBe('cho');
  });
});

describe('Chuyên viên: nối vào runForward', () => {
  const rf = cut('    const runForward = async (q) => {', '    // sau khi bấm Thực thi: cửa sổ chọn người đóng');
  it('chỉ gọi thẳng sau khi đã kiểm tài khoản và tích đủ, trước nút Chuyển tiếp', () => {
    const i = rf.indexOf('if (gtDuoc()) {');
    expect(i).toBeGreaterThan(rf.indexOf('checkMe(F.k, acc);'));
    expect(i).toBeGreaterThan(rf.indexOf('còn tác vụ chưa tích “Đã xử lý”'));
    expect(i).toBeLessThan(rf.indexOf("cur = step('Bấm “Chuyển tiếp”')"));
  });
  it('ghi dấu đang chuyển trước khi gửi; đã gửi mà lỗi thì dừng hỏi, không rơi xuống bấm giao diện', () => {
    const dau = rf.indexOf('await setFwd(tb.tb, F.k);');
    const gui = rf.indexOf("gtGoi('thucThi'");
    const giu = rf.indexOf('if (r.daGui) {');
    expect(dau).toBeGreaterThan(0);
    expect(gui).toBeGreaterThan(dau);
    expect(rf.slice(giu, rf.indexOf("await setMark(tb.tb, 'fwd', null);", giu))).toMatch(/throw ask\(/);
  });
});
