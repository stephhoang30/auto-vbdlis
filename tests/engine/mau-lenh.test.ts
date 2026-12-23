// mau-lenh.js (chạy trong trang): ghi lệnh trang gửi, che hết dữ liệu cá nhân, không cản lệnh của trang.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('../../src/engine/mau-lenh.js', import.meta.url), 'utf8');
const G1 = '94e72975-a782-416b-910a-b9a3ff151ae6';

function load(bat = '1') {
  const kho: Record<string, string> = { 'vdn-mau-bat': bat };
  const ghi: any[] = [];
  const gui: any[] = [];
  class X {
    status = 200;
    responseType = '';
    responseText = '';
    ket: (() => void)[] = [];
    open() {}
    send(b: any) {
      gui.push(b);
    }
    addEventListener(_t: string, f: () => void) {
      this.ket.push(f);
    }
  }
  class CE {
    detail: string;
    constructor(_t: string, o: any) {
      this.detail = o.detail;
    }
  }
  const run = () =>
    new Function('window', 'document', 'CustomEvent', 'sessionStorage', 'location', src)(
      { XMLHttpRequest: X },
      { dispatchEvent: (e: any) => ghi.push(JSON.parse(e.detail)) },
      CE,
      { getItem: (k: string) => kho[k] ?? null, setItem: (k: string, v: string) => (kho[k] = v) },
      { href: 'https://bgi.mplis.gov.vn/dc/Home/XuLyCongViec', host: 'bgi.mplis.gov.vn', pathname: '/dc/Home/XuLyCongViec' }
    );
  run();
  const goi = (url: string, body: any, tra: any, m = 'POST') => {
    const x: any = new X();
    x.open(m, url);
    x.send(body);
    x.responseText = typeof tra === 'string' ? tra : JSON.stringify(tra);
    x.ket.forEach((f: () => void) => f());
  };
  return { ghi, gui, goi, run };
}

describe('ghi lệnh mẫu', () => {
  it('giữ khung và mã danh mục, che tên, số giấy tờ, địa chỉ, ngày sinh, số biên nhận', () => {
    const t = load();
    const don = { hoTen: 'Nguyễn Văn An', ten: 'An', soGiayTo: '024054005425', ngaySinh: '1954-02-03', namSinh: 1954, diaChi: 'Thôn Trại Quan', loaiChu: 2, laChuHo: true, maMucDich: 'ONT', soDT: '0912345678', dienTich: 120.5 };
    t.goi('/dc/BienDongAjax/XuLyDuLieuCapLanDau', JSON.stringify({ hoSoTiepNhanId: G1, soBienNhan: 'KH2959.07444.136.117', listThongTinDangKyJson: [JSON.stringify(don)] }), { success: true, value: true });
    const s = JSON.stringify(t.ghi);
    for (const x of ['Nguyễn', 'An"', '024054005425', '1954', 'Trại Quan', '0912345678', '07444', G1]) expect(s).not.toContain(x);
    expect(t.ghi[0].gui.hoSoTiepNhanId).toBe('#1');
    expect(t.ghi[0].gui.soBienNhan).toBe('KH9999.99999.999.999');
    expect(t.ghi[0].gui.listThongTinDangKyJson[0].$json).toMatchObject({ loaiChu: 2, laChuHo: true, maMucDich: 'ONT', dienTich: 120.5, hoTen: 'chữ(13)' });
    expect(t.ghi[0].tra).toEqual({ success: true, value: true });
  });

  it('mã nội bộ dùng lại ở lệnh sau thì cùng số', () => {
    const t = load();
    t.goi('/dc/DangKyAjax/UploadGiayToDinhKem', 'a=1', { success: true, value: G1 });
    t.goi('/dc/DangKyAjax/CapNhatGiayToDinhKemHoSo', JSON.stringify({ tepDinhKem: G1.toUpperCase() }), { success: true });
    expect(t.ghi[0].tra.value).toBe('#1');
    expect(t.ghi[1].gui.tepDinhKem).toBe('#1');
  });

  it('không ghi mã xác thực, dạng form thường cũng che', () => {
    const t = load();
    t.goi('/dc/DangKyAjax/GetXuLyCongViec', '__RequestVerificationToken=abcXYZ&model%5BhoTen%5D=An&length=10', { success: true, token: 'bimat', data: [1, 2, 3] });
    expect(JSON.stringify(t.ghi)).not.toMatch(/abcXYZ|bimat|"An"/);
    expect(t.ghi[0].gui.$url.length).toBe('10');
    expect(t.ghi[0].tra.data).toEqual([1, 2, '… 3 phần tử']);
  });

  it('tắt thì không ghi; lệnh của trang vẫn gửi nguyên vẹn; nạp hai lần không ghi đôi', () => {
    const t = load('0');
    t.goi('/dc/DangKyAjax/CapNhatHoSo', 'x=1', {});
    expect(t.ghi).toEqual([]);
    expect(t.gui).toEqual(['x=1']);
    const b = load();
    b.run();
    b.goi('/dc/DangKyAjax/CapNhatHoSo', '{"a":1}', 'không phải JSON');
    expect(b.ghi).toHaveLength(1);
    expect(b.gui).toEqual(['{"a":1}']);
  });

  it('không ghi trang khác, đăng nhập, signalr, GET', () => {
    const t = load();
    t.goi('https://authen.mplis.gov.vn/account/login', 'p=1', {});
    t.goi('/dc/signalr/send', 'p=1', {});
    t.goi('/dc/DangKyAjax/GetNotify', 'p=1', {});
    t.goi('/dc/x', null, {}, 'GET');
    expect(t.ghi).toEqual([]);
  });
});
