// Thẻ Tạm hoãn / Cần bạn ở bảng bên (người dùng 11/12: ngắn gọn, đúng trọng tâm, có thứ tự, thân thiện): tiêu đề, một câu, các dòng nhãn và giá trị
import { describe, expect, it } from 'vitest';
import { cau, dongMay, nutMay, thongBaoHoan } from '../../src/shared/thong-bao';

const tb = (lyDo: string, loi = '', by = 'auto') => thongBaoHoan(lyDo, loi, by);

describe('thongBaoHoan', () => {
  it('ảnh người dùng gửi: hồ sơ đang mở mà VBDLIS hiện hộp chọn GCN', () => {
    expect(tb('Hồ sơ đang mở: trang đang hiện hộp “Chọn giấy chứng nhận thực hiện biến động”')).toEqual({
      tieuDe: 'Thửa đã có GCN',
      cau: 'VBDLIS mở cửa sổ chọn GCN biến động nên chưa làm tiếp được.',
      dong: [],
    });
  });

  it('thửa đã có GCN, lý do bản cũ có số GCN', () => {
    expect(tb('Tờ 139 thửa 119 đã có GCN (số phát hành Q 773853, số vào sổ H00147, ngày vào sổ 01/10/1999): VBDLIS hỏi chọn GCN biến động, chưa nhập thửa này')).toEqual({
      tieuDe: 'Thửa đã có GCN',
      cau: 'VBDLIS hỏi chọn GCN biến động nên chưa nhập thửa này.',
      dong: [
        { nhan: 'Thửa', giaTri: 'Tờ 139 thửa 119' },
        { nhan: 'GCN', giaTri: 'Q 773853' },
        { nhan: 'Vào sổ', giaTri: 'H00147, 01/10/1999' },
      ],
    });
    expect(tb('🤖 Thửa biến động 74/165: đã có GCN – VBDLIS hỏi “Chọn giấy chứng nhận thực hiện biến động”, tiện ích không nhập thửa này; xem lại rồi bỏ tạm hoãn').dong[0]).toEqual({
      nhan: 'Thửa',
      giaTri: 'Tờ 165 thửa 74',
    });
    expect(tb('Thửa biến động (tờ 119 thửa 139): cửa sổ chọn GCN không đóng được').cau).toBe('Không đóng được cửa sổ chọn GCN biến động.');
  });

  it('đơn không có thửa: mỗi thửa một dòng, nói rõ vì sao', () => {
    expect(tb('Đơn không có thửa: tờ 119 thửa 139 đã có GCN (số phát hành AB 123, số vào sổ H001), tờ 12 thửa 6 đã tồn tại trên VBDLIS')).toEqual({
      tieuDe: 'Đơn chưa có thửa nào',
      cau: 'Cả 2 thửa đều không nhập được.',
      dong: [
        { nhan: 'Tờ 119 thửa 139', giaTri: 'Đã có GCN AB 123' },
        { nhan: 'Tờ 12 thửa 6', giaTri: 'Đã có trên VBDLIS' },
      ],
    });
    expect(tb('Đơn không có thửa: VBDLIS không nhận tờ 119 thửa 139')).toEqual({
      tieuDe: 'Đơn chưa có thửa nào',
      cau: 'Thửa của hồ sơ không nhập được.',
      dong: [{ nhan: 'Tờ 119 thửa 139', giaTri: 'VBDLIS không nhận' }],
    });
    expect(tb('Đơn không có thửa: tờ 12 thửa 6 trùng trong TB').dong[0].giaTri).toBe('Trùng thửa khác trong TB');
  });

  it('chưa ký số: nói đúng tệp nào', () => {
    expect(tb('Lỗi Lưu kho hồ sơ quét: tập tin DDK (đơn đăng ký) chưa được ký số – ký số tập tin, thả lại file rồi bỏ tạm hoãn để 🤖 làm lại')).toEqual({
      tieuDe: 'Tệp chưa ký số',
      cau: 'Đơn đăng ký (DDK) chưa có chữ ký số.',
      dong: [],
    });
    expect(tb('Lỗi Lưu kho hồ sơ quét: tập tin TBXN chưa được ký số').cau).toBe('Thông báo xác nhận (TBXN) chưa có chữ ký số.');
  });

  it('hộp hỏi chưa gặp: chỉ hiện câu của hộp', () => {
    expect(tb('Hộp hỏi chưa dạy (trang hỏi “Xác nhận”): “Xác nhận: Bạn có muốn cập nhật lại thông tin chủ?”')).toEqual({
      tieuDe: 'VBDLIS hỏi một câu chưa gặp',
      cau: '“Bạn có muốn cập nhật lại thông tin chủ?”',
      dong: [],
    });
  });

  it('thửa đã tồn tại', () => {
    expect(tb('Tồn tại thửa 137/122 (đã tồn tại trong lịch sử): VBDLIS hỏi “Thửa đất 137(122) đã tồn tại trong lịch sử. Bạn có thật sự muốn tiếp tục thực hiện hay không?” – tiện ích bấm “Không”')).toEqual({
      tieuDe: 'Thửa đã có trên VBDLIS',
      cau: 'VBDLIS báo thửa này đã tồn tại trong lịch sử.',
      dong: [{ nhan: 'Thửa', giaTri: 'Tờ 122 thửa 137' }],
    });
  });

  it('đã bấm chưa rõ kết quả, trùng số biên nhận, cửa sổ không đóng, làm lại nhiều lần', () => {
    expect(tb('Hồ sơ của Quy trình xử lý: đã bấm nhưng chưa rõ kết quả')).toEqual({
      tieuDe: 'Chưa rõ đã xong chưa',
      cau: 'Đã bấm nhưng VBDLIS chưa báo kết quả.',
      dong: [{ nhan: 'Bước', giaTri: 'Hồ sơ của Quy trình xử lý' }],
    });
    expect(tb('đã bấm Lưu hồ sơ, chưa thấy “Lưu hồ sơ thành công” – kiểm tra trên VBDLIS (hồ sơ có thể đã có)').cau).toBe('Đã bấm Lưu hồ sơ nhưng VBDLIS chưa báo thành công.');
    expect(tb('có nhiều hồ sơ cùng số biên nhận (trùng?) – bạn xem trên VBDLIS, xong bỏ tạm hoãn').tieuDe).toBe('Trùng số biên nhận');
    expect(tb('Số biên nhận … đã dùng cho hồ sơ khác nhưng tìm 2 lần không thấy hồ sơ trong danh sách của tài khoản này (máy / tài khoản khác đã tạo?)')).toEqual({
      tieuDe: 'Số biên nhận đã được dùng',
      cau: 'Số biên nhận đã gắn với hồ sơ khác mà tài khoản này không thấy hồ sơ đó.',
      dong: [{ nhan: 'Đã tìm', giaTri: '2 lần' }],
    });
    expect(tb('Cửa sổ thửa không đóng sau khi bấm Lưu: “Thông báo: Diện tích không hợp lệ”')).toEqual({
      tieuDe: 'Cửa sổ chưa đóng sau khi Lưu',
      cau: 'VBDLIS báo: “Diện tích không hợp lệ”',
      dong: [],
    });
    expect(tb('Dừng ở bước Người nộp hồ sơ, tự làm lại 3 lần không qua')).toEqual({
      tieuDe: 'Làm lại nhiều lần chưa qua',
      cau: 'Chưa làm tiếp được.',
      dong: [
        { nhan: 'Bước', giaTri: 'Người nộp hồ sơ' },
        { nhan: 'Đã thử', giaTri: '3 lần' },
      ],
    });
  });

  it('vướng ở một bước: chuyện gì, vì sao, ở bước nào', () => {
    expect(tb('🤖 vướng ở bước “Người nộp hồ sơ, số giấy tờ, địa chỉ” – xem dòng báo của lần chạy; sửa xong bỏ tạm hoãn để 🤖 làm lại', 'không thấy ô Số giấy tờ')).toEqual({
      tieuDe: 'Chưa làm tiếp được',
      cau: 'Không thấy ô Số giấy tờ.',
      dong: [{ nhan: 'Bước', giaTri: 'Người nộp hồ sơ, số giấy tờ, địa chỉ' }],
    });
    expect(tb('Nhập đơn đăng ký: đang mở Thêm mới thửa đất – đóng cửa sổ đó rồi bấm “Chạy cả TB” lại').cau).toBe('Còn cửa sổ Thêm mới thửa đất đang mở.');
  });

  it('nhiều lý do: theo lý do mới nhất; bạn tự hoãn: giữ câu bạn gõ', () => {
    expect(tb('Lỗi Lưu kho hồ sơ quét: tập tin DDK chưa được ký số · Hộp hỏi chưa dạy (trang hỏi “Thông báo”)').tieuDe).toBe('VBDLIS hỏi một câu chưa gặp');
    expect(tb('chờ dân bổ sung giấy', '', 'tay')).toEqual({ tieuDe: 'Bạn tạm hoãn', cau: 'Chờ dân bổ sung giấy.', dong: [] });
    expect(tb('', '', 'tay')).toEqual({ tieuDe: 'Bạn tạm hoãn', cau: '', dong: [] });
  });

  it('câu lỗi của lần chạy không gộp được thì thêm một dòng', () => {
    const x = tb('Lỗi Lưu kho hồ sơ quét: tập tin DDK chưa được ký số', 'Hết thời gian chờ');
    expect(x.dong).toEqual([{ nhan: 'Lần chạy cuối', giaTri: 'Hết thời gian chờ.' }]);
  });
});

describe('dòng của máy điền', () => {
  it('bỏ icon, bỏ “TB – tên:” ở đầu, mỗi vế một câu, bỏ câu máy tự kể', () => {
    expect(dongMay('⏸ TB 945 – Trần Thị Bình: thửa 139/119 đã có GCN → ⏸ đã tạm hoãn TB 945 – 🤖 làm TB khác.')).toBe('Thửa 139/119 đã có GCN.');
    expect(dongMay('trang đang hiện hộp “Thông báo” – bạn trả lời hộp đó trước rồi bấm “▶ Chạy cả TB”')).toBe('VBDLIS đang hiện hộp “Thông báo”. Bạn trả lời hộp đó trước rồi bấm “Chạy cả TB”.');
    expect(dongMay('TB 945 đang TẠM HOÃN (Trùng thửa) – giải quyết xong thì bấm nút dưới để bỏ tạm hoãn và chạy')).toBe('TB 945 đang tạm hoãn (Trùng thửa). Giải quyết xong thì bấm nút dưới để bỏ tạm hoãn và chạy.');
  });
  it('chữ nút gọn', () => {
    expect(nutMay('▶ Bỏ tạm hoãn, chạy TB 945')).toBe('Bỏ hoãn và chạy');
    expect(nutMay('Đồng ý, làm tiếp')).toBe('Đồng ý, làm tiếp');
  });
  it('cau: viết hoa đầu, chấm cuối, không chấm thừa', () => {
    expect(cau('xong rồi')).toBe('Xong rồi.');
    expect(cau('Xong rồi.')).toBe('Xong rồi.');
    expect(cau('“Bạn có muốn?”')).toBe('“Bạn có muốn?”');
    expect(cau('')).toBe('');
  });
});
