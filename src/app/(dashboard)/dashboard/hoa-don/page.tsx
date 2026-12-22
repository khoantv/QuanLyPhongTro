'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useCache } from '@/hooks/use-cache';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ImageUpload } from '@/components/ui/image-upload';
import { HoaDonDataTable } from './table';
import { DeleteConfirmPopover } from '@/components/ui/delete-confirm-popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { 
  Plus, 
  Search, 
  Receipt, 
  AlertCircle,
  Zap,
  Download,
  CreditCard,
  Camera,
  FileText,
  Copy,
  ImageIcon,
  RefreshCw,
  Calendar,
  Users,
  Home,
  Edit,
  Trash2
} from 'lucide-react';
import { HoaDon, HopDong, Phong, KhachThue } from '@/types';
import { toast } from 'sonner';
import { ThuTienForm } from '@/components/cong-no/thu-tien-form';
import html2canvas from 'html2canvas-pro';
import jsPDF from 'jspdf';
import { copyHoaDonTheoId } from '@/lib/hoa-don/anh-hoa-don';

// Helper functions for form and dialogs
const getPhongName = (phongId: string | Phong, phongList: Phong[]) => {
  if (!phongId) return 'N/A';
  if (typeof phongId === 'object' && phongId.maPhong) {
    return phongId.maPhong;
  }
  if (typeof phongId === 'string') {
    const phong = phongList.find(p => p._id === phongId);
    return phong?.maPhong || 'N/A';
  }
  return 'N/A';
};

const getKhachThueName = (khachThueId: string | KhachThue, khachThueList: KhachThue[]) => {
  if (!khachThueId) return 'N/A';
  if (typeof khachThueId === 'object' && khachThueId.hoTen) {
    return khachThueId.hoTen;
  }
  if (typeof khachThueId === 'string') {
    const khachThue = khachThueList.find(k => k._id === khachThueId);
    return khachThue?.hoTen || 'N/A';
  }
  return 'N/A';
};

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount);
};

export default function HoaDonPage() {
  const router = useRouter();
  const cache = useCache<{
    hoaDonList: HoaDon[];
    hopDongList: HopDong[];
    phongList: Phong[];
    khachThueList: KhachThue[];
  }>({ key: 'hoa-don-data-v2', duration: 300000 }); // 5 phút — v2: bỏ cache cũ chỉ có 10 hóa đơn
  
  const [hoaDonList, setHoaDonList] = useState<HoaDon[]>([]);
  const [hopDongList, setHopDongList] = useState<HopDong[]>([]);
  const [phongList, setPhongList] = useState<Phong[]>([]);
  const [khachThueList, setKhachThueList] = useState<KhachThue[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>(() => String(new Date().getMonth() + 1));
  const [yearFilter, setYearFilter] = useState<string>(() => String(new Date().getFullYear()));
  const [isAutoCreating, setIsAutoCreating] = useState(false);
  const [viewingHoaDon, setViewingHoaDon] = useState<HoaDon | null>(null);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [paymentHoaDon, setPaymentHoaDon] = useState<HoaDon | null>(null);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);

  useEffect(() => {
    document.title = 'Quản lý Hóa đơn';
  }, []);

  useEffect(() => {
    fetchData();
  }, []);


  // Debug hopDongList state
  useEffect(() => {
    console.log('hopDongList state updated:', hopDongList);
  }, [hopDongList]);

  const fetchData = async (forceRefresh = false) => {
    try {
      setLoading(true);
      
      // Thử load từ cache trước (nếu không force refresh)
      if (!forceRefresh) {
        const cachedData = cache.getCache();
        if (cachedData) {
          setHoaDonList(cachedData.hoaDonList || []);
          setHopDongList(cachedData.hopDongList || []);
          setPhongList(cachedData.phongList || []);
          setKhachThueList(cachedData.khachThueList || []);
          setLoading(false);
          return;
        }
      }
      
      // Fetch hóa đơn từ API
      // Trang lọc theo tháng/năm ở client nên cần lấy toàn bộ hóa đơn (API mặc định chỉ trả 10)
      const hoaDonResponse = await fetch('/api/hoa-don?limit=10000');
      const hoaDonData = hoaDonResponse.ok ? await hoaDonResponse.json() : { data: [] };
      const hoaDons = hoaDonData.data || [];
      setHoaDonList(hoaDons);

      // Fetch form data (hop dong, phong, khach thue) từ API
      const formDataResponse = await fetch('/api/hoa-don/form-data');
      if (formDataResponse.ok) {
        const formData = await formDataResponse.json();
        console.log('Form data loaded:', formData.data);
        const hopDongs = formData.data.hopDongList || [];
        const phongs = formData.data.phongList || [];
        const khachThues = formData.data.khachThueList || [];
        
        setHopDongList(hopDongs);
        setPhongList(phongs);
        setKhachThueList(khachThues);
        
        // Lưu vào cache
        cache.setCache({
          hoaDonList: hoaDons,
          hopDongList: hopDongs,
          phongList: phongs,
          khachThueList: khachThues,
        });
      } else {
        console.error('Failed to load form data:', formDataResponse.status);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    cache.setIsRefreshing(true);
    await fetchData(true); // Force refresh
    cache.setIsRefreshing(false);
    toast.success('Đã tải dữ liệu mới nhất');
  };

  const filteredHoaDon = hoaDonList.filter(hoaDon => {
    const matchesSearch = hoaDon.maHoaDon.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         hoaDon.ghiChu?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || hoaDon.trangThai === statusFilter;
    const matchesMonth = monthFilter === 'all' || hoaDon.thang.toString() === monthFilter;
    const matchesYear = yearFilter === 'all' || hoaDon.nam.toString() === yearFilter;
    
    return matchesSearch && matchesStatus && matchesMonth && matchesYear;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'chuaThanhToan':
        return <Badge variant="destructive">Chưa thanh toán</Badge>;
      case 'daThanhToanMotPhan':
        return <Badge variant="secondary">Thanh toán một phần</Badge>;
      case 'daThanhToan':
        return <Badge variant="default">Đã thanh toán</Badge>;
      case 'quaHan':
        return <Badge variant="outline">Quá hạn</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getMonthOptions = () => {
    return Array.from({ length: 12 }, (_, i) => i + 1);
  };

  const getYearOptions = () => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 7 }, (_, i) => currentYear - 3 + i);
  };

  const handleEdit = (hoaDon: HoaDon) => {
    console.log('Editing hoa don:', hoaDon);
    router.push(`/dashboard/hoa-don/${hoaDon._id}`);
  };

  const handleDelete = async (id: string) => {
    try {
      const response = await fetch(`/api/hoa-don?id=${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        cache.clearCache();
        setHoaDonList(prev => prev.filter(hoaDon => hoaDon._id !== id));
        toast.success('Hóa đơn đã được xóa thành công');
      } else {
        const errorData = await response.json();
        toast.error(errorData.message || 'Có lỗi xảy ra khi xóa hóa đơn');
      }
    } catch (error) {
      console.error('Error deleting hoa don:', error);
      toast.error('Có lỗi xảy ra khi xóa hóa đơn');
    }
  };

  const handleDeleteMultiple = async (ids: string[]) => {
    if (ids.length === 0) return;
    
    try {
      // Xóa từng hóa đơn (có thể cải thiện bằng batch delete API)
      const deletePromises = ids.map(id => 
        fetch(`/api/hoa-don?id=${id}`, { method: 'DELETE' })
      );
      
      const results = await Promise.all(deletePromises);
      const failedDeletes = results.filter(result => !result.ok);
      
      if (failedDeletes.length === 0) {
        cache.clearCache();
        setHoaDonList(prev => prev.filter(hoaDon => !ids.includes(hoaDon._id!)));
        toast.success(`Đã xóa thành công ${ids.length} hóa đơn`);
      } else {
        toast.error(`Có ${failedDeletes.length} hóa đơn không thể xóa`);
      }
    } catch (error) {
      console.error('Error deleting multiple hoa don:', error);
      toast.error('Có lỗi xảy ra khi xóa hóa đơn');
    }
  };

  const handleView = (hoaDon: HoaDon) => {
    setViewingHoaDon(hoaDon);
    setIsViewDialogOpen(true);
  };

  const handlePayment = (hoaDon: HoaDon) => {
    setPaymentHoaDon(hoaDon);
    setIsPaymentDialogOpen(true);
  };

  // Copy ảnh hóa đơn (giống trang hóa đơn công khai) để dán vào Zalo
  const handleCopyHoaDon = (hoaDon: HoaDon) => {
    if (hoaDon._id) copyHoaDonTheoId(hoaDon._id, hoaDon.maHoaDon);
  };

  const handleCopyLink = (hoaDon: HoaDon) => {
    const publicUrl = `${window.location.origin}/hoa-don/${hoaDon._id}`;
    
    navigator.clipboard.writeText(publicUrl).then(() => {
      toast.success('Đã sao chép link hóa đơn vào clipboard!');
    }).catch(() => {
      // Fallback: hiển thị modal với link
      const modal = document.createElement('div');
      modal.innerHTML = `
        <div style="position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 9999;">
          <div style="background: white; padding: 20px; border-radius: 8px; max-width: 500px; width: 90%;">
            <h3 style="margin: 0 0 15px 0; font-size: 18px; font-weight: bold;">Link hóa đơn công khai</h3>
            <p style="margin: 0 0 10px 0; color: #666;">Gửi link này cho khách hàng để họ có thể xem hóa đơn:</p>
            <input type="text" value="${publicUrl}" readonly style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; margin-bottom: 15px;" />
            <div style="display: flex; gap: 10px; justify-content: flex-end;">
              <button onclick="this.closest('div').remove()" style="padding: 8px 16px; border: 1px solid #ddd; background: white; border-radius: 4px; cursor: pointer;">Đóng</button>
              <button onclick="navigator.clipboard.writeText('${publicUrl}').then(() => alert('Đã sao chép!')).catch(() => alert('Không thể sao chép')); this.closest('div').remove();" style="padding: 8px 16px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer;">Sao chép</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    });
  };

  // Bản in gửi khách: "Còn lại" tính cả nợ kỳ trước, lấy theo sổ công nợ (giống trang hóa đơn công khai)
  const layTongConLai = async (hoaDon: HoaDon) => {
    let conLai = hoaDon.conLai;
    try {
      const res = await fetch(`/api/hoa-don-public/${hoaDon._id}`);
      const json = await res.json();
      if (typeof json?.data?.hoaDon?.tongConLai === 'number') conLai = json.data.hoaDon.tongConLai;
    } catch {
      // Lỗi mạng → dùng conLai của riêng hóa đơn
    }
    const tongCan = hoaDon.tongCanThanhToan ?? hoaDon.tongTien + (hoaDon.noKyTruoc ?? 0);
    return { conLai, daThanhToan: Math.max(0, tongCan - conLai) };
  };

  const handleDownload = async (hoaDon: HoaDon) => {
    const tong = await layTongConLai(hoaDon);
    // Create a simple HTML invoice and download as PDF
    const invoiceHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Hóa đơn ${hoaDon.maHoaDon}</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          .header { text-align: center; margin-bottom: 30px; }
          .invoice-info { margin-bottom: 20px; }
          .items { margin: 20px 0; }
          .item { display: flex; justify-content: space-between; margin: 5px 0; }
          .total { border-top: 2px solid #000; padding-top: 10px; margin-top: 20px; }
          .footer { margin-top: 30px; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>HÓA ĐƠN THUÊ PHÒNG</h1>
          <p>Mã hóa đơn: ${hoaDon.maHoaDon}</p>
        </div>
        
        <div class="invoice-info">
          <p><strong>Phòng:</strong> ${getPhongName(hoaDon.phong, phongList)}</p>
          <p><strong>Khách thuê:</strong> ${getKhachThueName(hoaDon.khachThue, khachThueList)}</p>
          <p><strong>Tháng/Năm:</strong> ${hoaDon.thang}/${hoaDon.nam}</p>
          <p><strong>Hạn thanh toán:</strong> ${new Date(hoaDon.hanThanhToan).toLocaleDateString('vi-VN')}</p>
        </div>
        
        <div class="items">
          <h3>Chi tiết hóa đơn:</h3>
          <div class="item">
            <span>Tiền phòng</span>
            <span>${formatCurrency(hoaDon.tienPhong)}</span>
          </div>
          <div class="item">
            <span>Tiền điện (${hoaDon.soDien} kWh)</span>
            <span>${formatCurrency(hoaDon.tienDien)}</span>
          </div>
          <div class="item">
            <span>Tiền nước (${hoaDon.soNuoc} m³)</span>
            <span>${formatCurrency(hoaDon.tienNuoc)}</span>
          </div>
          ${hoaDon.phiDichVu.map(phi => `
            <div class="item">
              <span>${phi.ten}</span>
              <span>${formatCurrency(phi.gia)}</span>
            </div>
          `).join('')}
              ${(hoaDon.khoanGiamTru || []).map(g => `
                <div class="item"><span>${g.ten}</span><span>-${formatCurrency(g.soTien)}</span></div>
              `).join('')}
              ${hoaDon.tienLamTron ? `<div class="item"><span>Làm tròn</span><span>${formatCurrency(hoaDon.tienLamTron)}</span></div>` : ''}
        </div>
        
        <div class="total">
          <div class="item">
            <span><strong>Tổng tiền:</strong></span>
            <span><strong>${formatCurrency(hoaDon.tongTien)}</strong></span>
          </div>
          ${hoaDon.noKyTruoc ? `
          <div class="item">
            <span>${hoaDon.noKyTruoc > 0 ? 'Nợ kỳ trước' : 'Tiền thừa kỳ trước'}:</span>
            <span>${formatCurrency(hoaDon.noKyTruoc)}</span>
          </div>
          <div class="item">
            <span><strong>Tổng cần thanh toán:</strong></span>
            <span><strong>${formatCurrency(hoaDon.tongCanThanhToan ?? (hoaDon.tongTien + hoaDon.noKyTruoc))}</strong></span>
          </div>` : ''}
          <div class="item">
            <span>Đã thanh toán:</span>
            <span>${formatCurrency(tong.daThanhToan)}</span>
          </div>
          <div class="item">
            <span>Còn lại:</span>
            <span>${formatCurrency(tong.conLai)}</span>
          </div>
        </div>
        
        <div class="footer">
          <p>Trạng thái: ${hoaDon.trangThai === 'daThanhToan' ? 'Đã thanh toán' : 
                         hoaDon.trangThai === 'daThanhToanMotPhan' ? 'Thanh toán một phần' : 
                         hoaDon.trangThai === 'quaHan' ? 'Quá hạn' : 'Chưa thanh toán'}</p>
          ${hoaDon.ghiChu ? `<p>Ghi chú: ${hoaDon.ghiChu}</p>` : ''}
        </div>
      </body>
      </html>
    `;
    
    const blob = new Blob([invoiceHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hoa-don-${hoaDon.maHoaDon}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleScreenshot = async (hoaDon: HoaDon) => {
    try {
      const tong = await layTongConLai(hoaDon);
      // Tạo element tạm thời để chụp ảnh
      const tempElement = document.createElement('div');
      tempElement.innerHTML = `
        <div style="
          width: 800px; 
          padding: 40px; 
          background: #ffffff; 
          font-family: Arial, sans-serif;
          border: 1px solid #dddddd;
          margin: 20px;
          color: #000000;
        ">
          <!-- Header -->
          <div style="text-align: center; margin-bottom: 30px;">
            <h1 style="font-size: 28px; font-weight: bold; margin: 0; color: #000;">HÓA ĐƠN THUÊ PHÒNG</h1>
            <p style="font-size: 18px; margin: 10px 0 0 0; color: #333;">${hoaDon.maHoaDon}</p>
          </div>
          
          <!-- Main Info Sections -->
          <div style="display: flex; gap: 30px; margin-bottom: 30px;">
            <div style="flex: 1;">
              <h3 style="font-size: 16px; font-weight: bold; margin-bottom: 15px; color: #333;">Thông tin phòng</h3>
              <p style="margin: 5px 0; font-size: 14px;"><strong>Phòng:</strong> ${getPhongName(hoaDon.phong, phongList)}</p>
              <p style="margin: 5px 0; font-size: 14px;"><strong>Khách thuê:</strong> ${getKhachThueName(hoaDon.khachThue, khachThueList)}</p>
              <p style="margin: 5px 0; font-size: 14px;"><strong>Hợp đồng:</strong> N/A</p>
            </div>
            <div style="flex: 1;">
              <h3 style="font-size: 16px; font-weight: bold; margin-bottom: 15px; color: #333;">Thông tin thanh toán</h3>
              <p style="margin: 5px 0; font-size: 14px;"><strong>Tháng/Năm:</strong> ${hoaDon.thang}/${hoaDon.nam}</p>
              <p style="margin: 5px 0; font-size: 14px;"><strong>Hạn thanh toán:</strong> ${new Date(hoaDon.hanThanhToan).toLocaleDateString('vi-VN')}</p>
              <div style="margin: 10px 0;">
                <span style="
                  background: #000000; 
                  color: #ffffff; 
                  padding: 4px 12px; 
                  border-radius: 4px; 
                  font-size: 12px; 
                  font-weight: bold;
                ">
                  ${hoaDon.trangThai === 'daThanhToan' ? 'Đã thanh toán' : 
                    hoaDon.trangThai === 'daThanhToanMotPhan' ? 'Thanh toán một phần' : 
                    hoaDon.trangThai === 'quaHan' ? 'Quá hạn' : 'Chưa thanh toán'}
                </span>
              </div>
            </div>
          </div>

          <!-- Electricity and Water Readings -->
          <div style="margin-bottom: 30px;">
            <h3 style="font-size: 16px; font-weight: bold; margin-bottom: 15px; color: #333;">Chỉ số điện nước</h3>
            <div style="display: flex; gap: 20px;">
              <div style="flex: 1;">
                <h4 style="font-size: 14px; font-weight: bold; margin-bottom: 10px; color: #555;">Điện</h4>
                <div style="font-size: 13px; line-height: 1.6;">
                  <div style="display: flex; justify-content: space-between;"><span>Chỉ số ban đầu:</span><span>${hoaDon.chiSoDienBanDau || 0} kWh</span></div>
                  <div style="display: flex; justify-content: space-between;"><span>Chỉ số cuối kỳ:</span><span>${hoaDon.chiSoDienCuoiKy || 0} kWh</span></div>
                  <div style="display: flex; justify-content: space-between; font-weight: bold;"><span>Số điện sử dụng:</span><span>${hoaDon.soDien || 0} kWh</span></div>
                </div>
              </div>
              <div style="flex: 1;">
                <h4 style="font-size: 14px; font-weight: bold; margin-bottom: 10px; color: #555;">Nước</h4>
                <div style="font-size: 13px; line-height: 1.6;">
                  <div style="display: flex; justify-content: space-between;"><span>Chỉ số ban đầu:</span><span>${hoaDon.chiSoNuocBanDau || 0} m³</span></div>
                  <div style="display: flex; justify-content: space-between;"><span>Chỉ số cuối kỳ:</span><span>${hoaDon.chiSoNuocCuoiKy || 0} m³</span></div>
                  <div style="display: flex; justify-content: space-between; font-weight: bold;"><span>Số nước sử dụng:</span><span>${hoaDon.soNuoc || 0} m³</span></div>
                </div>
              </div>
            </div>
          </div>

          <!-- Invoice Details -->
          <div style="margin-bottom: 30px;">
            <h3 style="font-size: 16px; font-weight: bold; margin-bottom: 15px; color: #333;">Chi tiết hóa đơn</h3>
            <div style="font-size: 14px; line-height: 1.8;">
              <div style="display: flex; justify-content: space-between;"><span>Tiền phòng</span><span>${formatCurrency(hoaDon.tienPhong)}</span></div>
              <div style="display: flex; justify-content: space-between;"><span>Tiền điện (${hoaDon.soDien} kWh)</span><span>${formatCurrency(hoaDon.tienDien)}</span></div>
              <div style="display: flex; justify-content: space-between;"><span>Tiền nước (${hoaDon.soNuoc} m³)</span><span>${formatCurrency(hoaDon.tienNuoc)}</span></div>
              ${hoaDon.phiDichVu.map(phi => `
                <div style="display: flex; justify-content: space-between;"><span>${phi.ten}</span><span>${formatCurrency(phi.gia)}</span></div>
              `).join('')}
              ${(hoaDon.khoanGiamTru || []).map(g => `
                <div style="display: flex; justify-content: space-between;"><span>${g.ten}</span><span>-${formatCurrency(g.soTien)}</span></div>
              `).join('')}
              ${hoaDon.tienLamTron ? `<div style="display: flex; justify-content: space-between;"><span>Làm tròn</span><span>${formatCurrency(hoaDon.tienLamTron)}</span></div>` : ''}
            </div>
          </div>

          <!-- Summary Section -->
          <div style="border-top: 1px solid #000; padding-top: 20px;">
            <div style="display: flex; justify-content: space-between; font-size: 18px; font-weight: bold; margin-bottom: 10px;">
              <span>Tổng tiền:</span>
              <span>${formatCurrency(hoaDon.tongTien)}</span>
            </div>
            ${hoaDon.noKyTruoc ? `
            <div style="display: flex; justify-content: space-between; font-size: 14px; margin-bottom: 5px;">
              <span>${hoaDon.noKyTruoc > 0 ? 'Nợ kỳ trước' : 'Tiền thừa kỳ trước'}:</span>
              <span>${formatCurrency(hoaDon.noKyTruoc)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 16px; font-weight: bold; margin-bottom: 10px;">
              <span>Tổng cần thanh toán:</span>
              <span>${formatCurrency(hoaDon.tongCanThanhToan ?? (hoaDon.tongTien + hoaDon.noKyTruoc))}</span>
            </div>` : ''}
            <div style="display: flex; justify-content: space-between; font-size: 14px; margin-bottom: 5px;">
              <span>Đã thanh toán:</span>
              <span style="color: #10b981;">${formatCurrency(tong.daThanhToan)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 14px;">
              <span>Còn lại:</span>
              <span style="color: #10b981; font-weight: bold;">
                ${formatCurrency(tong.conLai)}
              </span>
            </div>
          </div>
        </div>
      `;
      
      tempElement.style.position = 'absolute';
      tempElement.style.left = '-9999px';
      tempElement.style.top = '-9999px';
      document.body.appendChild(tempElement);

      // Chụp ảnh
      const canvas = await html2canvas(tempElement, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff'
      });

      // Xóa element tạm thời
      document.body.removeChild(tempElement);

      // Tạo PDF
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 295;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;

      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      // Tải xuống PDF
      pdf.save(`hoa-don-${hoaDon.maHoaDon}.pdf`);
      toast.success('Đã xuất hóa đơn thành PDF thành công!');
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Có lỗi xảy ra khi xuất PDF');
    }
  };

  const handleAutoCreateInvoices = async () => {
    if (!confirm('Bạn có chắc chắn muốn tạo hóa đơn tự động cho tất cả hợp đồng đang hoạt động?')) {
      return;
    }

    setIsAutoCreating(true);
    try {
      const response = await fetch('/api/auto-invoice', {
        method: 'POST',
      });

      if (response.ok) {
        const result = await response.json();
        toast.success(`Đã tạo ${result.data.createdInvoices} hóa đơn tự động`);
        if (result.data.errors.length > 0) {
          toast.warning(`Một số lỗi xảy ra: ${result.data.errors.length} lỗi`);
          console.warn('Chi tiết lỗi:', result.data.errors);
        }
        fetchData(); // Refresh data
      } else {
        const errorData = await response.json();
        toast.error(errorData.message || 'Có lỗi xảy ra khi tạo hóa đơn tự động');
      }
    } catch (error) {
      console.error('Error auto creating invoices:', error);
      toast.error('Có lỗi xảy ra khi tạo hóa đơn tự động');
    } finally {
      setIsAutoCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div className="h-8 bg-gray-200 rounded w-48 animate-pulse"></div>
          <div className="h-10 bg-gray-200 rounded w-32 animate-pulse"></div>
        </div>
        <div className="h-96 bg-gray-200 rounded animate-pulse"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <h1 className="text-xl md:text-2xl lg:text-3xl font-bold text-gray-900">Quản lý hóa đơn</h1>
          <p className="text-xs md:text-sm text-gray-600">Danh sách tất cả hóa đơn trong hệ thống</p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={cache.isRefreshing}
            className="flex-1 sm:flex-none"
          >
            <RefreshCw className={`h-4 w-4 sm:mr-2 ${cache.isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{cache.isRefreshing ? 'Đang tải...' : 'Tải mới'}</span>
          </Button>
          <Button size="sm" onClick={() => router.push('/dashboard/hoa-don/them-moi')} className="flex-1 sm:flex-none">
            <Plus className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Tạo hóa đơn</span>
            <span className="sm:hidden">Tạo</span>
          </Button>
        </div>
      </div>


      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 md:gap-4 lg:gap-6">
        <Card className="p-2 md:p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] md:text-xs font-medium text-gray-600">Tổng hóa đơn</p>
              <p className="text-base md:text-2xl font-bold">{hoaDonList.length}</p>
            </div>
            <Receipt className="h-3 w-3 md:h-4 md:w-4 text-gray-500" />
          </div>
        </Card>

        <Card className="p-2 md:p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] md:text-xs font-medium text-gray-600">Chưa thanh toán</p>
              <p className="text-base md:text-2xl font-bold text-red-600">
                {hoaDonList.filter(h => h.trangThai === 'chuaThanhToan').length}
              </p>
            </div>
            <Receipt className="h-3 w-3 md:h-4 md:w-4 text-red-600" />
          </div>
        </Card>

        <Card className="p-2 md:p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] md:text-xs font-medium text-gray-600">Quá hạn</p>
              <p className="text-base md:text-2xl font-bold text-orange-600">
                {hoaDonList.filter(h => h.trangThai !== 'daThanhToan' && new Date(h.hanThanhToan) < new Date()).length}
              </p>
            </div>
            <AlertCircle className="h-3 w-3 md:h-4 md:w-4 text-orange-600" />
          </div>
        </Card>

        <Card className="p-2 md:p-4">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-[10px] md:text-xs font-medium text-gray-600">Doanh thu</p>
              <p className="text-xs md:text-2xl font-bold text-green-600 truncate">
                {formatCurrency(hoaDonList.reduce((sum, h) => sum + h.daThanhToan, 0))}
              </p>
            </div>
            <Receipt className="h-3 w-3 md:h-4 md:w-4 text-green-600 flex-shrink-0" />
          </div>
        </Card>
      </div>

      {/* Desktop Table */}
      <Card className="hidden md:block">
        <CardHeader>
          <CardTitle>Danh sách hóa đơn</CardTitle>
          <CardDescription>
            {filteredHoaDon.length} hóa đơn được tìm thấy
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          <HoaDonDataTable
            data={filteredHoaDon}
            phongList={phongList}
            khachThueList={khachThueList}
            onView={handleView}
            onDownload={handleDownload}
            onScreenshot={handleScreenshot}
            onShare={handleCopyLink}
            onCopyImage={handleCopyHoaDon}
            onEdit={handleEdit}
            onDelete={handleDelete}
            onDeleteMultiple={handleDeleteMultiple}
            onPayment={handlePayment}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            statusFilter={statusFilter}
            onStatusChange={setStatusFilter}
            monthFilter={monthFilter}
            onMonthChange={setMonthFilter}
            yearFilter={yearFilter}
            onYearChange={setYearFilter}
            getMonthOptions={getMonthOptions}
            getYearOptions={getYearOptions}
          />
        </CardContent>
      </Card>

      {/* Mobile Cards */}
      <div className="md:hidden">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-semibold">Danh sách hóa đơn</h2>
          <span className="text-sm text-gray-500">{filteredHoaDon.length} hóa đơn</span>
        </div>
        
        {/* Mobile Filters */}
        <div className="space-y-2 mb-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Tìm kiếm hóa đơn..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-sm">Tất cả</SelectItem>
                <SelectItem value="chuaThanhToan" className="text-sm">Chưa thanh toán</SelectItem>
                <SelectItem value="daThanhToan" className="text-sm">Đã thanh toán</SelectItem>
                <SelectItem value="thanhToanMotPhan" className="text-sm">Thanh toán 1 phần</SelectItem>
              </SelectContent>
            </Select>
            <Select value={monthFilter} onValueChange={setMonthFilter}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Tháng" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-sm">Tất cả</SelectItem>
                {getMonthOptions().map(month => (
                  <SelectItem key={month} value={month.toString()} className="text-sm">
                    Tháng {month}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-1">
              <Input
                type="number"
                min={2000}
                max={2099}
                list="hoa-don-year-suggestions-mobile"
                placeholder="Năm"
                value={yearFilter === 'all' ? '' : yearFilter}
                onChange={(e) => setYearFilter(e.target.value.trim() === '' ? 'all' : e.target.value.trim())}
                className="text-sm"
              />
              <datalist id="hoa-don-year-suggestions-mobile">
                {getYearOptions().map(year => (
                  <option key={year} value={year.toString()} />
                ))}
              </datalist>
              {yearFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setYearFilter('all')}
                  className="text-xs text-muted-foreground hover:text-foreground px-1"
                  title="Xóa lọc năm"
                >
                  ×
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Card List */}
        <div className="space-y-3">
          {filteredHoaDon.map((hoaDon) => {
            const isOverdue = new Date(hoaDon.hanThanhToan) < new Date() && hoaDon.trangThai !== 'daThanhToan';
            
            return (
              <Card key={hoaDon._id} className="p-4">
                <div className="space-y-3">
                  {/* Header with invoice code and status */}
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium text-gray-900">{hoaDon.maHoaDon}</h3>
                      <div className="flex items-center gap-2 mt-1">
                        <Home className="h-3 w-3 text-gray-400" />
                        <span className="text-sm text-gray-600">{getPhongName(hoaDon.phong, phongList)}</span>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 items-end">
                      {getStatusBadge(hoaDon.trangThai)}
                      {isOverdue && (
                        <Badge variant="outline" className="text-xs text-orange-600 border-orange-600">
                          Quá hạn
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Customer and period info */}
                  <div className="space-y-1 text-sm">
                    <div className="flex items-center gap-2">
                      <Users className="h-3 w-3 text-gray-400" />
                      <span className="text-gray-600">{getKhachThueName(hoaDon.khachThue, khachThueList)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <Calendar className="h-3 w-3" />
                      <span>Tháng {hoaDon.thang}/{hoaDon.nam}</span>
                      <span className="mx-1">•</span>
                      <span>Hạn: {new Date(hoaDon.hanThanhToan).toLocaleDateString('vi-VN')}</span>
                    </div>
                  </div>

                  {/* Amount info */}
                  <div className="border-t pt-2">
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <span className="text-gray-500">Tổng tiền:</span>
                        <p className="font-semibold text-blue-600">{formatCurrency(hoaDon.tongTien)}</p>
                      </div>
                      <div>
                        <span className="text-gray-500">Đã thanh toán:</span>
                        <p className="font-semibold text-green-600">{formatCurrency(hoaDon.daThanhToan - (hoaDon.tienThuaDaKhauTru ?? 0))}</p>
                      </div>
                      <div className="col-span-2">
                        <span className="text-gray-500">Còn lại:</span>
                        <p className="font-semibold text-red-600">{formatCurrency(hoaDon.conLai)}</p>
                      </div>
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="flex flex-wrap gap-2 pt-2 border-t">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleView(hoaDon)}
                      className="flex-1"
                    >
                      <FileText className="h-3.5 w-3.5 mr-1" />
                      Xem
                    </Button>
                    {hoaDon.conLai > 0 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePayment(hoaDon)}
                        className="flex-1 text-green-600 hover:bg-green-50"
                      >
                        <CreditCard className="h-3.5 w-3.5 mr-1" />
                        Thanh toán
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyLink(hoaDon)}
                      className="flex-1"
                    >
                      <Copy className="h-3.5 w-3.5 mr-1" />
                      Link
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyHoaDon(hoaDon)}
                      className="flex-1"
                    >
                      <ImageIcon className="h-3.5 w-3.5 mr-1" />
                      Ảnh
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        {filteredHoaDon.length === 0 && (
          <div className="text-center py-8">
            <Receipt className="h-12 w-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">Không có hóa đơn nào</p>
          </div>
        )}
      </div>

      {/* View Invoice Dialog */}
      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="w-[95vw] md:w-full max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg md:text-xl">Chi tiết hóa đơn</DialogTitle>
            <DialogDescription className="text-xs md:text-sm">
              Thông tin chi tiết hóa đơn {viewingHoaDon?.maHoaDon}
            </DialogDescription>
          </DialogHeader>
          
          {viewingHoaDon && (
            <div className="space-y-4 md:space-y-6">
              {/* Invoice Header */}
              <div className="text-center border-b pb-3 md:pb-4">
                <h2 className="text-lg md:text-2xl font-bold">HÓA ĐƠN THUÊ PHÒNG</h2>
                <p className="text-base md:text-lg text-gray-600">{viewingHoaDon.maHoaDon}</p>
              </div>

              {/* Invoice Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                <div>
                  <h3 className="text-sm md:text-base font-semibold mb-2">Thông tin phòng</h3>
                  <p className="text-xs md:text-sm"><strong>Phòng:</strong> {getPhongName(viewingHoaDon.phong, phongList)}</p>
                  <p className="text-xs md:text-sm"><strong>Khách thuê:</strong> {getKhachThueName(viewingHoaDon.khachThue, khachThueList)}</p>
                  <p className="text-xs md:text-sm"><strong>Hợp đồng:</strong> {
                    hopDongList.find(hd => hd._id === viewingHoaDon.hopDong)?.maHopDong || 'N/A'
                  }</p>
                </div>
                <div>
                  <h3 className="text-sm md:text-base font-semibold mb-2">Thông tin thanh toán</h3>
                  <p className="text-xs md:text-sm"><strong>Tháng/Năm:</strong> {viewingHoaDon.thang}/{viewingHoaDon.nam}</p>
                  <p className="text-xs md:text-sm"><strong>Hạn thanh toán:</strong> {new Date(viewingHoaDon.hanThanhToan).toLocaleDateString('vi-VN')}</p>
                  <p className="text-xs md:text-sm"><strong>Trạng thái:</strong> {getStatusBadge(viewingHoaDon.trangThai)}</p>
                </div>
              </div>

              {/* Chỉ số điện nước */}
              <div>
                <h3 className="text-sm md:text-base font-semibold mb-3">Chỉ số điện nước</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4 mb-4">
                  <div>
                    <h4 className="font-medium mb-2">Điện</h4>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span>Chỉ số ban đầu:</span>
                        <span>{viewingHoaDon.chiSoDienBanDau || 0} kWh</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Chỉ số cuối kỳ:</span>
                        <span>{viewingHoaDon.chiSoDienCuoiKy || 0} kWh</span>
                      </div>
                      <div className="flex justify-between font-medium">
                        <span>Số điện sử dụng:</span>
                        <span>{viewingHoaDon.soDien || 0} kWh</span>
                      </div>
                    </div>
                  </div>
                  <div>
                    <h4 className="font-medium mb-2">Nước</h4>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span>Chỉ số ban đầu:</span>
                        <span>{viewingHoaDon.chiSoNuocBanDau || 0} m³</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Chỉ số cuối kỳ:</span>
                        <span>{viewingHoaDon.chiSoNuocCuoiKy || 0} m³</span>
                      </div>
                      <div className="flex justify-between font-medium">
                        <span>Số nước sử dụng:</span>
                        <span>{viewingHoaDon.soNuoc || 0} m³</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Invoice Details */}
              <div>
                <h3 className="text-sm md:text-base font-semibold mb-3">Chi tiết hóa đơn</h3>
                <div className="space-y-2 text-xs md:text-sm">
                  <div className="flex justify-between">
                    <span>Tiền phòng</span>
                    <span>{formatCurrency(viewingHoaDon.tienPhong)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tiền điện ({viewingHoaDon.soDien} kWh)</span>
                    <span>{formatCurrency(viewingHoaDon.tienDien)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tiền nước ({viewingHoaDon.soNuoc} m³)</span>
                    <span>{formatCurrency(viewingHoaDon.tienNuoc)}</span>
                  </div>
                  {viewingHoaDon.phiDichVu.map((phi, index) => (
                    <div key={index} className="flex justify-between">
                      <span>{phi.ten}</span>
                      <span>{formatCurrency(phi.gia)}</span>
                    </div>
                  ))}
                  {(viewingHoaDon.khoanGiamTru || []).map((g, index) => (
                    <div key={`gt-${index}`} className="flex justify-between text-emerald-700">
                      <span>{g.ten}</span>
                      <span>−{formatCurrency(g.soTien)}</span>
                    </div>
                  ))}
                  {Boolean(viewingHoaDon.tienLamTron) && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Làm tròn</span>
                      <span>{formatCurrency(viewingHoaDon.tienLamTron ?? 0)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Total */}
              <div className="border-t pt-3 md:pt-4">
                <div className="flex justify-between text-base md:text-lg font-semibold">
                  <span>Tổng tiền:</span>
                  <span>{formatCurrency(viewingHoaDon.tongTien)}</span>
                </div>
                {Boolean(viewingHoaDon.noKyTruoc) && (
                  <>
                    <div className="flex justify-between text-xs md:text-sm">
                      <span>{(viewingHoaDon.noKyTruoc ?? 0) > 0 ? 'Nợ kỳ trước' : 'Tiền thừa kỳ trước'}:</span>
                      <span className={(viewingHoaDon.noKyTruoc ?? 0) > 0 ? 'text-red-600' : 'text-emerald-600'}>{formatCurrency(viewingHoaDon.noKyTruoc ?? 0)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-xs md:text-sm">
                      <span>Tổng cần thanh toán:</span>
                      <span>{formatCurrency(viewingHoaDon.tongCanThanhToan ?? (viewingHoaDon.tongTien + (viewingHoaDon.noKyTruoc ?? 0)))}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-xs md:text-sm">
                  <span>Đã thanh toán:</span>
                  <span className="text-green-600">{formatCurrency(viewingHoaDon.daThanhToan - (viewingHoaDon.tienThuaDaKhauTru ?? 0))}</span>
                </div>
                <div className="flex justify-between text-xs md:text-sm">
                  <span>Còn lại:</span>
                  <span className={viewingHoaDon.conLai > 0 ? 'text-red-600 font-semibold' : 'text-green-600'}>
                    {formatCurrency(viewingHoaDon.conLai)}
                  </span>
                </div>
              </div>

              {/* Notes */}
              {viewingHoaDon.ghiChu && (
                <div>
                  <h3 className="text-sm md:text-base font-semibold mb-2">Ghi chú</h3>
                  <p className="text-xs md:text-sm text-gray-600">{viewingHoaDon.ghiChu}</p>
                </div>
              )}

              {/* Actions */}
              <DialogFooter className="flex-col sm:flex-row gap-2">
                <Button variant="outline" size="sm" onClick={() => setIsViewDialogOpen(false)} className="w-full sm:w-auto">
                  Đóng
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleCopyLink(viewingHoaDon)} className="w-full sm:w-auto">
                  <Copy className="h-3 w-3 md:h-4 md:w-4 mr-2" />
                  Copy link
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleCopyHoaDon(viewingHoaDon)} className="w-full sm:w-auto">
                  <ImageIcon className="h-3 w-3 md:h-4 md:w-4 mr-2" />
                  Copy hóa đơn
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleDownload(viewingHoaDon)} className="w-full sm:w-auto">
                  <Download className="h-3 w-3 md:h-4 md:w-4 mr-2" />
                  Tải HTML
                </Button>
                <Button size="sm" onClick={() => handleScreenshot(viewingHoaDon)} className="w-full sm:w-auto">
                  <Camera className="h-3 w-3 md:h-4 md:w-4 mr-2" />
                  Xuất PDF
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Payment Dialog */}
      <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
        <DialogContent className="w-[95vw] md:w-full max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg md:text-xl">Xác nhận thanh toán</DialogTitle>
            <DialogDescription className="text-xs md:text-sm">
              Tạo thanh toán cho hóa đơn {paymentHoaDon?.maHoaDon}
            </DialogDescription>
          </DialogHeader>
          
          {paymentHoaDon && (
            <ThuTienForm
              key={paymentHoaDon._id}
              khachThueId={typeof paymentHoaDon.khachThue === 'object' ? (paymentHoaDon.khachThue as { _id: string })._id : paymentHoaDon.khachThue}
              soTienGoiY={paymentHoaDon.conLai}
              onCancel={() => setIsPaymentDialogOpen(false)}
              onSuccess={() => {
                setIsPaymentDialogOpen(false);
                // Thanh toán được phân bổ FIFO nên có thể cập nhật nhiều hóa đơn — tải lại danh sách
                cache.clearCache();
                fetchData(true);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

