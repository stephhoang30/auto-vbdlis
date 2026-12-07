// Bảng bên chọn tùy chọn của cửa sổ nào (thường = tbOpts, ẩn danh = tbOptsAn).
import { describe, expect, it } from 'vitest';
import { panelIncog } from '../../src/shared/window';

describe('panelIncog', () => {
  it('cửa sổ ẩn danh chưa có máy điền (vừa tải lại tiện ích): vẫn là ẩn danh dù ngữ cảnh trang báo thường', () => {
    expect(panelIncog(true, null, false)).toBe(true);
  });

  it('cửa sổ thường: là thường', () => {
    expect(panelIncog(false, null, false)).toBe(false);
    expect(panelIncog(false, false, false)).toBe(false);
  });

  it('cửa sổ chứa bảng quyết định trước tab máy điền', () => {
    expect(panelIncog(true, false, false)).toBe(true);
    expect(panelIncog(false, true, false)).toBe(false);
  });

  it('chưa biết cửa sổ: theo tab máy điền, rồi theo ngữ cảnh trang', () => {
    expect(panelIncog(null, true, false)).toBe(true);
    expect(panelIncog(null, false, true)).toBe(false);
    expect(panelIncog(null, null, true)).toBe(true);
    expect(panelIncog(null, null, false)).toBe(false);
  });
});
