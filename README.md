# Sổ Tài Chính (QLCT) — Ứng dụng Quản Lý Tài Chính Cá Nhân (PWA)

Ứng dụng quản lý tài chính cá nhân hiện đại, hoạt động **100% ngoại tuyến (Offline)** trên máy tính Windows, trình duyệt web và điện thoại **Android / iOS**.

## Tính năng nổi bật
- **Quản lý không giới hạn các quỹ tiền**: Tiền mặt, Lương, Tiết kiệm, Ăn uống, Dự phòng... Mỗi quỹ có trang quản lý riêng, lịch thu – chi riêng và biểu đồ biến động số dư riêng.
- **Chuyển tiền giữa các quỹ & Điều chỉnh số dư**: Tách biệt hoàn toàn với Thu nhập và Chi tiêu, đảm bảo không tính trùng và không làm sai lệch tổng tài sản.
- **Lịch thu – chi theo từng ngày**: Nhấn vào từng thẻ ngày (hỗ trợ cả ngày trong quá khứ) để thêm/sửa/xóa giao dịch; tự động tính **Tổng thu, Tổng chi, Chênh lệch và Số dư cuối ngày**.
- **Ngân sách & Cảnh báo tự động**: Đặt hạn mức chi tiêu từng danh mục theo từng tháng, tự động cảnh báo ở mức **80%** và khi **vượt 100%**.
- **Bảng điều khiển, 5 biểu đồ & Phân tích tiếng Việt tự động**: So sánh theo Ngày/Tuần/Tháng/Quý/Năm/Tùy chọn và đưa ra nhận xét thực tế hoàn toàn từ dữ liệu đã ghi nhận.
- **Xuất/Nhập Excel (`.xlsx`), Xuất PDF A4, Sao lưu/Khôi phục JSON & Khóa mã PIN (SHA-256)**.
- **Bảo mật tuyệt đối**: Dữ liệu lưu cục bộ bằng **IndexedDB** ngay trên thiết bị, không gửi lên máy chủ bên ngoài.

## Chạy nhanh trên máy tính Windows khác
1. Tải mã nguồn về máy tại https://github.com/Leolak01-Xm/so-tai-chinh (nhấn nút **Code → Download ZIP** và giải nén, hoặc chạy `git clone https://github.com/Leolak01-Xm/so-tai-chinh.git`).
2. Nhấp đúp vào tệp **`Chay_Ung_Dung.bat`** (yêu cầu máy có cài sẵn Python 3).
3. Trình duyệt tự động mở `http://localhost:8080`. Có thể nhấn biểu tượng **Install (Cài đặt)** trên thanh địa chỉ Chrome/Edge để cài thành phần mềm Windows độc lập.

## Cài đặt trực tiếp lên điện thoại (Android & iOS)
Mở trực tiếp đường dẫn ứng dụng trên điện thoại:
👉 **https://leolak01-xm.github.io/so-tai-chinh/**

- **Android (Chrome):** Menu `⋮` → **Cài đặt ứng dụng (Install app)** / **Thêm vào màn hình chính**.
- **iPhone / iPad (Safari):** Nút **Chia sẻ (Share)** → **Thêm vào MH chính (Add to Home Screen)**.

Xem hướng dẫn đầy đủ tại [HUONG_DAN_SU_DUNG.md](./HUONG_DAN_SU_DUNG.md).
