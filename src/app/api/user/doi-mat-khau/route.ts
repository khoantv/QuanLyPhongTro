import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import NguoiDung from '@/models/NguoiDung';

const DO_DAI_TOI_THIEU = 6;

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const matKhauHienTai = typeof body.matKhauHienTai === 'string' ? body.matKhauHienTai : '';
    const matKhauMoi = typeof body.matKhauMoi === 'string' ? body.matKhauMoi : '';

    if (!matKhauHienTai || !matKhauMoi) {
      return NextResponse.json({ error: 'Vui lòng nhập đủ mật khẩu hiện tại và mật khẩu mới' }, { status: 400 });
    }
    if (matKhauMoi.length < DO_DAI_TOI_THIEU) {
      return NextResponse.json({ error: `Mật khẩu mới phải có ít nhất ${DO_DAI_TOI_THIEU} ký tự` }, { status: 400 });
    }
    if (matKhauMoi === matKhauHienTai) {
      return NextResponse.json({ error: 'Mật khẩu mới phải khác mật khẩu hiện tại' }, { status: 400 });
    }

    await dbConnect();
    const user = await NguoiDung.findOne({ email: session.user.email }).select('+matKhau +password');
    if (!user) {
      return NextResponse.json({ error: 'Không tìm thấy tài khoản' }, { status: 404 });
    }

    const dung = await user.comparePassword(matKhauHienTai);
    if (!dung) {
      return NextResponse.json({ error: 'Mật khẩu hiện tại không đúng' }, { status: 400 });
    }

    // Đặt cả 2 trường để comparePassword (ưu tiên `password`) và đăng nhập (dùng `matKhau`) đều khớp.
    // Hook pre('save') sẽ băm cả hai.
    user.matKhau = matKhauMoi;
    user.password = matKhauMoi;
    await user.save();

    return NextResponse.json({ success: true, message: 'Đã đổi mật khẩu' });
  } catch (error) {
    console.error('Lỗi đổi mật khẩu:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 });
  }
}
