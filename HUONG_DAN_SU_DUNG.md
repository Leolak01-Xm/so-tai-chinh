# HƯỚNG DẪN CÀI ĐẶT, SỬ DỤNG VÀ BẢO TRÌ — SỔ TÀI CHÍNH (QLCT)

Ứng dụng **Sổ Tài Chính** là ứng dụng quản lý tài chính cá nhân xây dựng theo chuẩn **Progressive Web App (PWA)**, hoạt động **100% ngoại tuyến (Offline)**, lưu trữ bền vững cục bộ bằng **IndexedDB** và **không tự ý gửi dữ liệu tài chính lên máy chủ bên ngoài**.

---

## 1. HƯỚNG DẪN CÀI ĐẶT VÀ CHẠY TRÊN MÁY TÍNH (WINDOWS)

Ứng dụng không yêu cầu cài đặt Node.js, không cần biên dịch phức tạp và không phát sinh chi phí.

### Cách 1: Chạy nhanh bằng 1 cú nhấp chuột (Khuyên dùng)
1. Mở thư mục mã nguồn: `d:\MKTuannn\QLCT`.
2. Nhấp đúp vào tệp **`Chay_Ung_Dung.bat`**.
3. Máy chủ cục bộ sẽ tự động khởi chạy bằng Python 3 (đã có sẵn trên máy) và tự động mở trình duyệt tại địa chỉ:
   - `http://localhost:8080`
4. Cửa sổ dòng lệnh sẽ hiển thị thêm địa chỉ mạng Wi-Fi nội bộ (ví dụ `http://192.168.1.x:8080`) để truy cập từ điện thoại cùng mạng Wi-Fi.

### Cách 2: Cài đặt thành ứng dụng Windows độc lập (Desktop App / PWA)
1. Mở ứng dụng trên trình duyệt **Microsoft Edge** hoặc **Google Chrome** tại `http://localhost:8080`.
2. Nhấn vào biểu tượng **Cài đặt ứng dụng (Install)** ở góc phải thanh địa chỉ (hoặc nhấn nút **"Cài lên thiết bị"** ở góc dưới thanh bên trái).
3. Chọn **Cài đặt (Install)** — ứng dụng sẽ có biểu tượng riêng ngoài màn hình Desktop và Start Menu, chạy như một phần mềm Windows độc lập.

> **Mẹo dùng nhanh trên máy tính:** Nhấn phím **`N`** ở bất kỳ màn hình nào để mở ngay khung **Ghi giao dịch nhanh**.

---

## 2. HƯỚNG DẪN SỬ DỤNG VÀ CÀI ĐẶT TRÊN ĐIỆN THOẠI (ANDROID / iOS)

### Cách A: Truy cập trong mạng Wi-Fi gia đình (từ máy tính Windows)
1. Chạy **`Chay_Ung_Dung.bat`** trên máy tính Windows.
2. Xem dòng **`Dien thoai (Wi-Fi): http://192.168.x.x:8080`** hiện trên màn hình máy tính.
3. Mở trình duyệt trên điện thoại (cùng mạng Wi-Fi) và nhập đúng địa chỉ đó.
   *(Nếu Windows Firewall hỏi quyền truy cập mạng riêng tư Private Network, chọn **Allow access**).*

### Cách B: Đưa lên mạng miễn phí để dùng mọi lúc mọi nơi & cài như App thật (Khuyên dùng cho điện thoại)
Vì ứng dụng là Web tĩnh (Static PWA) và dữ liệu nằm riêng trên từng trình duyệt của bạn, bạn có thể đưa thư mục `d:\MKTuannn\QLCT` lên các dịch vụ hosting tĩnh miễn phí hỗ trợ HTTPS như **GitHub Pages**, **Cloudflare Pages**, **Netlify** hoặc **Vercel**:
- **Trên Android (Chrome):** Mở đường dẫn HTTPS → Nhấn biểu tượng menu `⋮` → Chọn **"Cài đặt ứng dụng"** hoặc **"Thêm vào màn hình chính"**.
- **Trên iPhone / iPad (Safari):** Mở đường dẫn HTTPS bằng Safari → Nhấn nút **Chia sẻ (Share)** ở thanh dưới → Chọn **"Thêm vào MH chính" (Add to Home Screen)** → Nhấn **Thêm**.

Sau khi cài lên màn hình chính, ứng dụng hoạt động **ngay cả khi tắt mạng (Offline)** và có nút tròn **`+`** ở giữa thanh dưới để ghi thu – chi nhanh chỉ trong vài giây.

---

## 3. HƯỚNG DẪN SỬ DỤNG CÁC CHỨC NĂNG CHÍNH

1. **Quỹ tài chính (`Quỹ tài chính`)**:
   - Tạo không giới hạn các quỹ (Quỹ tiền mặt, Quỹ lương, Quỹ tiết kiệm, Quỹ ăn uống, Quỹ dự phòng...).
   - Đặt số dư ban đầu, ngày bắt đầu quản lý, mục đích sử dụng.
   - Nhấn vào từng quỹ để mở **trang quản lý riêng** gồm số dư hiện tại, lịch thu – chi riêng, biểu đồ biến động số dư và lịch sử giao dịch của quỹ đó.
   - Dùng **Chuyển quỹ** khi chuyển tiền giữa các quỹ (tự động trừ quỹ nguồn, cộng quỹ nhận, không tính trùng vào Thu/Chi và không làm thay đổi tổng tài sản).
   - Dùng **Điều chỉnh số dư** khi đối soát tiền thực tế (tách biệt hoàn toàn với Thu nhập và Chi tiêu).
2. **Ghi chép thu – chi theo từng ngày (`Lịch thu – chi`)**:
   - Hiển thị lịch theo tháng với màu sắc phân biệt ngày có thu, có chi, hoặc cả hai.
   - Nhấn vào bất kỳ **Thẻ ngày** nào (kể cả ngày trong quá khứ) để xem chi tiết, thêm nhiều giao dịch, sửa/xóa giao dịch và xem tự động: **Tổng thu ngày**, **Tổng chi ngày**, **Chênh lệch**, và **Số dư cuối ngày**.
   - Sửa hoặc xóa bất kỳ giao dịch cũ nào đều tự động tính lại số dư của toàn bộ các ngày sau đó.
3. **Ngân sách & Cảnh báo (`Ngân sách`)**:
   - Thiết lập hạn mức chi tiêu theo từng tháng cho từng danh mục (có nút sao chép nhanh từ tháng trước).
   - Tự động cảnh báo màu vàng khi đạt **80%** và màu đỏ khi **vượt 100%** hạn mức.
4. **Báo cáo, Biểu đồ & Phân tích tự động (`Tổng quan`, `Báo cáo & Phân tích`)**:
   - Bộ lọc linh hoạt theo Ngày, Tuần, Tháng, Quý, Năm hoặc Khoảng thời gian tùy chọn.
   - 5 loại biểu đồ trực quan (Tròn, Cột Thu–Chi, Đường biến động số dư, So sánh danh mục, Tiến độ ngân sách).
   - Nhận xét tự động bằng tiếng Việt 100% dựa trên số liệu thực tế.
5. **Khóa bảo mật bằng mã PIN (`Dữ liệu & Cài đặt`)**:
   - Thiết lập mã khóa PIN/mật khẩu (mã hóa cục bộ bằng SHA-256) để bảo vệ dữ liệu tài chính cá nhân.

---

## 4. HƯỚNG DẪN SAO LƯU VÀ KHÔI PHỤC DỮ LIỆU

### Sao lưu toàn bộ dữ liệu (JSON — Khuyên dùng định kỳ)
1. Vào mục **Dữ liệu & Cài đặt**.
2. Nhấn **"Sao lưu toàn bộ dữ liệu (.json)"**.
3. Trình duyệt sẽ tải về tệp có dạng `SoTaiChinh_SaoLuu_YYYY-MM-DD.json`. Lưu tệp này vào Google Drive, USB hoặc thư mục an toàn.

### Khôi phục dữ liệu từ bản sao lưu JSON
1. Vào mục **Dữ liệu & Cài đặt** → Nhấn **"Khôi phục từ tệp sao lưu (.json)"**.
2. Chọn tệp `.json` đã sao lưu.
3. Chọn **Gộp vào dữ liệu hiện có** (chỉ thêm dữ liệu chưa có) hoặc **Thay thế toàn bộ**.
4. Trước khi thay đổi, hệ thống luôn **tự động chụp lại 1 bản an toàn** trên thiết bị để bạn có thể quay lại ngay nếu chọn nhầm tệp.

### Xuất & Nhập bằng Excel (`.xlsx`) và xuất PDF
- **Xuất Excel (`.xlsx`):** Vào **Báo cáo & Phân tích** hoặc **Dữ liệu & Cài đặt** → Nhấn **Tải file Excel** để nhận bảng tính gồm 6 trang (`Tong_Quan`, `Giao_Dich`, `Chuyen_Quy_Dieu_Chinh`, `Quy_Tai_Chinh`, `Ngan_Sach`, `Danh_Muc`).
- **Nhập từ Excel (`.xlsx`):** Nhấn **Tải file mẫu** để xem cấu trúc cột chuẩn, sau đó chọn **Chọn file Excel** để nhập dữ liệu hàng loạt.
- **Xuất báo cáo PDF:** Nhấn **Xuất báo cáo PDF** → Trong cửa sổ in chọn **Lưu dưới dạng PDF (Save as PDF)** để có báo cáo A4 tiếng Việt đầy đủ, sắc nét.

---

## 5. HƯỚNG DẪN CẬP NHẬT ỨNG DỤNG MÀ KHÔNG MẤT DỮ LIỆU

Dữ liệu người dùng được lưu hoàn toàn trong **IndexedDB** của trình duyệt (tách biệt với mã nguồn HTML/CSS/JS), và cơ chế nâng cấp cơ sở dữ liệu (`js/db.js`) được thiết kế **không bao giờ xóa bảng dữ liệu cũ**. Tuy nhiên, hãy luôn thực hiện theo 3 bước an toàn sau khi cập nhật phiên bản mới:

1. **Bước 1 — Sao lưu trước khi cập nhật:**
   Mở ứng dụng → **Dữ liệu & Cài đặt** → Nhấn **"Sao lưu toàn bộ dữ liệu (.json)"** để cất giữ bản sao dự phòng.
2. **Bước 2 — Cập nhật mã nguồn:**
   - Nếu chạy trên Windows: Đóng cửa sổ `Chay_Ung_Dung.bat`, ghi đè các tệp mã nguồn mới vào thư mục `d:\MKTuannn\QLCT`, sau đó mở lại `Chay_Ung_Dung.bat`.
   - Nếu đang chạy trên web hosting (GitHub Pages/Netlify/Vercel): Đẩy phiên bản mới lên hosting.
   - *Lưu ý cho lập trình viên:* Khi phát hành phiên bản mới, hãy tăng hằng số `CACHE_NAME` trong `sw.js` (ví dụ `qlct-app-cache-v1.1.0`) và `APP_VERSION` trong `js/constants.js` để trình duyệt tự làm mới giao diện mà vẫn giữ nguyên 100% dữ liệu trong IndexedDB.
3. **Bước 3 — Kiểm tra lại:**
   Tải lại trang (nhấn `Ctrl + F5` trên máy tính hoặc đóng/mở lại ứng dụng trên điện thoại). Toàn bộ quỹ, giao dịch, danh mục và ngân sách của bạn vẫn được giữ nguyên vẹn.

---

## 6. CHẠY BỘ KIỂM THỬ TỰ ĐỘNG

Khi máy chủ cục bộ đang chạy (`Chay_Ung_Dung.bat`), bạn có thể mở đường dẫn:
- `http://localhost:8080/tests/run_tests.html`

Trang sẽ tự động kiểm thử 8 kịch bản cốt lõi: phép tính số nguyên VNĐ, tổng hợp thẻ ngày, chuyển tiền giữa các quỹ không đổi tổng tài sản, sửa/xóa giao dịch quá khứ tự tính lại số dư, điều chỉnh số dư, ngưỡng cảnh báo ngân sách 80%/100%, phân tích bất thường theo tháng và mã hóa mã khóa PIN.
