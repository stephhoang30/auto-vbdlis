// (07/12) số bản tự tăng lúc build (src/build/so-ban.mjs): 1.0.0 → 1.0.1 → … → 1.0.9 → 1.1.0 → … → 1.1.9 → 1.2.0
import { describe, expect, it } from 'vitest';
import { banBuild, banSau } from '../../src/build/so-ban.mjs';

describe('số bản', () => {
  it('bản sau: số cuối 0–9, hết 9 thì sang số giữa', () => {
    expect(banSau('1.0.0')).toBe('1.0.1');
    expect(banSau('1.0.8')).toBe('1.0.9');
    expect(banSau('1.0.9')).toBe('1.1.0');
    expect(banSau('1.1.0')).toBe('1.1.1');
    expect(banSau('1.1.9')).toBe('1.2.0');
  });
  it('build đầu → đúng số gốc (cả khi trên đĩa là số kiểu cũ)', () => {
    expect(banBuild('a', null, '1.0.0')).toBe('1.0.0');
    expect(banBuild('a', { id: 'x', version: '1.26.1207.542' }, '1.0.0')).toBe('1.0.0');
    expect(banBuild('a', { id: 'x', version: '1.0.0.2' }, '1.0.0')).toBe('1.0.0');
  });
  it('nội dung đổi → bản sau, không đổi → giữ', () => {
    expect(banBuild('b', { id: 'a', version: '1.0.0' }, '1.0.0')).toBe('1.0.1');
    expect(banBuild('c', { id: 'b', version: '1.0.9' }, '1.0.0')).toBe('1.1.0');
    expect(banBuild('b', { id: 'b', version: '1.0.3' }, '1.0.0')).toBe('1.0.3');
  });
  it('gốc lớn hơn bản trên đĩa → lấy gốc', () => {
    expect(banBuild('d', { id: 'c', version: '1.1.4' }, '2.0.0')).toBe('2.0.0');
  });
});
