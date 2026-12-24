// Phân bổ "Đã đóng / Còn thiếu" cho từng hóa đơn trên Bảng thu tiền — hàm thuần, không đụng DB.
type OID = { toString(): string } | string;

export interface ButToanLean {
  _id: OID; khachThue: OID; loai: string; soTien: number; hoaDon?: OID | null; ngayTao: Date;
  /** Ngày phát sinh thực tế (ngày nộp tiền); thiếu thì dùng ngayTao. */
  ngayGhiNhan?: Date | null;
  thanhToan?: OID | null;
  /** Hóa đơn mà khoản thu (bút toán thanhToan) được ghi cho, lấy từ ThanhToan.hoaDon; null = thu chung cho khách. */
  hoaDonThu?: string | null;
}

const ngayGhi = (b: ButToanLean) => new Date(b.ngayGhiNhan ?? b.ngayTao).getTime();

/**
 * Đã đóng / bỏ qua / còn thiếu cho một hóa đơn trong sổ của khách (bút toán sắp theo ngayTao = thứ tự nhập).
 *
 * Mặc định khoản thu tính cho hóa đơn đang mở lúc nhập vào app (sau hóa đơn đó, trước hóa đơn kế tiếp).
 *
 * Ngoại lệ "nhập muộn": khoản thu ghi cho một hóa đơn cũ hơn, có ngày nộp TRƯỚC khi lập hóa đơn đang mở,
 * nhưng nhập vào app SAU đó (VD: nộp tiền tháng 11 ngày 28/11, đến 24/12 mới nhập, khi đã có hóa đơn tháng 12).
 * Khoản này được đặt lại vào kỳ của hóa đơn đang mở tại ngày nộp (không sớm hơn hóa đơn nó ghi cho).
 * Các hóa đơn lập sau ngày nộp nhưng trước khi nhập đã chụp khoản nợ đó vào "Nợ kỳ trước" — với chúng,
 * khoản này là `noDaTraMuon`: giảm "Nợ kỳ trước"/"Cần đóng" khi hiển thị, không tính là "Đã đóng".
 */
export function tinhDaDong(hoaDonId: string, butToans: ButToanLean[], canDong: number, noKyTruoc: number) {
  const idx = butToans.findIndex((b) => b.loai === 'hoaDon' && String(b.hoaDon) === hoaDonId);
  if (idx < 0) return { daDong: 0, boQua: 0, conThieu: canDong, noDaTraMuon: 0 };

  const viTriHoaDon = new Map<string, number>();
  butToans.forEach((b, i) => { if (b.loai === 'hoaDon' && b.hoaDon) viTriHoaDon.set(String(b.hoaDon), i); });

  /** Vị trí hóa đơn mà khoản thu ở vị trí p thực sự thuộc kỳ của nó. */
  const kyCuaKhoanThu = (p: number) => {
    let mo = -1;
    for (let k = p - 1; k >= 0; k--) if (butToans[k].loai === 'hoaDon') { mo = k; break; }
    const b = butToans[p];
    const ghiCho = b.hoaDonThu ? viTriHoaDon.get(b.hoaDonThu) : undefined;
    if (mo < 0 || ghiCho === undefined || ghiCho >= mo || ngayGhi(b) >= ngayGhi(butToans[mo])) return mo;
    let theoNgay = ghiCho;
    for (let k = ghiCho + 1; k < mo; k++) {
      if (butToans[k].loai === 'hoaDon' && ngayGhi(butToans[k]) <= ngayGhi(b)) theoNgay = k;
    }
    return theoNgay;
  };

  let daDong = 0;
  let boQua = 0;
  let bienDong = 0;
  let noDaTraMuon = 0;
  // Tiền thừa giữ lại (hóa đơn không khấu trừ): hoàn cho khách từ khoản này không làm khách nợ thêm
  let giuLai = Math.max(0, noKyTruoc - butToans.slice(0, idx).reduce((s, b) => s + b.soTien, 0));

  let trongKy = true; // còn trong khoảng [hóa đơn này, hóa đơn kế tiếp)
  for (let i = idx + 1; i < butToans.length; i++) {
    const b = butToans[i];
    if (b.loai === 'hoaDon') { trongKy = false; continue; }

    if (b.loai === 'thanhToan') {
      const ky = kyCuaKhoanThu(i);
      if (ky === idx) {
        daDong += -b.soTien;
        bienDong += b.soTien;
      } else if (ky < idx) {
        // Nộp trước khi lập hóa đơn này nhưng nhập sau: trả phần nợ đã nằm trong "Nợ kỳ trước"
        noDaTraMuon += -b.soTien;
        bienDong += b.soTien;
      }
      continue;
    }

    if (!trongKy) continue;
    if (b.loai === 'boQuaTienThua') boQua += b.soTien;
    if (b.loai === 'hoanTien') {
      const tuGiuLai = Math.min(giuLai, b.soTien);
      giuLai -= tuGiuLai;
      bienDong += b.soTien - tuGiuLai;
    } else {
      bienDong += b.soTien;
    }
  }
  // Không trừ quá phần nợ kỳ trước đã chụp trên hóa đơn
  noDaTraMuon = Math.min(noDaTraMuon, Math.max(0, noKyTruoc));
  return { daDong, boQua, conThieu: canDong + bienDong, noDaTraMuon };
}
