// Ghim tài khoản vào tab: kho cookie riêng của tab + luật declarativeNetRequest theo tab.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHAN_WS_UU_TIEN, GHIM_RULE_BASE, RULE_BLOCK, alive, applySetCookie, buildRules, cookieHeader, fromChrome, inGhimDomain, isLoginRedirect, keepTabs, moTuTrang, nhanCookie, parseSetCookie, type JarCookie } from '../../src/shared/ghim';
import { panelIncog } from '../../src/shared/window';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const BGI = 'https://bgi.mplis.gov.vn/dc/XuLyCongViec';
const ck = (p: Partial<JarCookie>): JarCookie => ({ name: 'a', value: '1', domain: 'bgi.mplis.gov.vn', hostOnly: true, path: '/', secure: true, ...p });

describe('inGhimDomain', () => {
  it('chỉ nhận mplis.gov.vn và tên miền con', () => {
    expect(inGhimDomain('bgi.mplis.gov.vn')).toBe(true);
    expect(inGhimDomain('.mplis.gov.vn')).toBe(true);
    expect(inGhimDomain('xmplis.gov.vn')).toBe(false);
    expect(inGhimDomain('mplis.gov.vn.evil.com')).toBe(false);
  });
});

describe('fromChrome', () => {
  it('bỏ dấu chấm đầu tên miền, cookie phiên không có hạn', () => {
    expect(fromChrome({ name: 'ASP.NET_SessionId', value: 'x', domain: 'bgi.mplis.gov.vn', hostOnly: true, path: '/', secure: true, session: true, expirationDate: 5 })).toEqual({
      name: 'ASP.NET_SessionId',
      value: 'x',
      domain: 'bgi.mplis.gov.vn',
      hostOnly: true,
      path: '/',
      secure: true,
    });
    expect(fromChrome({ name: 'sso', value: 'y', domain: '.mplis.gov.vn', hostOnly: false, path: '/', secure: false, session: false, expirationDate: 99 })).toMatchObject({ domain: 'mplis.gov.vn', hostOnly: false, expires: 99 });
  });
});

describe('parseSetCookie', () => {
  it('cookie phiên của ASP.NET: chỉ cho đúng tên miền trả về', () => {
    expect(parseSetCookie('ASP.NET_SessionId=abc; path=/; HttpOnly; SameSite=Lax; Secure', BGI, NOW)).toEqual({
      name: 'ASP.NET_SessionId',
      value: 'abc',
      domain: 'bgi.mplis.gov.vn',
      hostOnly: true,
      path: '/',
      secure: true,
      del: false,
    });
  });

  it('giá trị có dấu = vẫn giữ nguyên', () => {
    expect(parseSetCookie('.AspNet.ApplicationCookie=a=b==; path=/', BGI, NOW)).toMatchObject({ name: '.AspNet.ApplicationCookie', value: 'a=b==' });
  });

  it('không ghi Path: lấy thư mục của trang trả về', () => {
    expect(parseSetCookie('t=1', BGI, NOW)).toMatchObject({ path: '/dc' });
    expect(parseSetCookie('t=1', 'https://bgi.mplis.gov.vn/', NOW)).toMatchObject({ path: '/' });
  });

  it('Domain: cookie cho cả tên miền con; tên miền khác thì bỏ', () => {
    expect(parseSetCookie('sso=1; Domain=.mplis.gov.vn; Path=/', BGI, NOW)).toMatchObject({ domain: 'mplis.gov.vn', hostOnly: false });
    expect(parseSetCookie('sso=1; Domain=evil.com', BGI, NOW)).toBeNull();
  });

  it('máy chủ xoá cookie: hạn đã qua hoặc Max-Age ≤ 0', () => {
    expect(parseSetCookie('a=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/', BGI, NOW)).toMatchObject({ del: true });
    expect(parseSetCookie('a=1; Max-Age=0', BGI, NOW)).toMatchObject({ del: true });
  });

  it('Max-Age thắng Expires; hạn tính bằng giây', () => {
    const c = parseSetCookie('a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=60', BGI, NOW);
    expect(c).toMatchObject({ del: false, expires: NOW / 1000 + 60 });
  });

  it('dòng hỏng: bỏ', () => {
    expect(parseSetCookie('khong-co-dau-bang', BGI, NOW)).toBeNull();
    expect(parseSetCookie('=1', BGI, NOW)).toBeNull();
    expect(parseSetCookie('a=1', 'khong-phai-url', NOW)).toBeNull();
  });
});

describe('applySetCookie + alive', () => {
  it('cùng tên + tên miền + đường dẫn thì thay, khác thì thêm', () => {
    let jar = [ck({ name: 'a', value: '1' })];
    jar = applySetCookie(jar, ck({ name: 'a', value: '2' }));
    expect(jar).toEqual([ck({ name: 'a', value: '2' })]);
    jar = applySetCookie(jar, ck({ name: 'a', value: '3', path: '/dc' }));
    expect(jar).toHaveLength(2);
  });

  it('máy chủ xoá thì bỏ khỏi kho, không lưu cờ del', () => {
    const jar = applySetCookie([ck({ name: 'a' }), ck({ name: 'b' })], { ...ck({ name: 'a' }), del: true });
    expect(jar).toEqual([ck({ name: 'b' })]);
    expect(applySetCookie([], { ...ck({ name: 'c' }), del: false })[0]).not.toHaveProperty('del');
  });

  it('cookie hết hạn bị bỏ', () => {
    expect(alive([ck({ name: 'a', expires: NOW / 1000 - 1 }), ck({ name: 'b', expires: NOW / 1000 + 1 }), ck({ name: 'c' })], NOW).map((c) => c.name)).toEqual(['b', 'c']);
  });
});

describe('cookieHeader', () => {
  const jar = [
    ck({ name: 'sid', value: 'S' }),
    ck({ name: 'sso', value: 'O', domain: 'authen.mplis.gov.vn' }),
    ck({ name: 'all', value: 'A', domain: 'mplis.gov.vn', hostOnly: false }),
    ck({ name: 'sau', value: 'D', path: '/dc/sau' }),
  ];
  it('chỉ cookie của đúng tên miền + cookie tên miền cha; đường dẫn dài đứng trước', () => {
    expect(cookieHeader(jar, 'bgi.mplis.gov.vn', NOW)).toBe('sau=D; sid=S; all=A');
    expect(cookieHeader(jar, 'authen.mplis.gov.vn', NOW)).toBe('sso=O; all=A');
    expect(cookieHeader(jar, 'mplis.gov.vn', NOW)).toBe('all=A');
  });
  it('cookie chỉ-cho-tên-miền không gửi sang tên miền con', () => {
    expect(cookieHeader([ck({ name: 'x', domain: 'mplis.gov.vn', hostOnly: true })], 'bgi.mplis.gov.vn', NOW)).toBe('');
  });
});

describe('isLoginRedirect', () => {
  it('bị đẩy về trang đăng nhập = hết phiên', () => {
    expect(isLoginRedirect(302, 'http://bgi.mplis.gov.vn/dc/Account/Login?ReturnUrl=%2Fdc%2F')).toBe(true);
    expect(isLoginRedirect(302, 'https://authen.mplis.gov.vn//oauth/authorize?client_id=vdms')).toBe(true);
  });
  it('chuyển hướng thường hoặc trang trả 200 thì không', () => {
    expect(isLoginRedirect(302, '/dc/XuLyCongViec')).toBe(false);
    expect(isLoginRedirect(200, 'https://bgi.mplis.gov.vn/dc/Account/Login')).toBe(false);
    expect(isLoginRedirect(302, '')).toBe(false);
  });
});

describe('buildRules', () => {
  const jar = [ck({ name: 'sid', value: 'S' }), ck({ name: 'sso', value: 'O', domain: 'authen.mplis.gov.vn' }), ck({ name: 'all', value: 'A', domain: 'mplis.gov.vn', hostOnly: false })];
  const rules = buildRules([8, 9], jar, NOW);

  it('không có tab thì không có luật', () => {
    expect(buildRules([], jar, NOW)).toEqual([]);
  });

  it('luật nền: bỏ Cookie của kho chung và bỏ Set-Cookie, cho mọi loại yêu cầu kể cả trang chính, chỉ ở tab đã ghim', () => {
    const base = rules.find((r) => r.id === GHIM_RULE_BASE)!;
    expect(base.priority).toBe(1);
    expect(base.action.requestHeaders).toEqual([{ header: 'cookie', operation: 'remove' }]);
    expect(base.action.responseHeaders).toEqual([{ header: 'set-cookie', operation: 'remove' }]);
    expect(base.condition.tabIds).toEqual([8, 9]);
    expect(base.condition.requestDomains).toEqual(['mplis.gov.vn']);
    expect(base.condition.resourceTypes).toContain('main_frame');
    expect(base.condition.resourceTypes).toContain('xmlhttprequest');
    expect(base.condition.urlFilter).toBeUndefined(); // cả http: không để cookie kho chung lọt qua
  });

  it('mỗi tên miền một luật đặt Cookie, chỉ https, tên miền cụ thể ưu tiên cao hơn tên miền cha', () => {
    const set = rules.filter((r) => (r.action.requestHeaders || []).some((h) => h.header === 'cookie' && h.operation === 'set'));
    const by = Object.fromEntries(set.map((r) => [r.condition.requestDomains[0], r]));
    expect(Object.keys(by).sort()).toEqual(['authen.mplis.gov.vn', 'bgi.mplis.gov.vn', 'mplis.gov.vn']);
    expect(by['bgi.mplis.gov.vn'].action.requestHeaders![0].value).toBe('sid=S; all=A');
    expect(by['authen.mplis.gov.vn'].action.requestHeaders![0].value).toBe('sso=O; all=A');
    expect(by['mplis.gov.vn'].action.requestHeaders![0].value).toBe('all=A');
    expect(by['bgi.mplis.gov.vn'].priority).toBeGreaterThan(by['mplis.gov.vn'].priority);
    expect(by['mplis.gov.vn'].priority).toBeGreaterThan(1);
    for (const r of set) expect(r.condition.urlFilter).toBe('|https://');
  });

  it('mã luật không trùng và nằm trong khoảng dành riêng', () => {
    const ids = rules.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toBeGreaterThanOrEqual(GHIM_RULE_BASE);
  });

  it('tên miền không có cookie thì không có luật đặt (chỉ còn luật nền bỏ Cookie)', () => {
    const r = buildRules([8], [ck({ name: 'sid' })], NOW);
    expect(r.filter((x) => x.condition.requestDomains[0] === 'authen.mplis.gov.vn')).toEqual([]);
  });
});

describe('panelIncog với tab đã ghim', () => {
  it('bảng ở cửa sổ thường đang theo tab đã ghim: dùng tùy chọn ẩn danh (Lãnh đạo)', () => {
    expect(panelIncog(false, true, false, true)).toBe(true);
  });
  it('tab thường trong cùng cửa sổ: vẫn là thường', () => {
    expect(panelIncog(false, false, false, false)).toBe(false);
  });
});

describe('keepTabs (bộ chạy nền khởi động lại, 06/12)', () => {
  const tt = { tabId: 638, tabs: [638, 700], at: NOW, het: false, n: 3, doi: 0 };
  it('tải lại tiện ích: giữ tab chính còn mở ở VBDLIS, bỏ tab in đã đóng', () => {
    const urls = new Map([
      [638, 'https://bgi.mplis.gov.vn/dc/Home/XuLyCongViec'],
      [612, 'https://bgi.mplis.gov.vn/dc/TiepNhanHoSo'],
    ]);
    expect(keepTabs(tt, urls)).toEqual({ ...tt, tabs: [638], tabId: 638 });
  });
  it('tab cùng số mà không ở VBDLIS (số tab cấp lại) thì không mang kho', () => {
    const urls = new Map([[638, 'https://www.google.com/']]);
    expect(keepTabs(tt, urls)).toMatchObject({ tabs: [], tabId: null });
  });
  it('mở lại Chrome: bỏ hết tab, giữ kho (tab chính null)', () => {
    const urls = new Map([[638, 'https://bgi.mplis.gov.vn/dc/']]);
    expect(keepTabs(tt, urls, true)).toMatchObject({ tabs: [], tabId: null, n: 3 });
  });
});

describe('ghim giữ qua lần tải lại tiện ích (06/12)', () => {
  const bg = readFileSync(new URL('../../src/background/ghim.ts', import.meta.url), 'utf8');
  it('kho + trạng thái lưu ở storage.local, storage.session chỉ có bản sao không cookie', () => {
    expect(bg).toMatch(/chrome\.storage\.local\.get\(\[K_TT, K_JAR\]\)/);
    expect(bg).toMatch(/chrome\.storage\.local\.set\(\{ \[K_TT\]: tt, \[K_JAR\]: jar \}\)/);
    expect(bg).toMatch(/chrome\.storage\.session\.set\(\{ \[K_TT\]: tt \}\)/);
    expect(bg).not.toMatch(/storage\.session\.set\(\{[^}]*K_JAR/);
  });
  it('bộ chạy nền khởi động là đặt lại luật; mở lại Chrome thì bỏ tab cũ', () => {
    expect(bg).toMatch(/export function initGhim\(\): Promise<void> \{\s*const san = restore\(false\);\s*[^\n]*\n\s*chrome\.runtime\.onStartup\.addListener\(\(\) => void restore\(true\)\);/);
    expect(bg).toMatch(/return san\.catch\(\(\) => \{\}\);\n\}/);
    expect(bg).toMatch(/tt = keepTabs\(tt, giu, fresh\);\s*await save\(\);\s*await applyRules\(\);/);
    // (07/12) luật vừa mất (tiện ích tải lại) → không tin Set-Cookie gửi trước lúc đặt lại, mở lại / tải lại trang
    expect(bg).toMatch(/if \(!coLuat && tt\.tabs\.length\) \{\s*khe\.datLai\(\);\s*if \(tt\.tabId != null\) await moLai\(/);
    expect(bg).toMatch(/const gui = guiLucCua\(d\.requestId\);[\s\S]{0,160}!khe\.tin\(gui\)\) return;/);
  });
});

describe('demo nhiều tab 07/12', () => {
  it('tab mới do tab mang kho riêng mở: nhận cửa sổ in (lúc tạo còn trống) và trang VBDLIS, bỏ tab người dùng tự mở', () => {
    expect(moTuTrang({ pendingUrl: '' })).toBe(true);
    expect(moTuTrang({ url: 'about:blank' })).toBe(true);
    expect(moTuTrang({ pendingUrl: 'https://bgi.mplis.gov.vn/dc/InAn' })).toBe(true);
    expect(moTuTrang({ pendingUrl: 'chrome://newtab/' })).toBe(false);
    expect(moTuTrang({ pendingUrl: 'https://www.google.com/' })).toBe(false);
    expect(moTuTrang({ pendingUrl: 'https://mplis.gov.vn.evil.com/' })).toBe(false);
  });

  it('mã phiên ASP.NET: kho đã có thì chỉ trang chính được đổi', () => {
    const s1 = ck({ name: 'ASP.NET_SessionId', value: 'S1', secure: false });
    const s2 = { ...s1, value: 'S2' };
    const jar = [s1, ck({ name: '.AspNet.ApplicationCookie', value: 'T1' })];
    expect(nhanCookie(jar, s2, false, NOW)).toBe(false); // yêu cầu gửi lúc luật chưa mang mã phiên
    expect(nhanCookie(jar, s2, true, NOW)).toBe(true); // đăng nhập lại
    expect(nhanCookie(jar, { ...s1 }, false, NOW)).toBe(true);
    expect(nhanCookie(jar, { ...s2, del: true }, false, NOW)).toBe(true);
    expect(nhanCookie([], s2, false, NOW)).toBe(true);
    expect(nhanCookie(jar, ck({ name: '.AspNet.ApplicationCookie', value: 'T2' }), false, NOW)).toBe(true); // gia hạn cookie đăng nhập
  });

  it('chặn WebSocket ở tab mang kho riêng, ưu tiên cao hơn mọi luật cookie', () => {
    const rules = buildRules([7], [ck({ name: 'x', value: '1' }), ck({ name: 'y', value: '2', domain: '.mplis.gov.vn', hostOnly: false })], NOW);
    const chan = rules.find((r) => r.action.type === 'block');
    expect(chan).toBeTruthy();
    expect(chan!.id).toBe(GHIM_RULE_BASE + RULE_BLOCK - 2);
    expect(chan!.condition.resourceTypes).toEqual(['websocket']);
    expect(chan!.condition.tabIds).toEqual([7]);
    for (const r of rules) if (r !== chan) expect(r.priority).toBeLessThan(CHAN_WS_UU_TIEN);
    expect(new Set(rules.map((r) => r.id)).size).toBe(rules.length);
  });

  it('tiện ích có quyền với wss:// của VBDLIS (thiếu thì luật chặn WebSocket không ăn)', () => {
    const m = JSON.parse(readFileSync(new URL('../../manifest.src.json', import.meta.url), 'utf8'));
    expect(m.host_permissions).toContain('wss://*.mplis.gov.vn/*');
  });
});
