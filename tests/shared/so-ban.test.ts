// (07/12) số bản tự tăng lúc build (src/build/so-ban.mjs)
import { describe, expect, it } from 'vitest';
import { banBuild } from '../../src/build/so-ban.mjs';

describe('số bản', () => {
  it('build đầu của bản phát hành → đúng số gốc', () => {
    expect(banBuild('a', null, '1.0.0')).toBe('1.0.0');
    expect(banBuild('a', { id: 'x', version: '1.26.1207.542' }, '1.0.0')).toBe('1.0.0');
  });
  it('nội dung đổi → tăng số thứ tư, không đổi → giữ', () => {
    expect(banBuild('b', { id: 'a', version: '1.0.0' }, '1.0.0')).toBe('1.0.0.1');
    expect(banBuild('c', { id: 'b', version: '1.0.0.1' }, '1.0.0')).toBe('1.0.0.2');
    expect(banBuild('b', { id: 'b', version: '1.0.0.1' }, '1.0.0')).toBe('1.0.0.1');
    expect(banBuild('a', { id: 'a', version: '1.0.0' }, '1.0.0')).toBe('1.0.0');
  });
  it('lên bản phát hành mới → đếm lại', () => {
    expect(banBuild('d', { id: 'c', version: '1.0.0.7' }, '1.1.0')).toBe('1.1.0');
    expect(banBuild('d', { id: 'c', version: '1.0.0.7' }, '1.0')).toBe('1.0');
  });
});
