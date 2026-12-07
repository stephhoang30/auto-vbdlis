import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { GHIM_RULE_BASE, GHIM_RULE_MAX, RULE_BLOCK, buildRules, type JarCookie } from '../../src/shared/ghim';
import { PHU_MAX, PHU_RULE_MAX, PHU_RULE_MIN, buocDangNhap, giuPhu, hatGiong, phuCua, phuRuleBase, slotTrong, type Phu } from '../../src/shared/phu';
import { phanhNhieuTab, tabMuon } from '../../src/shared/lease';

const NOW = 1_800_000_000_000;
const ck = (o: Partial<JarCookie>): JarCookie => ({ name: 'a', value: '1', domain: 'bgi.mplis.gov.vn', hostOnly: true, path: '/', secure: true, ...o });
const phu = (o: Partial<Phu>): Phu => ({ slot: 1, tabId: 10, tabs: [10], an: false, main: 1, st: 'ok', at: 0, okAt: 0, buoc: 0, lai: 0, msg: '', ...o });

describe('tab chạy thêm: kho cookie + mã luật riêng', () => {
  it('mỗi ô một khối mã luật, không đè khối của tab đã ghim', () => {
    expect(GHIM_RULE_MAX).toBe(GHIM_RULE_BASE + RULE_BLOCK - 1);
    expect(PHU_RULE_MIN).toBe(GHIM_RULE_MAX + 1);
    expect(phuRuleBase(2) - phuRuleBase(1)).toBe(RULE_BLOCK);
    expect(PHU_RULE_MAX).toBe(phuRuleBase(PHU_MAX) + RULE_BLOCK - 1);
    const jar = [ck({ name: 'sid' }), ck({ name: 'sso', domain: 'authen.mplis.gov.vn' })];
    for (const slot of [1, 3]) {
      const ids = buildRules([7], jar, NOW, { base: phuRuleBase(slot), chanChuyen: true }).map((r) => r.id);
      for (const id of ids) {
        expect(id).toBeGreaterThanOrEqual(phuRuleBase(slot));
        expect(id).toBeLessThan(phuRuleBase(slot) + RULE_BLOCK);
      }
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
  it('đang đăng nhập: thêm luật bỏ Location của trang chính (bộ chạy nền dắt từng bước); vào rồi thì không', () => {
    const co = buildRules([7], [], NOW, { base: phuRuleBase(1), chanChuyen: true });
    const r = co.find((x) => x.id === phuRuleBase(1) + RULE_BLOCK - 1)!;
    expect(r.action.responseHeaders).toEqual([{ header: 'location', operation: 'remove' }]);
    expect(r.condition.resourceTypes).toEqual(['main_frame']);
    expect(r.condition.tabIds).toEqual([7]);
    const khong = buildRules([7], [], NOW, { base: phuRuleBase(1) });
    expect(khong.some((x) => (x.action.responseHeaders || []).some((h) => h.header === 'location'))).toBe(false);
  });
  it('gieo: cùng lần đăng nhập với tab chính (không hỏi mật khẩu), bỏ cookie phiên làm việc để máy chủ cấp phiên mới', () => {
    const seed = hatGiong([ck({ name: 'ASP.NET_SessionId' }), ck({ name: '.AspNet.ApplicationCookie' }), ck({ name: 'sso', domain: 'authen.mplis.gov.vn' }), ck({ name: 'all', domain: 'mplis.gov.vn', hostOnly: false }), ck({ name: 'x', domain: 'example.com' })]);
    expect(seed.map((c) => c.name).sort()).toEqual(['.AspNet.ApplicationCookie', 'all', 'sso']);
  });
  it('ô trống nhỏ nhất, hết ô thì null', () => {
    expect(slotTrong([])).toBe(1);
    expect(slotTrong([phu({ slot: 1 }), phu({ slot: 3 })])).toBe(2);
    expect(slotTrong(Array.from({ length: PHU_MAX }, (_, i) => phu({ slot: i + 1 })))).toBe(null);
  });
  it('tab thuộc tab chạy thêm nào; khởi động lại chỉ giữ tab còn mở', () => {
    const ds = [phu({ slot: 1, tabId: 10, tabs: [10, 11] }), phu({ slot: 2, tabId: 20, tabs: [20] })];
    expect(phuCua(ds, 11)!.slot).toBe(1);
    expect(phuCua(ds, 99)).toBe(null);
    expect(phuCua(ds, null)).toBe(null);
    expect(giuPhu(ds, new Set([10, 20]))).toEqual([phu({ slot: 1, tabId: 10, tabs: [10] }), phu({ slot: 2, tabId: 20, tabs: [20] })]);
    expect(giuPhu(ds, new Set([11, 20])).map((p) => p.slot)).toEqual([2]);
    expect(giuPhu(ds, new Set([10, 20]), true)).toEqual([]);
  });
});

describe('dắt chuỗi đăng nhập của tab chạy thêm', () => {
  const HOME = 'https://bgi.mplis.gov.vn/dc/Home/XuLyCongViec';
  it('chuyển hướng trong VBDLIS → mở bước kế (địa chỉ tương đối tính theo trang vừa trả)', () => {
    expect(buocDangNhap(302, HOME, '/dc/Account/Login?ReturnUrl=%2Fdc', 0)).toEqual({ k: 'di', url: 'https://bgi.mplis.gov.vn/dc/Account/Login?ReturnUrl=%2Fdc' });
    expect(buocDangNhap(302, 'https://bgi.mplis.gov.vn/dc/Account/Login', 'https://authen.mplis.gov.vn/oauth/authorize?x=1', 1)).toEqual({ k: 'di', url: 'https://authen.mplis.gov.vn/oauth/authorize?x=1' });
    expect(buocDangNhap(303, 'https://authen.mplis.gov.vn/login', HOME, 4)).toEqual({ k: 'di', url: HOME });
  });
  it('máy chủ trả Location http:// (thử thật 06/12: bước đầu là http://bgi…/dc/Account/Login) → đi thẳng https', () => {
    expect(buocDangNhap(302, HOME, 'http://bgi.mplis.gov.vn/dc/Account/Login?ReturnUrl=%2Fdc%2FHome%2FXuLyCongViec', 0)).toEqual({ k: 'di', url: 'https://bgi.mplis.gov.vn/dc/Account/Login?ReturnUrl=%2Fdc%2FHome%2FXuLyCongViec' });
    expect(buocDangNhap(302, 'https://authen.mplis.gov.vn/oauth/authorize?x=1', 'http://bgi.mplis.gov.vn/dc/vi/Account/ExternalLoginCallback?code=abc', 3)).toEqual({ k: 'di', url: 'https://bgi.mplis.gov.vn/dc/vi/Account/ExternalLoginCallback?code=abc' });
  });
  it('không đi ra ngoài VBDLIS, không giao thức / cổng lạ, không lặp vô hạn', () => {
    expect(buocDangNhap(302, HOME, 'https://example.com/x', 0)).toEqual({ k: 'loi', msg: 'chuyển ra ngoài VBDLIS (example.com)' });
    expect(buocDangNhap(302, HOME, 'ftp://bgi.mplis.gov.vn/dc', 0).k).toBe('loi');
    expect(buocDangNhap(302, HOME, 'http://bgi.mplis.gov.vn:8080/dc', 0).k).toBe('loi');
    expect(buocDangNhap(302, HOME, '/dc/Account/Login', 25).k).toBe('loi');
  });
  it('trang VBDLIS hiện ra → xong; trang đăng nhập hiện ra → chờ người dùng', () => {
    expect(buocDangNhap(200, HOME, '', 5)).toEqual({ k: 'xong' });
    expect(buocDangNhap(304, HOME, '', 5)).toEqual({ k: 'xong' });
    expect(buocDangNhap(200, 'https://bgi.mplis.gov.vn/dc/Account/Login', '', 1)).toEqual({ k: 'cho' });
    expect(buocDangNhap(200, 'https://authen.mplis.gov.vn/oauth/authorize?x=1', '', 2)).toEqual({ k: 'cho' });
  });
  it('máy chủ báo lỗi → lỗi', () => {
    expect(buocDangNhap(500, HOME, '', 0)).toEqual({ k: 'loi', msg: 'máy chủ trả 500' });
    expect(buocDangNhap(302, HOME, '', 0).k).toBe('loi');
  });
});

describe('số tab + phanh', () => {
  it('chưa chọn Số tab chạy = một tab (lựa chọn của bản chung phiên không tự mở lại nhiều tab)', () => {
    expect(tabMuon(undefined, 40, 6)).toBe(1);
    expect(readFileSync('src/shared/lease.ts', 'utf8')).toMatch(/export const K_SOTAB = 'tbSoTab3';/);
  });
  it('TB tạm hoãn tăng 3 từ lúc có tab chạy thêm → phanh', () => {
    expect(phanhNhieuTab(3, 5)).toBe(false);
    expect(phanhNhieuTab(3, 6)).toBe(true);
  });
});

describe('nối vào bộ chạy nền', () => {
  const sw = readFileSync('src/background/sw.ts', 'utf8');
  const bg = readFileSync('src/background/phu.ts', 'utf8');
  it('tab vào được VBDLIS mới thành tab Tự động phụ; không vào được thì đóng', () => {
    expect(sw).toMatch(/khiPhuDoi\(\(sau\) => \{\s*if \(sau\.st === 'ok'\)[\s\S]{0,300}K_MORE\(sau\.an\)\]: \[\.\.\.m, sau\.tabId\]/);
    expect(sw).toMatch(/if \(sau\.st === 'loi'\) \{[\s\S]{0,200}chrome\.tabs\.remove\(sau\.tabId\)/);
  });
  it('tab phụ kiểu cũ (chung phiên) bị bỏ; đang đăng nhập một tab thì chưa mở tab kế; phanh thì về một tab', () => {
    expect(sw).toMatch(/const cu = more\.find\(\(id\) => !ps\.some\(\(p\) => p\.tabId === id\)\);\s*if \(cu != null\) \{[\s\S]{0,80}await botTabChay\(cu, an\);/);
    expect(sw).toMatch(/if \(ps\.some\(\(p\) => p\.st === 'dn' \|\| p\.st === 'cho'\)\) return;/);
    expect(sw).toMatch(/const want = NHIEU_TAB_BAT && !\(phanh && phanh\.on\) \? tabMuon\(/);
  });
  it('bớt tab: chỉ đóng tab chạy thêm tiện ích tự mở, tab bạn mở (tab chính cũ) chỉ thôi là tab Tự động', () => {
    expect(sw).toMatch(
      /async function botTabChay\(id: number, an: boolean\) \{\s*await lanLuot\([\s\S]{0,260}m\.filter\(\(x\) => x !== id\) \}\);\s*\}\);\s*if \(!\(await phuOf\(id\)\)\) return;\s*let lan = 0;/
    );
    const body = sw.slice(sw.indexOf('async function botTabChay'), sw.indexOf('async function dongBoTab'));
    expect(body.indexOf('phuOf(id)')).toBeGreaterThan(0);
    expect(body.indexOf('phuOf(id)')).toBeLessThan(body.indexOf('chrome.tabs.remove(id)'));
  });
  it('tab chạy thêm dùng tùy chọn theo tab chính, không bị coi là tab đã ghim', () => {
    expect(sw).toMatch(/async function ctxAn\([\s\S]{0,200}const p = await phuOf\(tab\.id\);\s*if \(p\) return p\.an;/);
    expect(sw).toMatch(/incognito: await ctxAn\(tab\)/);
  });
  it('chỉ tab chắc chắn là Chuyên viên mới mở tab chạy thêm; tab chạy thêm mở từ tab khác thì đóng', () => {
    const panel = readFileSync('src/legacy/panel.js', 'utf8');
    expect(panel).toMatch(/const cvChac = \(\) => \{\s*const r = accRole\(\);\s*return r \? r === 'cv' : !!roleAcc && S\.opts\.vaiTro !== 'ld' && roleAcc !== accNorm\(S\.opts\.ctLD \|\| ''\);/);
    expect(panel).toMatch(/type: 'vbdlis-ln-lease', ids: leaseIds\(more\), cv: cvChac\(\),/);
    expect(panel).toMatch(/type: 'vbdlis-ln-claim', cv: cvChac\(\),/);
    expect(sw).toMatch(/const la = moi\.find\(\(p\) => p\.an !== an \|\| p\.main !== main\);\s*if \(la\) \{\s*dbAt = now;\s*await botTabChay\(la\.tabId, la\.an\);/);
  });
  it('cửa sổ chờ đăng nhập bị đóng → thôi mở lại tới khi chọn lại Số tab chạy', () => {
    expect(bg).toMatch(/if \(p\.tabId === tabId && \(p\.st === 'dn' \|\| p\.st === 'cho'\)\) \{[\s\S]{0,120}onDoi\(\{ \.\.\.p, st: 'loi', msg: CAN_DN \}, p\);/);
    expect(sw).toMatch(/dung: sau\.msg === CAN_DN/);
    expect(sw).toMatch(/!\(loi && \(loi\.dung \|\| now - loi\.at < 5 \* 60 \* 1000\)\)/);
  });
  it('luật đặt xong mới mở địa chỉ; cookie gieo qua hatGiong; mỗi bước lưu kho + đặt luật rồi mới đi tiếp', () => {
    expect(bg).toMatch(/const seed = hatGiong\(await cookiesOf\(main\)\);/);
    expect(bg).toMatch(/await save\(\);\s*await applyRules\(\);[^\n]*\n\s*await chrome\.tabs\.update\(t\.id, \{ url \}\);/);
    // (07/12) luật trước, lưu sau: yêu cầu kế của trang mang ngay cookie mới
    expect(bg).toMatch(/if \(changed \|\| sau\.st !== p\.st\) await applyRules\(\);[^\n]*\n\s*await save\(\);\s*if \(di\) await chrome\.tabs\.update\(p\.tabId, \{ url: di \}\)/);
    expect(bg).toMatch(/const gui = guiLucCua\(d\.requestId\);[\s\S]{0,200}!khe\.tin\(gui\)\) return;/);
    expect(bg).toMatch(/!nhanCookie\(jar, c, d\.type === 'main_frame', now\)/);
  });
});
