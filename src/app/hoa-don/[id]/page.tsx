'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  Download, 
  Camera, 
  Receipt, 
  Calendar,
  CreditCard,
  ArrowLeft,
  Loader2,
  QrCode,
  Copy
} from 'lucide-react';
import { HoaDon, ThanhToan, HopDong, Phong, KhachThue } from '@/types';
import { toast } from 'sonner';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

// Helper functions
const getPhongName = (phongId: string | Phong) => {
  if (!phongId) return 'N/A';
  if (typeof phongId === 'object' && phongId.maPhong) {
    return phongId.maPhong;
  }
  return 'N/A';
};

const getMaHopDong = (hopDong: string | HopDong | null | undefined) => {
  if (hopDong && typeof hopDong === 'object' && hopDong.maHopDong) {
    return hopDong.maHopDong;
  }
  return 'N/A';
};

// Còn phải trả tính cả nợ kỳ trước (API trả tongConLai theo sổ công nợ); hóa đơn cũ không có thì dùng conLai
const conLaiTong = (hoaDon: HoaDon) => hoaDon.tongConLai ?? hoaDon.conLai;

// Đã thanh toán trên tổng cần thanh toán (nợ kỳ trước + kỳ này), khớp với "Còn lại"
const daThanhToanTong = (hoaDon: HoaDon) =>
  Math.max(0, (hoaDon.tongCanThanhToan ?? hoaDon.tongTien + (hoaDon.noKyTruoc ?? 0)) - conLaiTong(hoaDon));

const getKhachThueName = (khachThueId: string | KhachThue) => {
  if (!khachThueId) return 'N/A';
  if (typeof khachThueId === 'object' && khachThueId.hoTen) {
    return khachThueId.hoTen;
  }
  return 'N/A';
};

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount);
};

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

const getMethodBadge = (method: string) => {
  switch (method) {
    case 'tienMat':
      return <Badge variant="default">Tiền mặt</Badge>;
    case 'chuyenKhoan':
      return <Badge variant="secondary">Chuyển khoản</Badge>;
    case 'viDienTu':
      return <Badge variant="outline">Ví điện tử</Badge>;
    default:
      return <Badge variant="outline">{method}</Badge>;
  }
};

// Tài khoản nhận tiền hiển thị trên hóa đơn và mã VietQR (970422 = mã BIN của MB Bank)
const NGAN_HANG = {
  maBin: '970422',
  ten: 'MB Bank (Quân đội)',
  soTaiKhoan: '0946090193',
  chuTaiKhoan: 'TRUONG VAN KHOAN',
};

const urlVietQR = (soTien: number, noiDung: string) =>
  `https://img.vietqr.io/image/${NGAN_HANG.maBin}-${NGAN_HANG.soTaiKhoan}-compact2.png?amount=${soTien}&addInfo=${encodeURIComponent(noiDung)}&accountName=${encodeURIComponent(NGAN_HANG.chuTaiKhoan)}`;

const canvasThanhBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không tạo được ảnh'))), 'image/png'));

// Vẽ ảnh VietQR (SVG, cho phép CORS) lên canvas để lấy PNG
const taoAnhQR = async (url: string): Promise<Blob> => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Không tải được mã QR'));
    img.src = url;
  });
  const tiLe = 2;
  const canvas = document.createElement('canvas');
  canvas.width = (img.naturalWidth || 540) * tiLe;
  canvas.height = (img.naturalHeight || 640) * tiLe;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvasThanhBlob(canvas);
};

// Copy ảnh PNG vào clipboard; trình duyệt không hỗ trợ thì tải file về.
// Truyền Promise vào ClipboardItem ngay trong thao tác bấm để Safari không chặn.
const copyAnh = async (taoBlob: () => Promise<Blob>, tenFile: string, ten: string) => {
  const blobPromise = taoBlob();
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('khong-ho-tro');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
    toast.success(`Đã copy ${ten}. Dán (Ctrl+V) vào Zalo hoặc tin nhắn để gửi.`);
  } catch (err) {
    try {
      const blob = await blobPromise;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = tenFile;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast.info(`Trình duyệt không cho copy ảnh, đã tải ${ten} về máy.`);
    } catch {
      console.error('Lỗi copy ảnh:', err);
      toast.error(`Không copy được ${ten}`);
    }
  }
};

export default function PublicInvoicePage() {
  const params = useParams();
  const hoaDonId = params.id as string;
  
  const [hoaDon, setHoaDon] = useState<HoaDon | null>(null);
  const [thanhToanList, setThanhToanList] = useState<ThanhToan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (hoaDonId) {
      fetchInvoiceData();
    }
  }, [hoaDonId]);

  const fetchInvoiceData = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/hoa-don-public/${hoaDonId}`);
      
      if (response.ok) {
        const result = await response.json();
        if (result.success) {
          setHoaDon(result.data.hoaDon);
          setThanhToanList(result.data.thanhToanList || []);
        } else {
          setError(result.message || 'Không thể tải thông tin hóa đơn');
        }
      } else {
        setError('Không thể tải thông tin hóa đơn');
      }
    } catch (error) {
      console.error('Error fetching invoice:', error);
      setError('Có lỗi xảy ra khi tải thông tin hóa đơn');
    } finally {
      setLoading(false);
    }
  };

  // Dựng bản hóa đơn tạm (ẩn) rồi chụp thành canvas — dùng chung cho Xuất PDF và Copy hóa đơn
  const chupHoaDon = async (hoaDon: HoaDon): Promise<HTMLCanvasElement> => {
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
              <p style="margin: 5px 0; font-size: 14px;"><strong>Phòng:</strong> ${getPhongName(hoaDon.phong)}</p>
              <p style="margin: 5px 0; font-size: 14px;"><strong>Khách thuê:</strong> ${getKhachThueName(hoaDon.khachThue)}</p>
              <p style="margin: 5px 0; font-size: 14px;"><strong>Hợp đồng:</strong> ${getMaHopDong(hoaDon.hopDong)}</p>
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
              <span style="color: #10b981;">${formatCurrency(daThanhToanTong(hoaDon))}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 14px;">
              <span>Còn lại:</span>
              <span style="color: #10b981; font-weight: bold;">
                ${formatCurrency(conLaiTong(hoaDon))}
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
      return canvas;
  };

  const handleCopyHoaDon = () => {
    if (!hoaDon) return;
    copyAnh(async () => canvasThanhBlob(await chupHoaDon(hoaDon)), `hoa-don-${hoaDon.maHoaDon}.png`, 'hóa đơn');
  };

  const handleCopyQR = () => {
    if (!hoaDon) return;
    copyAnh(() => taoAnhQR(urlVietQR(conLaiTong(hoaDon), `Thanh toan ${hoaDon.maHoaDon}`)), `qr-${hoaDon.maHoaDon}.png`, 'mã QR');
  };

  const handleScreenshot = async () => {
    if (!hoaDon) return;

    try {
      const canvas = await chupHoaDon(hoaDon);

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

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Đang tải thông tin hóa đơn...</p>
        </div>
      </div>
    );
  }

  if (error || !hoaDon) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-center text-red-600">Lỗi</CardTitle>
          </CardHeader>
          <CardContent className="text-center">
            <p className="text-gray-600 mb-4">{error || 'Không tìm thấy hóa đơn'}</p>
            <Button onClick={() => window.history.back()}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Quay lại
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        {/* Header */}
        <div className="mb-6">
       
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Hóa đơn thuê phòng</h1>
              <p className="text-gray-600">Mã hóa đơn: {hoaDon.maHoaDon}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleCopyHoaDon}>
                <Copy className="h-4 w-4 mr-2" />
                Copy hóa đơn
              </Button>
              <Button variant="outline" onClick={handleScreenshot}>
                <Camera className="h-4 w-4 mr-2" />
                Xuất PDF
              </Button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Hóa đơn chính */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <div className="text-center border-b pb-4">
                  <h2 className="text-2xl font-bold">HÓA ĐƠN THUÊ PHÒNG</h2>
                  <p className="text-lg text-gray-600">{hoaDon.maHoaDon}</p>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Invoice Info */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <h3 className="font-semibold mb-2">Thông tin phòng</h3>
                    <p><strong>Phòng:</strong> {getPhongName(hoaDon.phong)}</p>
                    <p><strong>Khách thuê:</strong> {getKhachThueName(hoaDon.khachThue)}</p>
                    <p><strong>Hợp đồng:</strong> {getMaHopDong(hoaDon.hopDong)}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold mb-2">Thông tin thanh toán</h3>
                    <p><strong>Tháng/Năm:</strong> {hoaDon.thang}/{hoaDon.nam}</p>
                    <p><strong>Hạn thanh toán:</strong> {new Date(hoaDon.hanThanhToan).toLocaleDateString('vi-VN')}</p>
                    <p><strong>Trạng thái:</strong> {getStatusBadge(hoaDon.trangThai)}</p>
                  </div>
                </div>

                {/* Chỉ số điện nước */}
                <div>
                  <h3 className="font-semibold mb-3">Chỉ số điện nước</h3>
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <h4 className="font-medium mb-2">Điện</h4>
                      <div className="space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span>Chỉ số ban đầu:</span>
                          <span>{hoaDon.chiSoDienBanDau || 0} kWh</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Chỉ số cuối kỳ:</span>
                          <span>{hoaDon.chiSoDienCuoiKy || 0} kWh</span>
                        </div>
                        <div className="flex justify-between font-medium">
                          <span>Số điện sử dụng:</span>
                          <span>{hoaDon.soDien || 0} kWh</span>
                        </div>
                      </div>
                    </div>
                    <div>
                      <h4 className="font-medium mb-2">Nước</h4>
                      <div className="space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span>Chỉ số ban đầu:</span>
                          <span>{hoaDon.chiSoNuocBanDau || 0} m³</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Chỉ số cuối kỳ:</span>
                          <span>{hoaDon.chiSoNuocCuoiKy || 0} m³</span>
                        </div>
                        <div className="flex justify-between font-medium">
                          <span>Số nước sử dụng:</span>
                          <span>{hoaDon.soNuoc || 0} m³</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Invoice Details */}
                <div>
                  <h3 className="font-semibold mb-3">Chi tiết hóa đơn</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span>Tiền phòng</span>
                      <span>{formatCurrency(hoaDon.tienPhong)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Tiền điện ({hoaDon.soDien} kWh)</span>
                      <span>{formatCurrency(hoaDon.tienDien)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Tiền nước ({hoaDon.soNuoc} m³)</span>
                      <span>{formatCurrency(hoaDon.tienNuoc)}</span>
                    </div>
                    {hoaDon.phiDichVu.map((phi, index) => (
                      <div key={index} className="flex justify-between">
                        <span>{phi.ten}</span>
                        <span>{formatCurrency(phi.gia)}</span>
                      </div>
                    ))}
                    {(hoaDon.khoanGiamTru || []).map((g, index) => (
                      <div key={`gt-${index}`} className="flex justify-between text-emerald-700">
                        <span>{g.ten}</span>
                        <span>−{formatCurrency(g.soTien)}</span>
                      </div>
                    ))}
                    {Boolean(hoaDon.tienLamTron) && (
                      <div className="flex justify-between text-muted-foreground">
                        <span>Làm tròn</span>
                        <span>{formatCurrency(hoaDon.tienLamTron ?? 0)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Total */}
                <div className="border-t pt-4">
                  <div className="flex justify-between text-lg font-semibold">
                    <span>Tổng tiền:</span>
                    <span>{formatCurrency(hoaDon.tongTien)}</span>
                  </div>
                  {Boolean(hoaDon.noKyTruoc) && (
                    <>
                      <div className="flex justify-between">
                        <span>{(hoaDon.noKyTruoc ?? 0) > 0 ? 'Nợ kỳ trước' : 'Tiền thừa kỳ trước'}:</span>
                        <span className={(hoaDon.noKyTruoc ?? 0) > 0 ? 'text-red-600' : 'text-emerald-600'}>{formatCurrency(hoaDon.noKyTruoc ?? 0)}</span>
                      </div>
                      <div className="flex justify-between font-semibold">
                        <span>Tổng cần thanh toán:</span>
                        <span>{formatCurrency(hoaDon.tongCanThanhToan ?? (hoaDon.tongTien + (hoaDon.noKyTruoc ?? 0)))}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between">
                    <span>Đã thanh toán:</span>
                    <span className="text-green-600">{formatCurrency(daThanhToanTong(hoaDon))}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Còn lại:</span>
                    <span className={conLaiTong(hoaDon) > 0 ? 'text-red-600 font-semibold' : 'text-green-600'}>
                      {formatCurrency(conLaiTong(hoaDon))}
                    </span>
                  </div>
                </div>

                {/* Notes */}
                {hoaDon.ghiChu && (
                  <div>
                    <h3 className="font-semibold mb-2">Ghi chú</h3>
                    <p className="text-gray-600">{hoaDon.ghiChu}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Mã QR và Lịch sử thanh toán */}
          <div className="space-y-6">
            {/* Mã QR Chuyển khoản */}
            {conLaiTong(hoaDon) > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <QrCode className="h-5 w-5" />
                    Quét mã để chuyển khoản
                  </CardTitle>
                  <CardDescription>
                    MB Bank - VietQR
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {/* QR Code */}
                    <div className="flex flex-col items-center gap-3">
                      <img
                        src={urlVietQR(conLaiTong(hoaDon), `Thanh toan ${hoaDon.maHoaDon}`)}
                        alt="VietQR Code"
                        className="w-full max-w-[280px] border-2 border-gray-200 rounded-lg"
                      />
                      <Button variant="outline" size="sm" onClick={handleCopyQR}>
                        <Copy className="h-4 w-4 mr-2" />
                        Copy mã QR
                      </Button>
                    </div>
                    
                    {/* Thông tin chuyển khoản */}
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-2">
                      <div className="text-sm">
                        <div className="text-gray-600">Ngân hàng</div>
                        <div className="font-semibold">{NGAN_HANG.ten}</div>
                      </div>
                      <div className="text-sm">
                        <div className="text-gray-600">Số tài khoản</div>
                        <div className="font-semibold font-mono">{NGAN_HANG.soTaiKhoan}</div>
                      </div>
                      <div className="text-sm">
                        <div className="text-gray-600">Chủ tài khoản</div>
                        <div className="font-semibold">{NGAN_HANG.chuTaiKhoan}</div>
                      </div>
                      <div className="text-sm">
                        <div className="text-gray-600">Số tiền</div>
                        <div className="font-bold text-lg text-red-600">
                          {formatCurrency(conLaiTong(hoaDon))}
                        </div>
                      </div>
                      <div className="text-sm">
                        <div className="text-gray-600">Nội dung chuyển khoản</div>
                        <div className="font-semibold text-blue-600">
                          Thanh toan {hoaDon.maHoaDon}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-gray-500 text-center">
                      💡 Quét mã QR bằng app ngân hàng để thanh toán nhanh
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Lịch sử thanh toán */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5" />
                  Lịch sử thanh toán
                </CardTitle>
                <CardDescription>
                  {thanhToanList.length} giao dịch
                </CardDescription>
              </CardHeader>
              <CardContent>
                {thanhToanList.length > 0 ? (
                  <div className="space-y-4">
                    {thanhToanList.map((thanhToan) => (
                      <div key={thanhToan._id} className="border rounded-lg p-3">
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex items-center gap-2">
                            {getMethodBadge(thanhToan.phuongThuc)}
                          </div>
                          <span className="font-semibold text-green-600">
                            {formatCurrency(thanhToan.soTien)}
                          </span>
                        </div>
                        <div className="text-sm text-gray-600 space-y-1">
                          <div className="flex items-center gap-2">
                            <Calendar className="h-3 w-3" />
                            {new Date(thanhToan.ngayThanhToan).toLocaleDateString('vi-VN')}
                          </div>
                          {thanhToan.thongTinChuyenKhoan && (
                            <div>
                              <div>{thanhToan.thongTinChuyenKhoan.nganHang}</div>
                              <div className="text-xs text-gray-500">
                                {thanhToan.thongTinChuyenKhoan.soGiaoDich}
                              </div>
                            </div>
                          )}
                          {thanhToan.ghiChu && (
                            <div className="text-xs text-gray-500">
                              {thanhToan.ghiChu}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center text-gray-500 py-8">
                    <Receipt className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                    <p>Chưa có giao dịch thanh toán</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Footer note */}
        <div className="mt-6 text-center text-sm text-gray-500">
          <p>Vui lòng thanh toán đúng số tiền và nội dung để được xác nhận tự động</p>
        </div>
      </div>
    </div>
  );
}
