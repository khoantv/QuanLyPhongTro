import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import HoaDon from '@/models/HoaDon';
import ThanhToan from '@/models/ThanhToan';
import mongoose from 'mongoose';
import { tinhConLaiDenHoaDon } from '@/lib/cong-no';
import { noDaTraMuonCuaHoaDon } from '@/lib/cong-no/so-but-toan';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    
    const { id: hoaDonId } = await params;
    
    if (!hoaDonId) {
      return NextResponse.json(
        { success: false, message: 'ID hóa đơn không hợp lệ' },
        { status: 400 }
      );
    }

    // Lấy thông tin hóa đơn với populate
    const hoaDon = await HoaDon.findById(hoaDonId)
      // Link công khai: chỉ trả các trường cần hiển thị, không lộ CCCD / thông tin cá nhân khác
      .populate('hopDong', 'maHopDong')
      .populate('phong', 'maPhong')
      .populate('khachThue', 'hoTen')
      .lean<Record<string, unknown> & { _id: mongoose.Types.ObjectId; khachThue: { _id: mongoose.Types.ObjectId } | null; ngayTao: Date }>();

    if (!hoaDon) {
      return NextResponse.json(
        { success: false, message: 'Không tìm thấy hóa đơn' },
        { status: 404 }
      );
    }

    // Lấy lịch sử thanh toán của hóa đơn này
    const thanhToanList = await ThanhToan.find({ hoaDon: hoaDonId })
      .sort({ ngayThanhToan: -1 })
      .lean();

    // Tổng còn phải trả tính cả nợ kỳ trước (dùng cho "Còn lại" và mã QR)
    const tongConLai = hoaDon.khachThue ? await tinhConLaiDenHoaDon({ _id: hoaDon._id, khachThue: hoaDon.khachThue, ngayTao: hoaDon.ngayTao }) : 0;

    // Nợ kỳ trước chụp lúc lập hóa đơn; trừ phần đã trả bằng khoản thu nộp trước khi lập nhưng nhập muộn
    const h = hoaDon as unknown as { noKyTruoc?: number; tongTien: number; tongCanThanhToan?: number };
    const noDaTraMuon = hoaDon.khachThue
      ? await noDaTraMuonCuaHoaDon({ _id: hoaDon._id, khachThue: hoaDon.khachThue._id, noKyTruoc: h.noKyTruoc, tongTien: h.tongTien, tongCanThanhToan: h.tongCanThanhToan })
      : 0;
    const hienThi = noDaTraMuon > 0
      ? {
          noKyTruoc: (h.noKyTruoc ?? 0) - noDaTraMuon,
          tongCanThanhToan: (h.tongCanThanhToan ?? h.tongTien + (h.noKyTruoc ?? 0)) - noDaTraMuon,
        }
      : {};

    return NextResponse.json({
      success: true,
      data: {
        hoaDon: { ...hoaDon, ...hienThi, tongConLai },
        thanhToanList
      }
    });

  } catch (error) {
    console.error('Error fetching public invoice:', error);
    return NextResponse.json(
      { success: false, message: 'Có lỗi xảy ra khi tải thông tin hóa đơn' },
      { status: 500 }
    );
  }
}
