# FavSongsEngine

**FavSongsEngine** là ứng dụng nghe và lọc nhạc YouTube bằng AI chạy trực tiếp trên máy tính của bạn. Thay vì chỉ đọc tên bài hát, AI sẽ **nghe trực tiếp âm thanh thật** để hiểu gu nhạc của bạn, chấm điểm từng bài, loại bỏ các bài làm tuột mood và gom thành Playlist riêng để mang đi nghe trên điện thoại.

---

## Tải về & Mở ứng dụng (dành cho người dùng phổ thông)

> **Cách nhanh nhất (khuyên dùng):** Vào trang **[Tải bản mới nhất (Releases)](https://github.com/Iris6002/FavSongsEngine/releases)** rồi chọn đúng file cho máy của bạn ở mục **Assets**:

### 1. Máy Windows (Windows 10 / 11)
- **Cách dễ nhất (1 chạm):** Tải file **`.exe`** ở trang [Releases](https://github.com/Iris6002/FavSongsEngine/releases) rồi nhấp đúp cài đặt như phần mềm bình thường.
  - *Nếu Windows hiện cảnh báo "Windows protected your PC":* bấm **More info** → bấm **Run anyway**.
- **Hoặc chạy từ bản ZIP:** Tải ZIP → giải nén → nhấp đúp file **`start`** (`start.bat`). Cửa sổ sẽ tự cài phần hỗ trợ (nếu thiếu) và tự mở ứng dụng.

### 2. Máy Mac (macOS — chip M1 / M2 / M3 / M4)
1. Tải file **`.dmg`** (hoặc **`.zip`**) ở trang [Releases](https://github.com/Iris6002/FavSongsEngine/releases) → kéo **`FavSongsEngine`** vào thư mục **Applications**.
2. Cài thêm bộ hỗ trợ tải âm thanh YouTube (chỉ làm **1 lần duy nhất**):
   - Nhấn **`Cmd + Space`** → gõ **`Terminal`** → nhấn **Enter**.
   - Dán dòng sau vào rồi nhấn **Enter**, đợi chạy xong:
     ```bash
     brew install yt-dlp ffmpeg
     ```
3. Mở **`FavSongsEngine`** *(nếu Mac báo không mở được vì tải từ mạng: bấm **chuột phải** vào app → chọn **Open** → bấm **Open** lần nữa)*.

### 3. Máy Linux (Ubuntu / Debian / Fedora / Arch)
1. Tải file **`.AppImage`** ở trang [Releases](https://github.com/Iris6002/FavSongsEngine/releases).
2. Bấm chuột phải vào file → **Properties → Permissions → Allow executing file as program** (hoặc chạy `chmod +x FavSongsEngine*.AppImage`), rồi nhấp đúp để mở.
3. Cài bộ hỗ trợ âm thanh (1 lần):
   ```bash
   sudo apt install -y yt-dlp ffmpeg
   ```

---

## Thiết lập lần đầu (chỉ mất 1 phút)

1. **Lấy chìa khoá AI miễn phí (Gemini API Key):**
   - Vào [Google AI Studio](https://aistudio.google.com/apikey) → đăng nhập Gmail → bấm **Create API key** → bấm **Copy**.
2. **Dán vào ứng dụng:**
   - Mở **FavSongsEngine** → chọn **Cài đặt** ở cột bên trái → dán mã vào ô **Gemini API Key** → bấm **Lưu cài đặt**.
   - Khi chấm tròn góc dưới bên trái hiện màu xanh **Sẵn sàng**, bấm **Thiết lập gu** (dán vài link YouTube bài bạn thích) rồi bấm dấu **`+`** ở mục **Playlist** để bắt đầu!

---

## Riêng tư & Bảo mật
Toàn bộ API Key, hồ sơ gu nhạc, playlist và lịch sử nghe chỉ lưu cục bộ ngay trên máy tính của bạn — không gửi lên máy chủ trung gian nào.
