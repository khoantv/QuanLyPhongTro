'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Eye, EyeOff, Save } from 'lucide-react';
import { toast } from 'sonner';

const DO_DAI_TOI_THIEU = 6;

function O({
  id,
  label,
  value,
  onChange,
  autoComplete,
  hien,
  doiHien,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  hien: boolean;
  doiHien: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs md:text-sm">{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={hien ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          className="pr-10"
        />
        <button
          type="button"
          onClick={doiHien}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-gray-700"
          aria-label={hien ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          tabIndex={-1}
        >
          {hien ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export function DoiMatKhauForm() {
  const [hienTai, setHienTai] = useState('');
  const [moi, setMoi] = useState('');
  const [xacNhan, setXacNhan] = useState('');
  const [hien, setHien] = useState(false);
  const [dangLuu, setDangLuu] = useState(false);

  const loi =
    moi && moi.length < DO_DAI_TOI_THIEU
      ? `Mật khẩu mới phải có ít nhất ${DO_DAI_TOI_THIEU} ký tự`
      : xacNhan && moi !== xacNhan
        ? 'Mật khẩu xác nhận không khớp'
        : moi && hienTai && moi === hienTai
          ? 'Mật khẩu mới phải khác mật khẩu hiện tại'
          : '';
  const hopLe = !!hienTai && !!moi && !!xacNhan && !loi;

  const gui = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hopLe) return;
    setDangLuu(true);
    try {
      const res = await fetch('/api/user/doi-mat-khau', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matKhauHienTai: hienTai, matKhauMoi: moi }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Không đổi được mật khẩu');
        return;
      }
      toast.success('Đã đổi mật khẩu. Lần đăng nhập sau hãy dùng mật khẩu mới.');
      setHienTai('');
      setMoi('');
      setXacNhan('');
    } catch {
      toast.error('Không kết nối được máy chủ');
    } finally {
      setDangLuu(false);
    }
  };

  return (
    <form onSubmit={gui} className="space-y-3 md:space-y-4 max-w-md">
      <O id="mk-hien-tai" label="Mật khẩu hiện tại" value={hienTai} onChange={setHienTai}
        autoComplete="current-password" hien={hien} doiHien={() => setHien((v) => !v)} />
      <O id="mk-moi" label="Mật khẩu mới" value={moi} onChange={setMoi}
        autoComplete="new-password" hien={hien} doiHien={() => setHien((v) => !v)} />
      <O id="mk-xac-nhan" label="Nhập lại mật khẩu mới" value={xacNhan} onChange={setXacNhan}
        autoComplete="new-password" hien={hien} doiHien={() => setHien((v) => !v)} />
      {loi && <p className="text-xs md:text-sm text-red-600">{loi}</p>}
      <Button type="submit" disabled={!hopLe || dangLuu} size="sm">
        <Save className="h-4 w-4 mr-2" />
        {dangLuu ? 'Đang lưu...' : 'Đổi mật khẩu'}
      </Button>
    </form>
  );
}
