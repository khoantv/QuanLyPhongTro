'use client';

// Dựng ảnh hóa đơn / mã VietQR và copy vào clipboard — dùng chung cho trang hóa đơn,
// danh sách hóa đơn và Bảng thu tiền.
import { toast } from 'sonner';
import type { HoaDon, HopDong, Phong, KhachThue } from '@/types';

// Helper functions
export const getPhongName = (phongId: string | Phong) => {
  if (!phongId) return 'N/A';
  if (typeof phongId === 'object' && phongId.maPhong) {
    return phongId.maPhong;
  }
  return 'N/A';
};

export const getMaHopDong = (hopDong: string | HopDong | null | undefined) => {
  if (hopDong && typeof hopDong === 'object' && hopDong.maHopDong) {
    return hopDong.maHopDong;
  }
  return 'N/A';
};

// Còn phải trả tính cả nợ kỳ trước (API trả tongConLai theo sổ công nợ); hóa đơn cũ không có thì dùng conLai
export const conLaiTong = (hoaDon: HoaDon) => hoaDon.tongConLai ?? hoaDon.conLai;

// Đã thanh toán trên tổng cần thanh toán (nợ kỳ trước + kỳ này), khớp với "Còn lại"
export const daThanhToanTong = (hoaDon: HoaDon) =>
  Math.max(0, (hoaDon.tongCanThanhToan ?? hoaDon.tongTien + (hoaDon.noKyTruoc ?? 0)) - conLaiTong(hoaDon));

export const getKhachThueName = (khachThueId: string | KhachThue) => {
  if (!khachThueId) return 'N/A';
  if (typeof khachThueId === 'object' && khachThueId.hoTen) {
    return khachThueId.hoTen;
  }
  return 'N/A';
};

export const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount);
};

// Tài khoản nhận tiền hiển thị trên hóa đơn và mã VietQR (970422 = mã BIN của MB Bank)
export const NGAN_HANG = {
  maBin: '970422',
  ten: 'MB Bank (Quân đội)',
  soTaiKhoan: '0946090193',
  chuTaiKhoan: 'TRUONG VAN KHOAN',
};

// Nội dung chuyển khoản trong mã QR, dạng ngắn: "P26 T12 HD20261226" (phòng, tháng, mã hóa đơn).
// Bỏ dấu, chỉ giữ chữ/số/khoảng trắng (nhiều ngân hàng lọc ký tự đặc biệt) và giới hạn 25 ký tự
// theo trường "mục đích giao dịch" của chuẩn VietQR.
export const noiDungChuyenKhoan = (hoaDon: HoaDon) => {
  const lamSach = (x: string) => x
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const maPhong = getPhongName(hoaDon.phong);
  const phong = maPhong === 'N/A' ? '' : `P${lamSach(maPhong).replace(/ /g, '')} `;
  return lamSach(`${phong}T${hoaDon.thang} ${hoaDon.maHoaDon || ''}`).slice(0, 25).trim();
};

// Dùng thẳng .svg: link .png chuyển hướng (301) sang .svg mà bước chuyển hướng không có header CORS,
// nên trình duyệt chặn khi vẽ ảnh lên canvas để copy.
export const urlVietQR = (soTien: number, noiDung: string) =>
  `https://img.vietqr.io/image/${NGAN_HANG.maBin}-${NGAN_HANG.soTaiKhoan}-compact2.svg?amount=${soTien}&addInfo=${encodeURIComponent(noiDung)}&accountName=${encodeURIComponent(NGAN_HANG.chuTaiKhoan)}`;

export const canvasThanhBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không tạo được ảnh'))), 'image/png'));

// Vẽ ảnh VietQR (SVG, cho phép CORS) lên canvas để lấy PNG
export const taoAnhQR = async (url: string): Promise<Blob> => {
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
export const copyAnh = async (taoBlob: () => Promise<Blob>, tenFile: string, ten: string) => {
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
    } catch (loiTaoAnh) {
      console.error('Lỗi copy ảnh:', err, loiTaoAnh);
      const chiTiet = loiTaoAnh instanceof Error ? loiTaoAnh.message : String(loiTaoAnh);
      toast.error(`Không copy được ${ten}`, { description: chiTiet });
    }
  }
};

// Dựng bản hóa đơn tạm (ẩn) rồi chụp thành canvas — dùng chung cho Xuất PDF và Copy hóa đơn
export const chupHoaDon = async (hoaDon: HoaDon): Promise<HTMLCanvasElement> => {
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
    try {
      // Chụp ảnh (html2canvas-pro đọc được màu oklch của Tailwind v4; allowTaint=false để toBlob không bị chặn)
      const { default: html2canvas } = await import('html2canvas-pro');
      return await html2canvas(tempElement, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff'
      });
    } finally {
      // Xóa element tạm thời (kể cả khi chụp lỗi)
      tempElement.remove();
    }
};

// Tải hóa đơn (kèm nợ kỳ trước) theo id rồi chụp thành PNG
export const taoAnhHoaDonTheoId = async (hoaDonId: string): Promise<Blob> => {
  const res = await fetch(`/api/hoa-don-public/${hoaDonId}`);
  const kq = await res.json().catch(() => null);
  if (!res.ok || !kq?.success) throw new Error(kq?.message || 'Không tải được hóa đơn');
  return canvasThanhBlob(await chupHoaDon(kq.data.hoaDon as HoaDon));
};

export const copyHoaDonTheoId = (hoaDonId: string, maHoaDon?: string) =>
  copyAnh(() => taoAnhHoaDonTheoId(hoaDonId), `hoa-don-${maHoaDon || hoaDonId}.png`, maHoaDon ? `hóa đơn ${maHoaDon}` : 'hóa đơn');

// Tải hóa đơn theo id rồi vẽ mã VietQR với số tiền còn phải trả (kể cả nợ kỳ trước) — như trang hóa đơn
export const taoAnhQRTheoId = async (hoaDonId: string): Promise<Blob> => {
  const res = await fetch(`/api/hoa-don-public/${hoaDonId}`);
  const kq = await res.json().catch(() => null);
  if (!res.ok || !kq?.success) throw new Error(kq?.message || 'Không tải được hóa đơn');
  const hoaDon = kq.data.hoaDon as HoaDon;
  const soTien = conLaiTong(hoaDon);
  if (!(soTien > 0)) throw new Error('Hóa đơn đã thanh toán đủ, không cần mã QR');
  return taoAnhQR(urlVietQR(soTien, noiDungChuyenKhoan(hoaDon)));
};

export const copyQRTheoId = (hoaDonId: string, maHoaDon?: string) =>
  copyAnh(() => taoAnhQRTheoId(hoaDonId), `qr-${maHoaDon || hoaDonId}.png`, maHoaDon ? `mã QR ${maHoaDon}` : 'mã QR');
