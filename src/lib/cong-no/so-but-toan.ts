import mongoose from 'mongoose';
import GiaoDichCongNo from '@/models/GiaoDichCongNo';
import ThanhToan from '@/models/ThanhToan';
import { tinhDaDong, type ButToanLean } from '@/lib/tinh-da-dong';

type OID = mongoose.Types.ObjectId;

/** Sổ bút toán (chưa hủy) theo khách, sắp theo thứ tự nhập, kèm hóa đơn mà mỗi khoản thu được ghi cho. */
export async function taiButToanTheoKhach(khachIds: Array<string | OID>): Promise<Map<string, ButToanLean[]>> {
  const butToans = await GiaoDichCongNo.find({ khachThue: { $in: khachIds }, daHuy: false })
    .select('khachThue loai soTien hoaDon thanhToan ngayTao ngayGhiNhan')
    .sort({ ngayTao: 1, _id: 1 })
    .lean<ButToanLean[]>();
  const ttIds = butToans.filter((b) => b.loai === 'thanhToan' && b.thanhToan).map((b) => b.thanhToan!);
  const hoaDonCuaTT = new Map(
    (await ThanhToan.find({ _id: { $in: ttIds } }).select('hoaDon').lean<Array<{ _id: OID; hoaDon?: OID | null }>>())
      .map((t) => [String(t._id), t.hoaDon ? String(t.hoaDon) : null]),
  );
  const theoKhach = new Map<string, ButToanLean[]>();
  for (const b of butToans) {
    if (b.loai === 'thanhToan') b.hoaDonThu = b.thanhToan ? hoaDonCuaTT.get(String(b.thanhToan)) ?? null : null;
    const k = String(b.khachThue);
    if (!theoKhach.has(k)) theoKhach.set(k, []);
    theoKhach.get(k)!.push(b);
  }
  return theoKhach;
}

/**
 * Phần "Nợ kỳ trước" của hóa đơn đã được trả bằng khoản thu nộp trước khi lập hóa đơn nhưng nhập vào app sau
 * (xem tinhDaDong). Dùng để hiển thị nợ kỳ trước / tổng cần thanh toán đúng thực tế; không sửa dữ liệu hóa đơn.
 */
export async function noDaTraMuonCuaHoaDon(hoaDon: {
  _id: string | OID; khachThue: string | OID; noKyTruoc?: number; tongTien: number; tongCanThanhToan?: number;
}): Promise<number> {
  const noKyTruoc = hoaDon.noKyTruoc ?? 0;
  if (noKyTruoc <= 0) return 0;
  const so = (await taiButToanTheoKhach([hoaDon.khachThue])).get(String(hoaDon.khachThue)) ?? [];
  const canDong = hoaDon.tongCanThanhToan ?? hoaDon.tongTien + noKyTruoc;
  return tinhDaDong(String(hoaDon._id), so, canDong, noKyTruoc).noDaTraMuon;
}

interface HoaDonCoNo {
  _id: unknown;
  noKyTruoc?: number;
  tongTien: number;
  tongCanThanhToan?: number;
}

/**
 * Trả bản sao các hóa đơn với "Nợ kỳ trước" / "Tổng cần thanh toán" đã trừ phần nợ được trả bằng khoản thu
 * nộp trước khi lập hóa đơn nhưng nhập muộn (xem tinhDaDong). Chỉ để hiển thị — không ghi vào DB.
 * `layKhach` trả id khách của hóa đơn. Lỗi khi đọc sổ thì giữ nguyên số đã lưu.
 */
export async function apDungNoTraMuon<T extends HoaDonCoNo>(
  hoaDons: T[],
  layKhach: (h: T) => unknown,
): Promise<Array<T & { noDaTraMuon?: number }>> {
  const canXet = hoaDons.filter((h) => (h.noKyTruoc ?? 0) > 0 && layKhach(h));
  if (canXet.length === 0) return hoaDons;
  try {
    const khachIds = [...new Set(canXet.map((h) => String(layKhach(h))))];
    const so = await taiButToanTheoKhach(khachIds);
    return hoaDons.map((h) => {
      const khach = layKhach(h);
      const noKyTruoc = h.noKyTruoc ?? 0;
      if (noKyTruoc <= 0 || !khach) return h;
      const canDong = h.tongCanThanhToan ?? h.tongTien + noKyTruoc;
      const tru = tinhDaDong(String(h._id), so.get(String(khach)) ?? [], canDong, noKyTruoc).noDaTraMuon;
      return tru > 0 ? { ...h, noKyTruoc: noKyTruoc - tru, tongCanThanhToan: canDong - tru, noDaTraMuon: tru } : h;
    });
  } catch (err) {
    console.error('Không tính được nợ trả muộn:', err);
    return hoaDons;
  }
}

/** Id khách của hóa đơn, kể cả khi `khachThue` đã populate. */
export const khachCuaHoaDon = (h: { khachThue?: unknown }) => {
  const k = h.khachThue as { _id?: unknown } | string | null | undefined;
  if (!k) return null;
  return typeof k === 'object' && '_id' in k ? k._id : k;
};
