// (08/12) file đơn (DDK) chưa ký số: báo ngay lúc thả file vào bảng bên (đợt 07/12: 11 đơn Phần 5 chưa ký, VBDLIS chỉ báo ở bước Lưu kho)
import { describe, expect, it } from 'vitest';
import { pdfSigned } from '../../src/data';

describe('file đơn chưa ký số', () => {
  const enc = (s: string) => new TextEncoder().encode(s);
  it('PDF có /ByteRange là đã ký', () => {
    expect(pdfSigned(enc('%PDF-1.7\n1 0 obj<</Type/Sig/ByteRange [0 100 200 300]/Contents <00>>>endobj'))).toBe(true);
  });
  it('không có /ByteRange (hoặc chỉ có chữ gần giống) là chưa ký', () => {
    expect(pdfSigned(enc('%PDF-1.4\n1 0 obj<</Type/Page>>endobj'))).toBe(false);
    expect(pdfSigned(enc('/ByteRang /Byte Range ByteRange'))).toBe(false);
  });
});
