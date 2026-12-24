import { describe, expect, it } from 'vitest';
import { tinhDaDong, type ButToanLean } from './tinh-da-dong';

const K = 'k1' as never;
let n = 0;
// ngay: ngày phát sinh (ngày nộp / ngày lập); thứ tự mảng = thứ tự nhập vào app
const bt = (loai: string, soTien: number, ngay: string, extra: Partial<ButToanLean> = {}): ButToanLean =>
  ({ _id: String(++n) as never, khachThue: K, loai, soTien, ngayTao: new Date(2027, 0, n), ngayGhiNhan: new Date(ngay), ...extra });
const hd = (id: string, soTien: number, ngay: string) => bt('hoaDon', soTien, ngay, { hoaDon: id as never });
const thu = (soTien: number, ngay: string, hoaDonThu: string | null) => bt('thanhToan', -soTien, ngay, { hoaDonThu });

describe('tinhDaDong', () => {
  it('khoản thu nhập trong kỳ của hóa đơn', () => {
    const s = [hd('T10', 1000, '2026-10-21'), thu(1000, '2026-10-25', 'T10'), hd('T11', 800, '2026-11-21')];
    expect(tinhDaDong('T10', s, 1000, 0)).toMatchObject({ daDong: 1000, conThieu: 0 });
    expect(tinhDaDong('T11', s, 800, 0)).toMatchObject({ daDong: 0, conThieu: 800 });
  });

  it('nộp tiền tháng 11 ngày 28/11 nhưng nhập sau khi đã lập hóa đơn tháng 12 (phòng 24)', () => {
    const s = [hd('T11', 1337000, '2026-11-22'), hd('T12', 1157500, '2026-12-24'), thu(1337000, '2026-11-28', 'T11')];
    expect(tinhDaDong('T11', s, 1337000, 0)).toMatchObject({ daDong: 1337000, conThieu: 0 });
    // Tháng 12: cần đóng = 1.157.500 + nợ kỳ trước 1.337.000 (đã trả) → chưa đóng, còn thiếu tiền kỳ này
    expect(tinhDaDong('T12', s, 2494500, 1337000)).toMatchObject({ daDong: 0, conThieu: 1157500, noDaTraMuon: 1337000 });
  });

  it('trả gộp nợ tháng 10 + tháng 11 sau khi lập hóa đơn tháng 11 (phòng 17) — tính cho tháng 11', () => {
    const s = [hd('T10', 1199500, '2026-11-20'), hd('T11', 1106500, '2026-11-22'), thu(2306000, '2026-11-30', 'T10')];
    expect(tinhDaDong('T10', s, 1199500, 0)).toMatchObject({ daDong: 0, conThieu: 1199500 });
    expect(tinhDaDong('T11', s, 2306000, 1199500)).toMatchObject({ daDong: 2306000, conThieu: 0, noDaTraMuon: 0 });
  });

  it('dữ liệu nhập bù: khoản thu ghi cho chính hóa đơn, ngày nộp trước ngày lập', () => {
    const s = [hd('T10', 1390500, '2026-11-20'), thu(1390500, '2026-10-21', 'T10'), hd('T11', 1337000, '2026-11-22')];
    expect(tinhDaDong('T10', s, 1390500, 0)).toMatchObject({ daDong: 1390500, conThieu: 0 });
  });

  it('khoản thu chung (không gắn hóa đơn) tính cho hóa đơn đang mở lúc nhập', () => {
    const s = [hd('T11', 1000, '2026-11-21'), hd('T12', 900, '2026-12-21'), thu(1900, '2026-11-30', null)];
    expect(tinhDaDong('T11', s, 1000, 0)).toMatchObject({ daDong: 0, conThieu: 1000 });
    expect(tinhDaDong('T12', s, 1900, 1000)).toMatchObject({ daDong: 1900, conThieu: 0 });
  });

  it('nộp nợ tháng 10 trước khi lập 2 hóa đơn sau nhưng nhập muộn: các hóa đơn sau đều giảm còn thiếu', () => {
    const s = [hd('T10', 500, '2026-10-21'), hd('T11', 600, '2026-11-21'), hd('T12', 700, '2026-12-21'), thu(500, '2026-11-01', 'T10')];
    expect(tinhDaDong('T10', s, 500, 0)).toMatchObject({ daDong: 500, conThieu: 0 });
    expect(tinhDaDong('T11', s, 1100, 500)).toMatchObject({ daDong: 0, conThieu: 600, noDaTraMuon: 500 });
    expect(tinhDaDong('T12', s, 1800, 1100)).toMatchObject({ daDong: 0, conThieu: 1300, noDaTraMuon: 500 });
  });

  it('nộp nợ tháng 10 sau khi lập hóa đơn tháng 11, nhập sau khi lập tháng 12: tính cho kỳ tháng 11', () => {
    const s = [hd('T10', 500, '2026-10-21'), hd('T11', 600, '2026-11-21'), hd('T12', 700, '2026-12-21'), thu(500, '2026-11-25', 'T10')];
    expect(tinhDaDong('T10', s, 500, 0)).toMatchObject({ daDong: 0, conThieu: 500 });
    expect(tinhDaDong('T11', s, 1100, 500)).toMatchObject({ daDong: 500, conThieu: 600, noDaTraMuon: 0 });
    expect(tinhDaDong('T12', s, 1800, 1100)).toMatchObject({ daDong: 0, conThieu: 1300, noDaTraMuon: 500 });
  });

  it('hóa đơn không có trong sổ', () => {
    expect(tinhDaDong('X', [], 700, 0)).toEqual({ daDong: 0, boQua: 0, conThieu: 700, noDaTraMuon: 0 });
  });
});
