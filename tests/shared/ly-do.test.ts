// Câu tạm hoãn ở bảng bên: ngắn, đúng chỗ lỗi, không icon, không lời dặn (người dùng 05/12).
import { describe, expect, it } from 'vitest';
import { gonLyDo, hienLyDo, NHOM_HOAN, nhomHoan } from '../../src/shared/ly-do';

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

describe('nhomHoan: gom TB tạm hoãn theo lý do (màn Hoãn)', () => {
  const g = (lyDo: string, by = 'auto') => nhomHoan({ lyDo, by });
  it('các lý do máy điền ghi', () => {
    expect(g('Lỗi Lưu kho hồ sơ quét: tập tin DDK (đơn đăng ký) chưa được ký số')).toBe('kySo');
    expect(g('Thửa biến động (tờ 119 thửa 139): cửa sổ chọn GCN không đóng được')).toBe('gcn');
    expect(g('Đơn không có thửa: tờ 119 thửa 139 đã có GCN (số phát hành AB 123), tờ 12 thửa 6 đã tồn tại trên VBDLIS')).toBe('hetThua');
    expect(g('Tồn tại thửa 137(122): Thửa đất 137(122) đã tồn tại trong lịch sử')).toBe('tonTai');
    expect(g('Hộp hỏi chưa dạy (trang hỏi “Xác nhận”): “Xác nhận: Bạn có muốn cập nhật lại thông tin chủ?”')).toBe('hop');
    expect(g('Hồ sơ của Quy trình xử lý: đã bấm nhưng chưa rõ kết quả')).toBe('chuaRo');
    expect(g('Có nhiều hồ sơ cùng số biên nhận 000.00.00.H00-251204-0001')).toBe('trung');
    expect(g('Số biên nhận … đã dùng cho hồ sơ khác nhưng tìm 2 lần không thấy hồ sơ')).toBe('trung');
    expect(g('Cửa sổ thửa không đóng sau khi bấm Lưu: “Thông báo: Lỗi hệ thống”')).toBe('cuaSo');
    expect(g('Dừng ở bước Người nộp hồ sơ, số giấy tờ, địa chỉ')).toBe('buoc');
    expect(g('Nhập đơn đăng ký: không tự Lưu được cửa sổ thửa')).toBe('buoc');
    expect(g('Cập nhật dữ liệu pháp lý: chờ trang tải xong')).toBe('phapLy');
  });
  it('bạn tự hoãn là nhóm riêng; không lý do → Khác', () => {
    expect(nhomHoan({ lyDo: 'chờ dân bổ sung giấy', by: 'tay' })).toBe('tay');
    expect(nhomHoan({ lyDo: '' })).toBe('khac');
    expect(nhomHoan(null)).toBe('khac');
    expect(g('abc')).toBe('khac');
  });
  it('nhiều lý do: theo lý do mới nhất (sau cùng)', () => {
    expect(g('Thửa biến động (tờ 1 thửa 2): cửa sổ chọn GCN không đóng được · Hộp hỏi chưa dạy (trang hỏi “Thông báo”)')).toBe('hop');
  });
  it('mỗi nhóm có tên, không trùng khóa', () => {
    const ks = NHOM_HOAN.map((n) => n.k);
    expect(new Set(ks).size).toBe(ks.length);
    expect(NHOM_HOAN.every((n) => n.label.length > 0)).toBe(true);
  });
});
