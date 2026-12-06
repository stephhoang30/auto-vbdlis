// (07/12) bộ đo chỗ máy điền tốn thời gian: sleep + waitUntil ghi theo chỗ gọi, build đánh mã bản engine.js.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildEngine } from '../../src/engine/patches.mjs';

const panel = readFileSync('src/legacy/panel.js', 'utf8');
const bridge = readFileSync('src/engine/bridge.js', 'utf8');

describe('đo thời gian máy điền', () => {
  it('sleep ghi ngủ cố định, waitUntil ghi lúc chờ (cả khi hết giờ / bấm Dừng)', () => {
    expect(panel).toMatch(/const sleep = \(ms\) => \(doCho\('ngu', ms \* speedK\(\)\), new Promise/);
    expect(panel).toMatch(/const xong = \(v\) => \(doCho\('cho', Date\.now\(\) - t0, 2\), v\);/);
    expect(panel.match(/return xong\((true|false)\);/g)?.length).toBe(3);
  });
  it('chỉ đo lúc Tự động chạy; gộp vào vdnDo theo mã bản', () => {
    expect(panel).toMatch(/if \(!S \|\| !S\.running \|\| !\(ms > 0\)\) return;/);
    expect(panel).toMatch(/r\.vdnDo\.ban === VDN_BAN \? r\.vdnDo :/);
  });
  it('build thay mã bản vào engine.js', () => {
    const eng = buildEngine(panel, bridge);
    expect(eng).toContain("const VDN_BAN = '__VDN_BAN__';");
    expect(readFileSync('build.mjs', 'utf8')).toMatch(/eng = eng\.replace\("'__VDN_BAN__'", JSON\.stringify\(ban\)\);/);
  });
});
