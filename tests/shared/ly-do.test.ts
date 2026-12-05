// Câu tạm hoãn ở bảng bên: ngắn, đúng chỗ lỗi, không icon, không lời dặn (người dùng 05/12).
import { describe, expect, it } from 'vitest';
import { gonLyDo, hienLyDo } from '../../src/shared/ly-do';

describe('gonLyDo: làm gọn lý do máy điền bản cũ đã ghi', () => {
  it('“vướng ở bước” chung chung → “Dừng ở bước …”, bỏ icon và lời dặn', () => {
    expect(
      gonLyDo('🤖 vướng ở bước “Giấy tờ đính kèm: Đơn đăng ký + Thông báo xác nhận” – xem dòng báo của lần chạy; sửa xong bỏ tạm hoãn để 🤖 làm lại')
    ).toBe('Dừng ở bước Giấy tờ đính kèm: Đơn đăng ký + Thông báo xác nhận');
  });

  it('đã bấm mà chưa rõ kết quả → nói đúng điều đó, không hướng dẫn bấm nút', () => {
    expect(gonLyDo('🤖 vướng ở bước “Hồ sơ của Quy trình xử lý” – cần bạn xác nhận (đã bấm mà chưa rõ kết quả): chọn TB này, bấm ▶ để hiện nút trả lời')).toBe(
      'Dừng ở bước Hồ sơ của Quy trình xử lý, đã bấm nhưng chưa rõ kết quả'
    );
  });

  it('thửa đã có GCN: giữ chỗ lỗi, bỏ “xem lại rồi bỏ tạm hoãn”', () => {
    expect(gonLyDo('Thửa biến động 74/165: đã có GCN – VBDLIS hỏi “Chọn giấy chứng nhận thực hiện biến động”, tiện ích không nhập thửa này; xem lại rồi bỏ tạm hoãn')).toBe(
      'Thửa biến động 74/165: đã có GCN, VBDLIS hỏi “Chọn giấy chứng nhận thực hiện biến động”, tiện ích không nhập thửa này'
    );
  });

  it('lỗi ký số: bỏ phần hướng dẫn', () => {
    expect(gonLyDo('Lỗi Lưu kho hồ sơ quét: tập tin DDK (đơn đăng ký) chưa được ký số – ký số tập tin, thả lại file rồi bỏ tạm hoãn để 🤖 làm lại')).toBe(
      'Lỗi Lưu kho hồ sơ quét: tập tin DDK (đơn đăng ký) chưa được ký số'
    );
  });

  it('đứng mãi ở một cửa sổ', () => {
    expect(gonLyDo('🤖 đứng ở “cửa sổ “Kết ISO”” – đã tự làm tiếp 2 lần không xong; xem dòng báo của lần chạy, sửa xong bỏ tạm hoãn để 🤖 làm lại')).toBe(
      'Đứng ở cửa sổ “Kết ISO”, đã tự làm tiếp 2 lần không xong'
    );
  });

  it('nhiều lý do nối “ · ”: gọn từng cái; số giấy tờ dài bị che', () => {
    expect(gonLyDo('Lỗi Cập nhật dữ liệu pháp lý: thông tin đăng ký chưa đáp ứng nhóm 1 · CCCD 024076000444 sai – bạn sửa lại')).toBe(
      'Lỗi Cập nhật dữ liệu pháp lý: thông tin đăng ký chưa đáp ứng nhóm 1 · CCCD … sai'
    );
  });

  it('lý do đã gọn thì giữ nguyên; trống thì trống', () => {
    const s = 'Tờ 165 thửa 74 đã có GCN (số phát hành Q 773853): VBDLIS hỏi chọn GCN biến động, chưa nhập thửa này';
    expect(gonLyDo(s)).toBe(s);
    expect(gonLyDo('')).toBe('');
    expect(gonLyDo(undefined)).toBe('');
  });
});

describe('hienLyDo: ghép câu lỗi thật của lần chạy', () => {
  const cu = '🤖 vướng ở bước “Giấy tờ đính kèm: Đơn đăng ký + Thông báo xác nhận” – xem dòng báo của lần chạy; sửa xong bỏ tạm hoãn để 🤖 làm lại';

  it('lý do chỉ có tên bước + có câu lỗi → “bước: lỗi”', () => {
    expect(hienLyDo(cu, 'hàng chờ chưa có file DDK + TBXN của hồ sơ KH2959.07444.150.58 – thả file vào bảng điền rồi bấm lại')).toEqual({
      text: 'Giấy tờ đính kèm: hàng chờ chưa có file DDK + TBXN của hồ sơ KH2959.07444.150.58',
      gop: true,
    });
  });

  it('câu lỗi viết hoa đầu câu → viết thường sau dấu hai chấm; tên riêng (VBDLIS) giữ nguyên', () => {
    expect(hienLyDo(cu, '✗ Trang đang hiện hộp “Chọn quy trình”').text).toBe('Giấy tờ đính kèm: trang đang hiện hộp “Chọn quy trình”');
    expect(hienLyDo(cu, 'VBDLIS báo lỗi').text).toBe('Giấy tờ đính kèm: VBDLIS báo lỗi');
  });

  it('không có câu lỗi → lý do đã gọn', () => {
    expect(hienLyDo(cu, '')).toEqual({ text: 'Dừng ở bước Giấy tờ đính kèm: Đơn đăng ký + Thông báo xác nhận', gop: false });
  });

  it('lý do đã nói rõ lỗi (bản mới) → không ghép thêm', () => {
    const moi = 'Giấy tờ đính kèm: hàng chờ chưa có file DDK + TBXN của hồ sơ KH2959.07444.150.58';
    expect(hienLyDo(moi, 'hàng chờ chưa có file DDK + TBXN của hồ sơ KH2959.07444.150.58')).toEqual({ text: moi, gop: true });
    expect(hienLyDo('Lỗi Cập nhật dữ liệu pháp lý: thông tin đăng ký chưa đáp ứng nhóm 1', 'trang chậm')).toEqual({
      text: 'Lỗi Cập nhật dữ liệu pháp lý: thông tin đăng ký chưa đáp ứng nhóm 1',
      gop: false,
    });
  });

  it('câu lỗi đã mở đầu bằng tên bước → không lặp tên bước', () => {
    expect(hienLyDo(cu, 'Giấy tờ đính kèm chưa tải lên').text).toBe('Giấy tờ đính kèm chưa tải lên');
  });
});
