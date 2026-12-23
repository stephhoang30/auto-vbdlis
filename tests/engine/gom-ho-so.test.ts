// (23/12) gom tối đa 20 hồ sơ vào một lệnh chuyển: src/engine/goi-thang.js thật + phần gom thật trong panel.js, chạy với máy chủ giả có nhiều hồ sơ.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';

const src = readFileSync('src/engine/goi-thang.js', 'utf8').replace('const NHIP_MS = 1000;', 'const NHIP_MS = 0;');
const panel = readFileSync('src/legacy/panel.js', 'utf8');
function cut(start: string, end: string) {
  const a = panel.indexOf(start);
  const b = panel.indexOf(end, a + start.length);
  if (a < 0 || b < a) throw new Error(`không thấy ${start.trim()} trong panel.js`);
  return panel.slice(a, b);
}
const bo = (s: string) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const S0 = 'BNI_XA_KH2959_DK_KCG';
const TEN: Record<string, string> = { PTNMT_ThamDinhHoSo: '2. Chuyên viên', UBNDXa: '3. Lãnh đạo UBND xã', LuuTruHoSo: '4. Chuyên viên hoàn tất hồ sơ' };
const SAU: Record<string, string> = { PTNMT_ThamDinhHoSo: 'UBNDXa', UBNDXa: 'LuuTruHoSo' };
const TACVU: Record<string, string[]> = { PTNMT_ThamDinhHoSo: ['NhapDangKy', 'GiayToDinhKem'], UBNDXa: ['KyDuyetHoSo'] };
const soThu = (i: number) => `KH2959.07444.139.${100 + i}`;

/** máy chủ giả: n hồ sơ ở bước st; cham = đổi cách trả lời của lệnh gom */
function may(n: number, st: string, tich: string) {
  const ho: any[] = Array.from({ length: n }, (_, i) => ({
    Id: `id-${i}`, soBienNhan: soThu(i), processId: `p-${i}`, tinhId: 24, xaId: 7444, choBoSung: false, quytrinh: { SchemaCode: S0 }, st, TacVuDaXuLy: tich,
  }));
  const m: any = { ho, goi: [] as { url: string; data: any }[], doi: {} as Record<string, (d: any) => any> };
  const dong = (h: any) => ({ ...h, state: { State: h.st, Title: TEN[h.st] || h.st } });
  const chuyen = (h: any) => (h.st = SAU[h.st]);
  const goc: Record<string, (d: any) => any> = {
    'DangKyAjax/GetXuLyCongViec': (d) => {
      const l = ho.filter((h) => !d.query || h.soBienNhan === d.query);
      return { success: true, recordsTotal: l.length, data: l.slice(d.start, d.start + d.length).map(dong) };
    },
    'WorkflowAjax/GetActionByStateCode': (d) => ({ success: true, value: (TACVU[d.stateCode] || []).map((ActionCode) => ({ ActionCode })) }),
    'WorkflowAjax/GetListCommandBySchemaCode': () => ({ success: true, value: ['Chuyển tiếp', 'Chuyển lại'] }),
    'WorkflowAjax/GetNextState': (d) => ({ success: true, value: SAU[ho.find((h) => h.processId === d.processId).st] }),
    'WorkflowAjax/GetActivityBySchemaCode': () => ({ success: true, value: Object.entries(TEN).map(([State, ActivityName]) => ({ State, ActivityName })) }),
    'DangKyAjax/GetUserInOuHasPermissionOnActivity': () => ({ success: true, value: [{ UserName: 'bgi.cv_a', FullName: 'A' }, { UserName: 'bgi.ld_b', FullName: 'B' }] }),
    'DangKyAjax/UpdateTacVuDaXuLy': (d) => {
      const h = ho.find((x) => x.Id === d.hoSoTiepNhanId);
      h.TacVuDaXuLy += '|' + d.actionCode;
      return { success: true, value: h.TacVuDaXuLy.split('|') };
    },
    'WorkflowAjax/ChuyenHoSoHangLoat': (d) => {
      const l = d.hoSoTiepNhanIds.map((id: string) => ho.find((h) => h.Id === id));
      l.forEach(chuyen);
      return { success: true, value: l.map((h: any) => `x|${h.soBienNhan}|true|`) };
    },
    'WorkflowAjax/executeCommand': (d) => (chuyen(ho.find((h) => h.Id === d.hoSoTiepNhanId)), { success: true, value: true }),
  };
  const $ = Object.assign(() => ({ val: () => 'ma' }), {
    ajax: (o: any) => {
      const url = String(o.url).replace('/dc/', '');
      const data = typeof o.data === 'string' ? JSON.parse(o.data) : o.data;
      m.goi.push({ url, data });
      const r = (m.doi[url] || goc[url])(data);
      return { then: (ok: any, hong: any) => (r === 'timeout' ? hong({ status: 0 }, 'timeout') : ok(r)) };
    },
  });
  const window: any = { jQuery: $, GLOBAL: { linkRoot: '/dc/' } };
  new Function('window', src)(window);
  m.goc = goc;
  m.run = window.__vdnGT.run;
  m.dem = (u: string) => m.goi.filter((x: any) => x.url.endsWith(u)).length;
  m.lo = () => m.goi.filter((x: any) => x.url.endsWith('ChuyenHoSoHangLoat')).map((x: any) => x.data.hoSoTiepNhanIds.length);
  return m;
}
const LD = { tai: 'UBNDXa', buoc: 'chuyen vien hoan tat', acc: 'bgi.cv_a', tacVu: ['^kyduyet'], tich: true };

describe('lệnh gom trong trang', () => {
  it('đọc danh sách một lần, hỏi danh mục một lần, tích từng hồ sơ, gửi đúng một lệnh như trang', async () => {
    const m = may(20, 'UBNDXa', 'TiepNhan');
    const so = m.ho.map((h: any) => h.soBienNhan);
    const g = await m.run('chuanBiLo', { ...LD, so });
    expect(g).toMatchObject({ ok: true, acc: 'bgi.cv_a', roi: [], rieng: [] });
    expect(g.ho).toHaveLength(20);
    expect(m.dem('UpdateTacVuDaXuLy') + m.dem('ChuyenHoSoHangLoat')).toBe(0);
    for (const s of so) expect(await m.run('tichLo', { ma: g.ma, so: s })).toEqual({ ok: true });
    const k = await m.run('thucThiLo', { ma: g.ma });
    expect(k).toMatchObject({ ok: true, daGui: true });
    expect(k.kq.every((x: any) => x.kq === 'ok')).toBe(true);
    expect(m.goi).toHaveLength(27); // 1 danh sách + 5 lượt chung + 20 lượt tích + 1 lệnh
    expect(m.goi.at(-1)).toEqual({
      url: 'WorkflowAjax/ChuyenHoSoHangLoat',
      data: { hoSoTiepNhanIds: m.ho.map((h: any) => h.Id), commandName: 'Chuyển tiếp', nguoiTiepNhanMoi: 'bgi.cv_a', ghiChuChuyenViec: '', moveToState: null },
    });
  });

  it('không bao giờ quá 20 hồ sơ một lệnh', async () => {
    const m = may(30, 'UBNDXa', 'KyDuyetHoSo');
    const g = await m.run('chuanBiLo', { ...LD, so: m.ho.map((h: any) => h.soBienNhan) });
    expect(g.ho).toHaveLength(20);
  });

  it('chưa tích đủ thì không gửi; một lệnh chỉ gửi được một lần', async () => {
    const m = may(3, 'UBNDXa', '');
    const so = m.ho.map((h: any) => h.soBienNhan);
    let g = await m.run('chuanBiLo', { ...LD, so });
    expect(await m.run('thucThiLo', { ma: g.ma })).toMatchObject({ ok: false, daGui: false });
    m.ho.forEach((h: any) => (h.TacVuDaXuLy = 'KyDuyetHoSo'));
    g = await m.run('chuanBiLo', { ...LD, so });
    await m.run('thucThiLo', { ma: g.ma });
    expect(await m.run('thucThiLo', { ma: g.ma })).toMatchObject({ ok: false, daGui: false });
    expect(m.dem('ChuyenHoSoHangLoat')).toBe(1);
  });

  it('hồ sơ lạ để riêng, hồ sơ đã sang bước khác báo riêng, các hồ sơ còn lại vẫn gom', async () => {
    const m = may(6, 'UBNDXa', 'KyDuyetHoSo');
    m.ho[0].choBoSung = true;
    m.ho[1].st = 'LuuTruHoSo';
    m.ho[2].quytrinh = { SchemaCode: 'QT_KHAC' };
    const g = await m.run('chuanBiLo', { ...LD, so: m.ho.map((h: any) => h.soBienNhan) });
    expect(g.ho.map((x: any) => x.so)).toEqual([soThu(3), soThu(4), soThu(5)]);
    expect(g.roi.map((x: any) => x.so)).toEqual([soThu(1)]);
    expect(g.rieng.map((x: any) => x.so)).toEqual([soThu(0), soThu(2)]);
  });

  it('Chuyên viên: hồ sơ chưa tích đủ tác vụ thì không gom, không tự tích', async () => {
    const m = may(3, 'PTNMT_ThamDinhHoSo', 'NhapDangKy|GiayToDinhKem');
    m.ho[0].TacVuDaXuLy = 'NhapDangKy';
    const g = await m.run('chuanBiLo', { tai: 'PTNMT_ThamDinhHoSo', buoc: 'lanh dao', acc: 'bgi.ld_b', tacVu: ['^nhapdangky$', '^giaytodinhkem$'], tich: false, so: m.ho.map((h: any) => h.soBienNhan) });
    expect(g.ho).toHaveLength(2);
    expect(g.rieng.map((x: any) => x.so)).toEqual([soThu(0)]);
  });

  it.each([
    ['mất mạng lúc gửi', 'timeout', true, 'mang'],
    ['không có kết quả từng hồ sơ', { success: true, value: true }, true, 'may'],
    ['đòi xác thực', { success: false, captchaRequired: true }, false, 'captcha'],
    ['mã trang cũ', { success: false, Error: 'Invalid Token' }, false, 'token'],
  ])('%s: daGui đúng', async (_t, tra, daGui, loai) => {
    const m = may(2, 'UBNDXa', 'KyDuyetHoSo');
    m.doi['WorkflowAjax/ChuyenHoSoHangLoat'] = () => tra;
    const g = await m.run('chuanBiLo', { ...LD, so: m.ho.map((h: any) => h.soBienNhan) });
    expect(await m.run('thucThiLo', { ma: g.ma })).toMatchObject({ ok: false, daGui, loai });
  });
});

// ---------- phần gom trong máy điền ----------
const NGHI = ['captcha', 'mang', 'token', 'trang'];
function dien(m: any, vai: 'ld' | 'cv', soTb = 0) {
  const kho: Record<string, string> = {};
  const S: any = { ld: { items: {}, cur: null }, stage: {}, opts: { goiThang: true }, data: [], tabId: 7, redo: [], stopReq: false, sweepPause: false };
  const nhat: string[] = [];
  const kv: any = { nghi: false, het: false, muc: () => JSON.parse(kho['vbdlis-ln-dien-nhanh-gt-muc'] || '{}')[vai] ?? 0 };
  for (let i = 0; i < soTb; i++) {
    S.data.push({ tb: String(i), soBienNhan: soThu(i) });
    S.stage[String(i)] = { tn: 1, cv: 1, don: 1, gom: { at: Date.now() - 1000 + i, so: soThu(i), tab: 7 } };
  }
  const co: any = {
    S,
    sessionStorage: { getItem: (k: string) => kho[k] ?? null, setItem: (k: string, v: string) => (kho[k] = String(v)) },
    gtGoi: async (v: string, a: any) => {
      const r = await m.run(v, a);
      return { ...r, daGui: r.daGui === undefined ? /^thucThi/.test(v) : r.daGui };
    },
    gtDuoc: () => !kv.nghi,
    gtLoi: (r: any) => (NGHI.includes(r.loai) ? (kv.nghi = true) : false),
    gtMauThem: () => false,
    recvNext: () => (kv.het ? null : { tb: 'x' }),
    setMark: async (id: string, k: string, v: any) => {
      S.stage[id] = { ...S.stage[id] };
      if (v == null) delete S.stage[id][k];
      else S.stage[id][k] = v;
    },
    setFwd: async (id: string, k: string) => (S.stage[id] = { ...S.stage[id], fwd: { k, at: Date.now() } }),
    markStage: (id: string, st: string, by: string, x: any) => {
      const s = (S.stage[id] = { ...S.stage[id] });
      delete s.gom;
      if (st === 'hoan') s.hoan = x;
      else {
        s[st] = Date.now();
        s[st + 'By'] = by;
        delete s.fwd;
      }
    },
    redoSet: (id: string, on: boolean) => (S.redo = on ? [...S.redo, id] : S.redo.filter((x: string) => x !== id)),
    ldSet: (k: string, p: any) => (S.ld.items[k] = { ...(S.ld.items[k] || {}), ...p }),
    ldOk: (k: string) => (S.ld.items[k] = { ...(S.ld.items[k] || {}), st: 'ok', fwdAt: 0 }),
    ldSave: () => {},
    ldPre: () => 'bgi.cv_a',
    ldPager: () => ({ next: {} }),
    ldBuocN: () => 'chuyen vien hoan tat',
    gtRe: (s: string) => s,
    ldCand: (r: any) => /lanh dao/.test(r.step) && !r.dup && ![ 'ok', 'lam', 'bo' ].includes((S.ld.items[r.key] || {}).st),
    soKey: (s: string) => s,
    LD_STEP: /lanh dao/,
    norm: bo,
    GT_TAI: { kd: 'UBNDXa', cv: 'PTNMT_ThamDinhHoSo' },
    GT_BUOC: { ld: 'lanh dao' },
    GT_TACVU: { kd: ['^kyduyet'], cv: ['^nhapdangky$', '^giaytodinhkem$'] },
    accOf: () => 'bgi.ld_b',
    noAccMsg: () => '',
    ask: (x: string) => new Error(x),
    needYou: () => {},
    setEvt: () => {},
    stageChain: Promise.resolve(),
    sleep: async () => {},
    stopIf: () => {
      if (S.stopReq) throw new Error('Đã dừng theo yêu cầu');
    },
    step: (t: string) => ({ ok: (x = '') => nhat.push(`✓ ${t} ${x}`), bad: (x = '') => nhat.push(`✗ ${t} ${x}`), skip: (x = '') => nhat.push(`• ${t} ${x}`), wait: () => {} }),
  };
  const f = new Function(
    ...Object.keys(co),
    `let title = '', cur = null;
${cut('  const GT_MUC = [2, 10, 20];', '\n  // cửa sổ tiện ích tự làm theo cách riêng')}
${cut('    const gtGom = async (vai, ds, tham, ten, ghi) => {', '    // xong TB (đã chuyển lãnh đạo) → TB chưa làm tiếp theo')}
${cut('    const ldThem = (cands, ds) => {', '    // Danh sách hồ sơ thụ lý: hồ sơ đầu tiên')}
return { ldThang, gomGui, gomSig, gomCho, gtMuc };`
  );
  return { S, nhat, kv, kho, ...(f(...Object.values(co)) as any) };
}
const trang1 = (m: any, n: number) => m.ho.slice(0, n).map((h: any) => ({ so: h.soBienNhan, key: h.soBienNhan, step: '3. lanh dao', tr: {} }));

describe('Lãnh đạo gom', () => {
  let m: any;
  beforeEach(() => (m = may(45, 'UBNDXa', 'TiepNhan')));

  it('tăng dần 2, 10, 20; lấy cả hồ sơ ở trang sau; chuyển hết 45 hồ sơ', async () => {
    const d = dien(m, 'ld');
    expect(await d.ldThang(trang1(m, 10))).toBe('het');
    expect(m.lo()).toEqual([2, 10, 20, 13]);
    expect(m.ho.every((h: any) => h.st === 'LuuTruHoSo')).toBe(true);
    expect(Object.values(d.S.ld.items).every((x: any) => x.st === 'ok')).toBe(true);
  });

  it('VBDLIS báo lỗi một hồ sơ: hồ sơ đó làm riêng, mức gom giảm', async () => {
    const d = dien(m, 'ld');
    d.kho['vbdlis-ln-dien-nhanh-gt-muc'] = '{"ld":2}';
    let lan = 0;
    m.doi['WorkflowAjax/ChuyenHoSoHangLoat'] = (x: any) => {
      if (lan++) return m.goc['WorkflowAjax/ChuyenHoSoHangLoat'](x);
      const r = m.goc['WorkflowAjax/ChuyenHoSoHangLoat']({ hoSoTiepNhanIds: x.hoSoTiepNhanIds.slice(1) });
      return { success: true, value: [`x|${soThu(0)}|false|Hồ sơ đang bị khóa`, ...r.value] };
    };
    await d.ldThang(trang1(m, 10));
    expect(m.lo().slice(0, 2)).toEqual([20, 10]);
    expect(m.dem('executeCommand')).toBe(1); // hồ sơ 0 làm riêng, đúng một lần
    expect(m.ho.every((h: any) => h.st === 'LuuTruHoSo')).toBe(true);
  });

  it('mất mạng lúc gửi mà hồ sơ chưa chuyển: giữ dấu đã gửi, dừng, không gửi lại', async () => {
    const d = dien(m, 'ld');
    m.doi['WorkflowAjax/ChuyenHoSoHangLoat'] = () => 'timeout';
    expect(await d.ldThang(trang1(m, 10))).toBe('dung');
    expect(m.lo()).toEqual([2]);
    expect(d.S.ld.items[soThu(0)]).toMatchObject({ st: 'lam' });
    expect(d.S.ld.items[soThu(0)].fwdAt).toBeGreaterThan(0);
  });

  it('mất trả lời nhưng máy chủ đã chuyển: hỏi lại rồi ghi xong, không gửi lại', async () => {
    const d = dien(m, 'ld');
    m.doi['WorkflowAjax/ChuyenHoSoHangLoat'] = (x: any) => (m.goc['WorkflowAjax/ChuyenHoSoHangLoat'](x), 'timeout');
    expect(await d.ldThang(trang1(m, 10))).toBe('het');
    expect(m.lo()).toEqual([2]);
    expect(d.S.ld.items[soThu(1)].st).toBe('ok');
  });

  it('VBDLIS báo xong mà hồ sơ vẫn ở bước cũ: thôi gom, hồ sơ về “chờ xác nhận”', async () => {
    m = may(4, 'UBNDXa', 'TiepNhan');
    const d = dien(m, 'ld');
    m.doi['WorkflowAjax/ChuyenHoSoHangLoat'] = (x: any) => ({ success: true, value: x.hoSoTiepNhanIds.map((id: string) => `x|${soThu(Number(id.slice(3)))}|true|`) });
    await d.ldThang(trang1(m, 4));
    expect(m.lo()).toEqual([2]);
    expect(d.kv.muc()).toBe(-1);
    expect(d.S.ld.items[soThu(0)].st).toBe('lam');
    expect(m.dem('executeCommand')).toBe(2); // hai hồ sơ còn lại làm riêng
  });

  it('đòi xác thực: dừng gọi ngay, không ghi hồ sơ nào là xong hay đã gửi', async () => {
    const d = dien(m, 'ld');
    m.doi['DangKyAjax/UpdateTacVuDaXuLy'] = () => ({ success: false, captchaRequired: true });
    const c = trang1(m, 10);
    expect(await d.ldThang(c)).toBe(c[0]);
    expect(m.lo()).toEqual([]);
    expect(m.dem('UpdateTacVuDaXuLy')).toBe(1);
    expect(Object.values(d.S.ld.items).some((x: any) => x.st === 'ok' || x.st === 'lam')).toBe(false);
  });

  it('lỗi chung (không thấy tài khoản nhận): thôi gom, thử 3 hồ sơ rồi bấm giao diện', async () => {
    const d = dien(m, 'ld');
    m.doi['DangKyAjax/GetUserInOuHasPermissionOnActivity'] = () => ({ success: true, value: [] });
    const c = trang1(m, 10);
    const k = await d.ldThang(c);
    expect(c).toContain(k);
    expect(m.dem('GetNextState')).toBe(4);
    expect(m.lo()).toEqual([]);
  });
});

describe('Chuyên viên gom', () => {
  const cv = (n: number) => may(n, 'PTNMT_ThamDinhHoSo', 'TiepNhan|NhapDangKy|GiayToDinhKem');

  it('chỉ gửi khi đủ mức gom, chờ quá lâu, hoặc hết TB để tiếp nhận', () => {
    const d = dien(cv(5), 'cv', 5);
    d.kho['vbdlis-ln-dien-nhanh-gt-muc'] = '{"cv":1}';
    expect(d.gomSig()).toBe('');
    d.kv.het = true;
    expect(d.gomSig()).toMatch(/^gom:5:/);
    d.kv.het = false;
    d.S.stage['0'].gom.at -= 31 * 60000;
    expect(d.gomSig()).toMatch(/^gom:/);
    d.kho['vbdlis-ln-dien-nhanh-gt-muc'] = '{"cv":0}';
    d.S.stage['0'].gom.at += 31 * 60000;
    expect(d.gomSig()).toMatch(/^gom:/);
    d.S.sweepPause = true;
    expect(d.gomSig()).toBe('');
  });

  it('gửi hết hàng chờ, ghi mốc chuyển lãnh đạo, hồ sơ lẻ cuối chuyển riêng', async () => {
    const m = cv(13);
    const d = dien(m, 'cv', 13);
    await d.gomGui();
    expect(m.lo()).toEqual([2, 10]);
    expect(m.dem('executeCommand')).toBe(1);
    expect(m.dem('UpdateTacVuDaXuLy')).toBe(0);
    expect(m.ho.every((h: any) => h.st === 'UBNDXa')).toBe(true);
    expect(Object.values(d.S.stage).every((s: any) => s.ld && !s.gom && !s.fwd)).toBe(true);
  });

  it('hồ sơ không gom được: trả về làm riêng, không xếp hàng lại', async () => {
    const m = cv(3);
    m.ho[0].TacVuDaXuLy = 'NhapDangKy';
    const d = dien(m, 'cv', 3);
    await d.gomGui();
    expect(d.S.stage['0'].gom.loi).toMatch(/chưa tích/);
    expect(d.S.redo).toEqual(['0']);
    expect(d.gomCho()).toEqual([]);
    expect(d.S.stage['1'].ld && d.S.stage['2'].ld).toBeTruthy();
  });

  it('trang tải lại lúc đã ghi dấu gửi: hồ sơ không còn trong hàng chờ', () => {
    const d = dien(cv(2), 'cv', 2);
    d.S.stage['0'].fwd = { k: 'ld', at: Date.now() };
    expect(d.gomCho().map((x: any) => x.id)).toEqual(['1']);
  });

  it('không rõ kết quả: tạm hoãn chờ xem, không gửi lại', async () => {
    const m = cv(2);
    const d = dien(m, 'cv', 2);
    m.doi['WorkflowAjax/ChuyenHoSoHangLoat'] = () => 'timeout';
    await d.gomGui();
    expect(m.lo()).toEqual([2]);
    expect(d.S.stage['0'].hoan.lyDo).toMatch(/chưa rõ kết quả/);
    expect(d.S.stage['0'].fwd).toMatchObject({ k: 'ld', bad: 'err' });
    expect(d.gomCho()).toEqual([]);
  });

  it('đòi xác thực: giữ nguyên hàng chờ, hết nghỉ gửi tiếp', async () => {
    const m = cv(4);
    const d = dien(m, 'cv', 4);
    m.doi['WorkflowAjax/ChuyenHoSoHangLoat'] = () => ({ success: false, captchaRequired: true });
    await d.gomGui();
    expect(d.gomCho()).toHaveLength(4);
    delete m.doi['WorkflowAjax/ChuyenHoSoHangLoat'];
    d.kv.nghi = false;
    await d.gomGui();
    expect(m.ho.every((h: any) => h.st === 'UBNDXa')).toBe(true);
  });

  it('hồ sơ bạn đã tự chuyển: ghi nhận, không gửi nữa', async () => {
    const m = cv(3);
    m.ho[1].st = 'UBNDXa';
    const d = dien(m, 'cv', 3);
    await d.gomGui();
    expect(d.S.stage['1'].ldBy).toBe('suy');
    expect(m.goi.filter((x: any) => /HangLoat|executeCommand/.test(x.url)).flatMap((x: any) => x.data.hoSoTiepNhanIds || [x.data.hoSoTiepNhanId])).not.toContain('id-1');
  });

  it('tắt “Gọi thẳng API” giữa chừng: trả các hồ sơ về cách cũ', () => {
    const d = dien(cv(2), 'cv', 2);
    d.S.opts.goiThang = false;
    expect(d.gomSig()).toBe('');
    expect(d.S.redo).toEqual(['0', '1']);
  });
});

describe('chỗ nối trong panel.js', () => {
  const rf = cut('    const runForward = async (q) => {', '    // sau khi bấm Thực thi: cửa sổ chọn người đóng');
  it('Chuyên viên chỉ xếp hàng sau khi đã kiểm tài khoản và tích đủ', () => {
    const i = rf.indexOf("cur = step('Chờ gom chuyển lãnh đạo')");
    expect(i).toBeGreaterThan(rf.indexOf('checkMe(F.k, acc);'));
    expect(i).toBeGreaterThan(rf.indexOf('còn tác vụ chưa tích “Đã xử lý”'));
    expect(i).toBeLessThan(rf.indexOf("gtGoi('chuanBi'"));
  });
  it('TB đang chờ gom không bị coi là bỏ dở', () => {
    expect(cut('  function moCoi(now) {', '  let hoanLaiSig')).toMatch(/s\.gom && !s\.gom\.loi && now - s\.gom\.at < GOM_HAN_MS/);
  });
});
