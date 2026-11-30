import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import NguoiDung from '@/models/NguoiDung';

export async function POST(request: NextRequest) {
  // Seed XÓA toàn bộ tài khoản rồi tạo lại admin mặc định — không được chạy trên production
  // (không cần đăng nhập nên ai gọi được cũng chiếm được quyền admin). Chỉ mở khi đặt CHO_PHEP_SEED=true.
  if (process.env.NODE_ENV === 'production' && process.env.CHO_PHEP_SEED !== 'true') {
    return NextResponse.json({ message: 'Not found' }, { status: 404 });
  }
  try {
    await dbConnect();

    // Clear existing data
    await Promise.all([
      NguoiDung.deleteMany({})
    ]);

    // Create admin user
    const admin = new NguoiDung({
      // Vietnamese fields
      ten: 'Admin',
      email: 'admin@example.com',
      matKhau: 'admin123',
      soDienThoai: '0326132124',
      vaiTro: 'admin',
      trangThai: 'hoatDong',
      // English fields (required for compatibility)
      name: 'Admin',
      password: 'admin123',
      phone: '0326132124',
      role: 'admin',
      isActive: true,
    });
    await admin.save();

 


  
   
    return NextResponse.json({
      success: true,
      message: 'Seed data đã được tạo thành công',
      data: {
        admin: admin.email
      }
    });

  } catch (error) {
    console.error('Error seeding data:', error);
    return NextResponse.json(
      { message: 'Internal server error' },
      { status: 500 }
    );
  }
}
