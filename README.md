# FavSongsEngine

**FavSongsEngine** là ứng dụng lọc và tìm nhạc YouTube bằng AI chạy cục bộ hoàn toàn trên máy tính của bạn (BYOK — dùng chính Gemini API Key miễn phí của bạn, không có máy chủ trung gian). Thay vì chỉ đọc tên bài hát hay thể loại, AI sẽ **nghe trực tiếp âm thanh thật** để hiểu gu nhạc của bạn, chấm điểm từng bài, loại bỏ các bài làm tuột mood và gom thành Playlist riêng để mang đi nghe trên điện thoại.

> **Lần đầu mở ứng dụng**, FavSongsEngine sẽ hiện **hướng dẫn tương tác trực quan khoanh vùng từng khu vực quan trọng**. Bạn có thể xem lại bất kỳ lúc nào qua nút **`Hướng dẫn`** ở góc dưới bên trái.

---

## Tính năng chính (`v0.3.0`)

- **Thiết lập gu bài bản qua Wizard 3 bước:** Chọn ngôn ngữ nhạc ưu tiên, trọng số chấm điểm (`Melody / Beat / Vocal / Lyric`), bối cảnh nghe, **Hard Veto** (loại thẳng) vs **Soft Dislike** (trừ nhẹ), và bài mẫu thích/ghét (hỗ trợ cả dán link YouTube lẫn **gõ tên bài hát/nghệ sĩ để tìm nhanh 1 chạm**).
- **Hồ sơ gu trực quan (Visual DNA) & tự học dần:** Xem/sửa gu gốc dạng thẻ trực quan kèm thanh **`% Độ hiểu gu`**, thẻ câu hỏi 1 chạm lấp vùng AI chưa rõ, ghi nhận hành vi nghe cục bộ (lưu bài, nghe hết, tua sớm) để tinh chỉnh gu theo từng đợt — có **Lịch sử thay đổi + Hoàn tác 1 chạm** và hỏi duyệt trước khi sửa Hard Veto.
- **Tách bạch Gu gốc & Gu từng Playlist:** Giữ chất lượng nền & Cổng Phủ Quyết từ gu gốc, nhưng mỗi Playlist có thể có vibe/thể loại riêng biệt (Đi đường, Chill tối, Tập trung, Workout...).
- **Tìm nhạc & Đánh giá hàng loạt bằng âm thanh thật:** AI nghe trực tiếp đoạn nổi bật (64kbps stereo), phân tích theo từng mốc thời gian để bạn bấm nhảy thẳng vào đoạn hay nhất.
- **Trình phát tích hợp + Vinyl Widget:** Nghe thử ngay trong app (âm lượng mặc định `10%` tự nhớ), mở thẳng Playlist sang YouTube hoặc xuất file `.m3u`.

---

## Giao diện ứng dụng

| Khám phá & Tạo Playlist | Đánh giá hàng loạt link YouTube |
| :---: | :---: |
| ![Giao diện Khám phá](docs/screenshots/discover.png) | ![Giao diện Đánh giá](docs/screenshots/evaluate.png) |

| Hồ sơ gu nhạc & Trò chuyện tinh chỉnh |
| :---: |
| ![Giao diện Hồ sơ gu](docs/screenshots/profile.png) |

---

## Tải về & Cài đặt (không cần biết lập trình)

Bấm vào trang **[Tải bản mới nhất (Releases)](https://github.com/Iris6002/FavSongsEngine/releases)**, kéo xuống mục **Assets** của bản mới nhất ở trên cùng và tải đúng file cho máy của bạn:

### 1. Máy Windows (Windows 10 / 11)
1. Tải file có đuôi **`.exe`** (ví dụ `FavSongsEngine Setup 0.3.0.exe`) rồi nhấp đúp để cài đặt như phần mềm bình thường.
   - *Nếu Windows hiện cảnh báo "Windows protected your PC":* bấm **`More info`** → bấm **`Run anyway`**.
2. Cài thêm bộ hỗ trợ tải nhạc từ YouTube (chỉ làm **1 lần duy nhất**):
   - Bấm nút **Start** → gõ **`PowerShell`** → nhấn **Enter**.
   - Dán dòng dưới đây vào rồi nhấn **Enter**, đợi chạy xong:
     ```powershell
     winget install yt-dlp.yt-dlp Gyan.FFmpeg
     ```
3. Mở **FavSongsEngine** từ màn hình chính (Desktop).

### 2. Máy Mac (macOS — chip M1 / M2 / M3 / M4)
1. Tải file có đuôi **`.dmg`** (ví dụ `FavSongsEngine-0.3.0-arm64.dmg`), nhấp đúp để mở rồi kéo **`FavSongsEngine`** vào thư mục **Applications**.
2. Cài thêm bộ hỗ trợ tải nhạc từ YouTube (chỉ làm **1 lần duy nhất**):
   - Nhấn **`Cmd + Space`** → gõ **`Terminal`** → nhấn **Enter**.
   - Dán dòng dưới đây vào rồi nhấn **Enter**, đợi chạy xong:
     ```bash
     brew install yt-dlp ffmpeg
     ```
3. Mở **`FavSongsEngine`** trong **Applications**.
   - *Nếu Mac báo không mở được vì tải từ mạng:* bấm **chuột phải** vào `FavSongsEngine` → chọn **`Open`** → bấm **`Open`** một lần nữa.

### 3. Máy Linux (Ubuntu / Debian / Fedora / Arch)
1. Tải file có đuôi **`.AppImage`** ở trang [Releases](https://github.com/Iris6002/FavSongsEngine/releases).
2. Bấm chuột phải vào file → **Properties → Permissions → Allow executing file as program**, rồi nhấp đúp để mở.
3. Cài bộ hỗ trợ âm thanh (chỉ làm **1 lần duy nhất**):
   ```bash
   sudo apt install -y yt-dlp ffmpeg
   ```

---

## Lấy chìa khoá AI miễn phí (Gemini API Key)

1. Vào trang [Google AI Studio](https://aistudio.google.com/apikey) và đăng nhập bằng Gmail (hoặc bấm trực tiếp nút **`Lấy API Key miễn phí`** trong mục **Cài đặt** của app).
2. Bấm nút **`Create API key`** → bấm **`Copy`**.
3. Mở **FavSongsEngine** → chọn mục **`Cài đặt`** ở cột bên trái → dán đoạn mã vào ô **`Gemini API Key`** → bấm **`Lưu cài đặt`**.
4. Hệ thống sẽ **tự động chọn model tối ưu** cho từng tính năng và **tự chuyển sang model dự phòng** khi server bận — bạn không cần tự cấu hình model.

---

## Riêng tư & Bảo mật
Toàn bộ API Key, hồ sơ gu nhạc, playlist, tín hiệu nghe và lịch sử đều chỉ lưu cục bộ ngay trên máy tính của bạn — không có máy chủ trung gian, không đăng ký tài khoản, không thu thập dữ liệu.

---

## Dành cho lập trình viên (Chạy từ mã nguồn)

**Yêu cầu:** Node.js (v20+), `yt-dlp`, và `ffmpeg` trong PATH.

```bash
git clone https://github.com/Iris6002/FavSongsEngine.git
cd FavSongsEngine
npm install

# Chạy bản web dev (API + Vite)
npm run dev

# Hoặc build & chạy ứng dụng Desktop (Electron)
npm run desktop

# Kiểm tra TypeScript
npm run typecheck
```

---

## Giấy phép (License)
Phát hành theo [MIT License](./LICENSE) © 2026 [Iris6002](https://github.com/Iris6002). Bạn được tự do sử dụng, chỉnh sửa và phát triển tiếp miễn là giữ lại thông báo bản quyền.
