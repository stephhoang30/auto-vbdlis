import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LEASE_MS, applyLease, claimMore, dropTab, leaseAlive, maxTabChay, tabMuon, tabTheoViec, viecCon } from '../../src/shared/lease';

const open = () => true;

describe('giữ chỗ TB giữa các tab', () => {
  it('TB trống thì giữ, TB tab khác đang giữ thì từ chối', () => {
    const a = applyLease({}, 1, ['10', '11'], 1000, open);
    expect(a.ok).toEqual(['10', '11']);
    const b = applyLease(a.map, 2, ['11', '12'], 2000, open);
    expect(b.ok).toEqual(['12']);
    expect(b.no).toEqual(['11']);
    expect(b.map['11'].tab).toBe(1);
    expect(b.map['12'].tab).toBe(2);
  });
  it('tab báo lại không còn TB cũ thì nhả TB đó, TB còn làm được gia hạn', () => {
    const a = applyLease({}, 1, ['10', '11'], 1000, open);
    const b = applyLease(a.map, 1, ['11'], 5000, open);
    expect(Object.keys(b.map)).toEqual(['11']);
    expect(b.map['11'].at).toBe(5000);
    expect(applyLease(b.map, 2, ['10'], 6000, open).ok).toEqual(['10']);
  });
  it('hết hạn hoặc tab đã đóng thì tab khác lấy được', () => {
    const a = applyLease({}, 1, ['10'], 1000, open);
    expect(applyLease(a.map, 2, ['10'], 1000 + LEASE_MS - 1, open).no).toEqual(['10']);
    expect(applyLease(a.map, 2, ['10'], 1000 + LEASE_MS, open).ok).toEqual(['10']);
    expect(applyLease(a.map, 2, ['10'], 2000, (t) => t !== 1).ok).toEqual(['10']);
    expect(leaseAlive(undefined, 0, open)).toBe(false);
  });
  it('tab đóng: bỏ mọi chỗ giữ của tab đó', () => {
    const a = applyLease({}, 1, ['10'], 1000, open);
    const b = applyLease(a.map, 2, ['11'], 1000, open);
    expect(Object.keys(dropTab(b.map, 1))).toEqual(['11']);
  });
  it('bật Tự động ở tab khác khi đang chạy nhiều tab: tab chính cũ thành tab phụ', () => {
    expect(claimMore([], 5, 7)).toEqual([]);
    expect(claimMore([8, 9], 5, 9)).toEqual([8, 5]);
    expect(claimMore([8], 5, 5)).toEqual([8]);
    expect(claimMore([8], null, 7)).toEqual([8]);
  });
});

describe('số tab chạy', () => {
  it('tối đa theo máy: 2 GB RAM và 2 nhân cho mỗi tab, không quá 6', () => {
    expect(maxTabChay(8, 12)).toBe(4);
    expect(maxTabChay(8, 4)).toBe(2);
    expect(maxTabChay(4, 8)).toBe(2);
    expect(maxTabChay(2, 2)).toBe(1);
    expect(maxTabChay(undefined, undefined)).toBe(2);
    expect(maxTabChay(32, 32)).toBe(6);
  });
  it('Tự động: cứ 4 TB một tab, TB ◐ chờ tính 1/3', () => {
    expect(viecCon(40, 8)).toBe(43);
    expect(viecCon(0, 2)).toBe(1);
    expect(tabTheoViec(0, 4)).toBe(1);
    expect(tabTheoViec(4, 4)).toBe(1);
    expect(tabTheoViec(5, 4)).toBe(2);
    expect(tabTheoViec(43, 4)).toBe(4);
  });
  it('số tab muốn có theo cài đặt', () => {
    expect(tabMuon(undefined, 40, 4)).toBe(1);
    expect(tabMuon(3, 40, 4)).toBe(3);
    expect(tabMuon(9, 40, 4)).toBe(4);
    expect(tabMuon('auto', null, 4)).toBe(null);
    expect(tabMuon('auto', 9, 4)).toBe(3);
  });
});

describe('nhiều tab: nối vào máy điền + bộ chạy nền', () => {
  const panel = readFileSync('src/legacy/panel.js', 'utf8');
  const sw = readFileSync('src/background/sw.ts', 'utf8');
  it('tab phụ cũng là tab Tự động', () => {
    expect(panel).toMatch(/const AUTO = \(\) =>[\s\S]{0,200}\(S\.autoMore \|\| \[\]\)\.some\(\(t\) => String\(t\) === String\(S\.tabId\)\)/);
  });
  it('mọi chỗ chọn TB đều bỏ TB tab khác đang giữ', () => {
    expect(panel.match(/!leasedOther\(x\.tb\)/g)!.length).toBeGreaterThanOrEqual(4); // nextTodo ×2, recvNext, TB bỏ tạm hoãn
    expect(panel).toMatch(/S\.autoHold\.has\(id\) \|\| leasedOther\(id\)\) return false;/); // sweepList
    expect(panel.match(/!leasedOther\(c0\.tb\)/g)!.length).toBe(2);
    expect(panel).toMatch(/stageOf\(tb\) !== 'chua' \|\| \(AUTO\(\) && leasedOther\(tb\.tb\)\)/);
  });
  it('xin giữ chỗ trước khi làm: bộ theo dõi màn hình + lần tìm ở danh sách', () => {
    expect(panel).toMatch(/const ltb = htb \|\| \(\/\^\(\?:recv\|golist\):\(\\d\+\)\/\.exec\(sig\) \|\| \[\]\)\[1\] \|\| '';\s*if \(ltb && !\(await leaseOk\(ltb\)\)\)/);
    expect(panel).toMatch(/if \(!manual && !\(await leaseOk\(x\.tb\)\)\) \{\s*step\(`TB \$\{x\.tb\}`\)\.skip\('tab khác đang làm'\);/);
    expect(panel).toMatch(/if \(!r \|\| !\(r\.giu \|\| \[\]\)\.map\(String\)\.includes\(id\)\) return false;/); // không hỏi được → không làm
  });
  it('con trỏ riêng từng tab giữ qua tải lại trang', () => {
    expect(panel).toMatch(/if \(multiOn\(\) && AUTO\(\)\) \{\s*try \{\s*const pp = JSON\.parse\(sessionStorage\.getItem\(PTR_KEY\)/);
    expect(panel).toMatch(/window\.addEventListener\('pagehide', ptrSave\);/);
  });
  it('bộ chạy nền: giữ chỗ lần lượt, tab đóng thì nhả, mở tab ở cửa sổ riêng cùng tài khoản', () => {
    expect(sw).toMatch(/case 'vbdlis-ln-lease':[\s\S]{0,200}giuCho\(tabId,/);
    expect(sw).toMatch(/void boTabChay\(tabId\);/);
    expect(sw).toMatch(/chrome\.windows\.create\(\{\s*url: 'about:blank',\s*focused: false,/);
    expect(sw).toMatch(/await ghimTheo\(main\.id, id\);[\s\S]{0,400}await chrome\.tabs\.update\(id, \{ url \}\);/);
    expect(sw).toMatch(/if \(Number\(st\[kMain\]\) !== main\) return;/);
    expect(sw).toMatch(/tabMuon\(st\[K_SOTAB\] == null \? 'auto' : st\[K_SOTAB\],/); // chưa chọn = Tự động
    expect(sw).toMatch(/const want = NHIEU_TAB_BAT \? [\s\S]{0,200}: 1;/); // tắt: chỉ một tab, tab phụ đóng dần
  });
});
