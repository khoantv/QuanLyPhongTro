import 'server-only';

/**
 * Mật khẩu mặc định cho tài khoản khách thuê, đọc từ biến môi trường KHACH_THUE_MAT_KHAU_MAC_DINH.
 * Trả về null khi chưa cấu hình hoặc ngắn hơn 6 ký tự (khi đó không tự tạo tài khoản).
 */
export function matKhauMacDinhKhachThue(): string | null {
  const v = process.env.KHACH_THUE_MAT_KHAU_MAC_DINH?.trim();
  return v && v.length >= 6 ? v : null;
}
