# FavSongsEngine

**FavSongsEngine** là ứng dụng chạy hoàn toàn trên máy cá nhân (local, mã nguồn mở), dùng **Gemini API Key cá nhân của bạn** để **nghe trực tiếp âm thanh thật từ YouTube** — không đoán mò theo tiêu đề — từ đó xây dựng Hồ sơ Gu Âm Nhạc, lọc bỏ các bài làm tuột mood và quản lý Playlist theo từng gu riêng.

## Tính năng chính
- **Nghe âm thanh thật theo trình tự thời gian:** Tải audio tạm qua `yt-dlp` + `ffmpeg`, AI nghe từ Intro → Verse → Drop → Outro và phân tích chi tiết kèm timestamp.
- **Tự động điều phối & dự phòng Model Gemini:** App tự phân công model phù hợp cho từng tác vụ (phân tích âm thanh, tư vấn gu, tìm kiếm) và tự động chuyển model dự phòng nếu server quá tải.
- **Playlist hợp nhất Hồ sơ gu:** Mỗi Playlist chứa đồng thời quy tắc lọc gu riêng (kèm màu đại diện & chế độ Khám phá) và danh sách bài hát đã lưu.
- **Trình phát tích hợp + Vinyl Widget:** Bấm trực tiếp vào timestamp AI nhận xét để nghe ngay đoạn đó, xuất Playlist sang YouTube hoặc `.m3u` chỉ với 1 chạm.
- **Song ngữ Tiếng Việt & English**, hỗ trợ giao diện Sáng / Tối với nền kính trong suốt.

---

## Hướng dẫn cài đặt & sử dụng

### Cách 1: macOS (Apple Silicon — M1/M2/M3/M4) — Tải bản cài sẵn
1. Vào mục **[Releases](https://github.com/Iris6002/FavSongsEngine/releases)**, tải file `FavSongsEngine-0.2.0-beta.1-mac-arm64.zip` và giải nén ra `FavSongsEngine.app`.
2. Cài công cụ tải & xử lý âm thanh (mở **Terminal** và chạy):
   ```bash
   brew install yt-dlp ffmpeg
   ```
3. Mở `FavSongsEngine.app` *(nếu macOS báo chưa xác minh nhà phát triển: bấm chuột phải vào app → chọn **Open**)*.
4. Vào **Cài đặt** → dán **Gemini API Key** (lấy miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey)) → bấm **Lưu cài đặt**.

### Cách 2: Windows (10 / 11)
*(Bản `.exe` cài 1 chạm cho Windows sẽ được bổ sung ở bản Beta tiếp theo — hiện bạn chạy nhanh trong 3 bước sau):*
1. Cài **Node.js**, **yt-dlp** và **ffmpeg** (mở **PowerShell** hoặc **Command Prompt** và chạy):
   ```powershell
   winget install OpenJS.NodeJS.LTS yt-dlp.yt-dlp Gyan.FFmpeg
   ```
   *(Sau khi cài xong, đóng và mở lại PowerShell để nhận lệnh mới.)*
2. Tải mã nguồn về máy (bấm nút xanh **Code → Download ZIP** ở góc trên trang này rồi giải nén, hoặc chạy `git clone https://github.com/Iris6002/FavSongsEngine.git`).
3. Mở thư mục vừa giải nén:
   - **Chạy chế độ Desktop App (có Vinyl Widget):** mở PowerShell tại thư mục đó và chạy:
     ```powershell
     npm install
     npm run desktop
     ```
   - **Hoặc chạy nhanh dạng Web local:** nhấp đúp file `start.bat` rồi mở trình duyệt tại `http://localhost:5173`.
4. Vào **Cài đặt** → dán **Gemini API Key** (lấy miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey)) → bấm **Lưu cài đặt**.

---

## Đóng gói tự tạo file cài đặt (cho dev)
- **macOS:** `npm run package:mac` (hoặc `npm run package:dmg`)
- **Windows (`.exe`):** chạy `npm run package:win` trên máy Windows

## Quyền riêng tư
Toàn bộ API Key, hồ sơ gu, playlist và lịch sử nghe đều chỉ lưu cục bộ trên máy của bạn (`user-data/`), không gửi về bất kỳ máy chủ trung gian nào ngoài Google Gemini API khi bạn bấm phân tích.
