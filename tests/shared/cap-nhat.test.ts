// Tự cập nhật tiện ích (06/12): build ghi build.json, bộ chạy nền so mã, máy rảnh thì tải lại; ghim giữ qua lần tải lại.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CN_YEN_MS, capNhatMoi, liveBan, nenTaiLai } from '../../src/shared/cap-nhat';

const T = 1_800_000_000_000;

describe('capNhatMoi', () => {
  it('cùng mã / chưa đọc được mã → không có bản mới', () => {
    expect(capNhatMoi(null, 'a1', 'a1', T)).toBeNull();
    expect(capNhatMoi(null, '', 'b2', T)).toBeNull();
    expect(capNhatMoi(null, 'a1', '', T)).toBeNull();
  });
  it('khác mã → bản mới, giữ lúc thấy đầu tiên khi vẫn là bản đó, build tiếp thì tính lại', () => {
    const c = capNhatMoi(null, 'a1', 'b2', T)!;
    expect(c).toEqual({ id: 'b2', seenAt: T });
    expect(capNhatMoi(c, 'a1', 'b2', T + 9000)).toBe(c);
    expect(capNhatMoi(c, 'a1', 'c3', T + 9000)).toEqual({ id: 'c3', seenAt: T + 9000 });
  });
});

describe('nenTaiLai', () => {
  const c = { id: 'b2', seenAt: T };
  const ranh = [{ running: false, busy: false }, { running: false, busy: false, captcha: null }];
  it('máy rảnh, bản mới nằm yên đủ lâu → tải lại', () => {
    expect(nenTaiLai(c, ranh, T + CN_YEN_MS, true)).toBe(true);
  });
  it('bản mới vừa xuất hiện (build còn đang thay tệp) → chờ', () => {
    expect(nenTaiLai(c, ranh, T + 1000, true)).toBe(false);
  });
  it('tab đang chạy / bận / chờ giải CAPTCHA → không cắt ngang', () => {
    expect(nenTaiLai(c, [...ranh, { running: true }], T + 60000, true)).toBe(false);
    expect(nenTaiLai(c, [{ busy: true }], T + 60000, true)).toBe(false);
    expect(nenTaiLai(c, [{ captcha: { at: T, resume: true } }], T + 60000, true)).toBe(false);
    expect(liveBan({ captcha: { at: T, resume: false } })).toBe(false);
  });
  it('tắt Tự cập nhật / không có bản mới → không tải lại', () => {
    expect(nenTaiLai(c, ranh, T + 60000, false)).toBe(false);
    expect(nenTaiLai(null, ranh, T + 60000, true)).toBe(false);
  });
});

describe('nối dây', () => {
  const build = readFileSync(new URL('../../build.mjs', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../../src/background/sw.ts', import.meta.url), 'utf8');
  it('build ghi build.json (mã nội dung) trước khi thay thư mục, và thay build.json sau cùng', () => {
    expect(build).toMatch(/console\.log\(`Mã bản: \$\{writeBuildId\(out\)\}`\);\s*swapInto\(out, final\);/);
    expect(build).toMatch(/filter\(\(x\) => x !== 'build\.json'\)\.sort\(\)/);
    expect(build).toMatch(/const fresh = filesOf\(from\)\.sort\(\(a, b\) => Number\(a === 'build\.json'\) - Number\(b === 'build\.json'\)\);/);
  });
  it('bộ chạy nền: nạp máy điền vào tab sau khi đặt lại ghim; xét bản mới mỗi lần máy điền báo trạng thái', () => {
    expect(sw).toMatch(/initKheLuat\(\);[^\n]*\nconst ghimSan = Promise\.all\(\[initGhim\(\), initPhu\(\)\]\)\.then\(/);
    expect(sw.match(/ghimSan\.then\(\(\) => noiTabDangMo\(\)\)/g)?.length).toBe(2);
    expect(sw).toMatch(/void checkCapNhat\(\); \/\/ máy điền báo trạng thái/);
    // (07/12) tải lại qua taiLaiAnToan: để trống tab mang kho riêng trước, bộ chạy nền mới mở lại
    expect(sw).toMatch(/if \(nenTaiLai\(cn, lives, now, loc\[K_TU_CN\] !== false\)\) void taiLaiAnToan\(\);/);
    expect(sw).toMatch(/setTimeout\(\(\) => void taiLaiAnToan\(\), 300\)/);
    expect(sw.match(/chrome\.runtime\.reload\(\)/g)?.length).toBe(1);
    expect(sw).toMatch(/msg\.type !== 'vdn-capnhat'\) return;/);
  });
});

describe('tiếng báo (AudioContext)', () => {
  const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');
  const a = panel.indexOf('  function audioReady() {');
  const src = panel.slice(a, panel.indexOf('\n  }\n', a) + 4) + '\nreturn audioReady;';
  const run = (isActive: boolean | null) => {
    let made = 0;
    const ATT = { ctx: null as any };
    const window = { AudioContext: class { state = 'running'; constructor() { made++; } } };
    const navigator = isActive == null ? {} : { userActivation: { isActive } };
    new Function('S', 'ATT', 'window', 'navigator', src)({ opts: {} }, ATT, window, navigator)();
    return made;
  };
  it('không có lượt bấm thật → không tạo AudioContext (Chrome không ghi lỗi vào trang Tiện ích)', () => {
    expect(run(false)).toBe(0);
  });
  it('có lượt bấm thật, hoặc trình duyệt không có userActivation → tạo như cũ', () => {
    expect(run(true)).toBe(1);
    expect(run(null)).toBe(1);
  });
});
