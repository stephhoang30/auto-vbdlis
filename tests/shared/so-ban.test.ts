// (07/12) số bản tự đóng lúc build (src/build/so-ban.mjs)
import { describe, expect, it } from 'vitest';
import { banBuild, soBan } from '../../src/build/so-ban.mjs';

describe('số bản', () => {
  it('theo giờ build, mỗi phần là số Chrome nhận (≤ 65535, không số 0 đầu)', () => {
    const b = soBan(new Date(2026, 11, 7, 3, 18));
    expect(b).toEqual({ version: '1.26.1207.318', version_name: '07/12 03:18' });
    for (const x of soBan(new Date(2099, 11, 31, 23, 59)).version.split('.')) {
      expect(Number(x)).toBeLessThanOrEqual(65535);
      expect(x).toBe(String(Number(x)));
    }
  });
  it('tăng dần theo thời gian', () => {
    const so = (d: Date) => soBan(d).version.split('.').map(Number);
    const a = so(new Date(2026, 11, 7, 23, 59));
    const b = so(new Date(2026, 11, 8, 0, 0));
    const c = so(new Date(2027, 0, 1, 0, 0));
    const lon = (x: number[], y: number[]) => {
      for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
      return false;
    };
    expect(lon(b, a)).toBe(true);
    expect(lon(c, b)).toBe(true);
    expect(lon(a, [1, 0, 0])).toBe(true);
  });
  it('nội dung không đổi thì giữ số cũ, đổi thì đóng số mới', () => {
    const cu = { id: 'abc', version: '1.26.1207.318', version_name: '07/12 03:18' };
    const d = new Date(2026, 11, 7, 9, 5);
    expect(banBuild('abc', cu, d)).toEqual({ version: '1.26.1207.318', version_name: '07/12 03:18' });
    expect(banBuild('xyz', cu, d)).toEqual({ version: '1.26.1207.905', version_name: '07/12 09:05' });
    expect(banBuild('abc', { id: 'abc', version: '1.0.0' }, d).version).toBe('1.26.1207.905');
    expect(banBuild('abc', null, d).version).toBe('1.26.1207.905');
  });
});
