// Hộp “THÔNG BÁO” trống của VBDLIS (06/12, TB 1205 + 1246): luật BLANK_DLG trong panel.js chỉ khớp hộp không có chữ nội dung.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');
const npLib = readFileSync(new URL('../../src/legacy/np-lib.js', import.meta.url), 'utf8');

const line = /const BLANK_DLG = (\{.*\});/.exec(panel);
if (!line) throw new Error('không thấy BLANK_DLG trong panel.js');
const rule = new Function(`return ${line[1]}`)() as { re: string; btn: string[]; sole: boolean };
const re = new RegExp(rule.re);

// như norm của filler.js: bỏ dấu, chữ thường, gộp khoảng trắng
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[*:：?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('hộp Thông báo trống', () => {
  it('khớp hộp chỉ có tiêu đề và một nút (chữ dính liền, có dấu ×)', () => {
    for (const t of ['Thông báoĐồng ý', '× Thông báo  Đồng ý', 'THÔNG BÁO ĐỒNG Ý', 'Thông báo OK'])
      expect(re.test(norm(t)), t).toBe(true);
  });
  it('không khớp hộp có chữ nội dung hay hộp hỏi', () => {
    for (const t of [
      'Thông báo Thửa đất đã tồn tại Đồng ý',
      'Thông báo Lưu hồ sơ thành công Đồng ý',
      'Xác nhận Bạn có thật sự muốn thêm mới hồ sơ hay không? Đồng ý Không',
      'Thông báo Đồng ý Không',
    ])
      expect(re.test(norm(t)), t).toBe(false);
  });
  it('chỉ bấm khi hộp có đúng một nút', () => {
    expect(rule.sole).toBe(true);
  });
  it('nằm trong bộ trả lời hộp của Tự động hết', () => {
    expect(/const AUTO_DIALOGS = \[[^\]]*BLANK_DLG,?\s*\]/s.test(panel)).toBe(true);
  });
  it('bước Hộ gia đình của np-lib bấm lại khi cửa sổ không mở', () => {
    expect(npLib).toMatch(/for \(let k = 0; k < 3 && !hm; k\+\+\)/);
  });
});
