import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { matKhauMacDinhKhachThue } from '@/lib/mat-khau-mac-dinh';

// GET — chỉ cho biết đã cấu hình mật khẩu mặc định hay chưa, không trả về mật khẩu
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ success: true, data: { daCauHinh: matKhauMacDinhKhachThue() !== null } });
}
