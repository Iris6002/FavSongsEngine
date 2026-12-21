# FavSongsEngine

**FavSongsEngine** là ứng dụng nghe và lọc nhạc YouTube bằng AI chạy trực tiếp trên máy tính của bạn. Thay vì chỉ đọc tên bài hát, AI sẽ **nghe trực tiếp âm thanh thật** để hiểu gu nhạc của bạn, chấm điểm từng bài, loại bỏ các bài làm tuột mood và gom thành Playlist riêng để mang đi nghe trên điện thoại.

---

## Cách tải và mở ứng dụng (dành cho mọi người, không cần biết lập trình)

### Nếu bạn dùng máy Mac (chip M1 / M2 / M3 / M4)
1. Bấm vào mục **[Releases](https://github.com/Iris6002/FavSongsEngine/releases)** ở cột bên phải → tải file **`FavSongsEngine-0.2.0-beta.1-mac-arm64.zip`**.
2. Nhấp đúp vào file vừa tải để giải nén ra biểu tượng **`FavSongsEngine`**.
3. Cài thêm bộ hỗ trợ nghe nhạc từ YouTube (chỉ cần làm **1 lần duy nhất**):
   - Nhấn tổ hợp phím **`Cmd + Space`** → gõ **`Terminal`** → nhấn **Enter**.
   - Dán dòng dưới đây vào cửa sổ Terminal rồi nhấn **Enter**, đợi chạy xong:
     ```bash
     brew install yt-dlp ffmpeg
     ```
4. Mở ứng dụng **`FavSongsEngine`**.
   - *Nếu máy Mac hiện thông báo không mở được vì ứng dụng tải từ internet:* bấm **chuột phải** vào `FavSongsEngine` → chọn **Open (Mở)** → bấm **Open** một lần nữa là được.

---

### Nếu bạn dùng máy Windows (Windows 10 / 11)
1. Bấm nút màu xanh **`<> Code`** ở góc trên trang này → chọn **`Download ZIP`**.
2. Bấm chuột phải vào file ZIP vừa tải → chọn **`Extract All...` (Giải nén tất cả)** để mở ra thành một thư mục.
3. Mở thư mục vừa giải nén đó ra, tìm file tên **`start.bat`** (hoặc chỉ hiện chữ **`start`**) rồi **nhấp đúp chuột** để mở.
   - Ở lần đầu tiên, màn hình đen sẽ tự động tải các phần hỗ trợ cần thiết (mất khoảng 1–2 phút).
   - *Nếu màn hình báo đã cài xong Node.js và nhắc mở lại, bạn chỉ cần đóng cửa sổ đó rồi nhấp đúp lại vào **`start.bat`** là ứng dụng sẽ tự mở lên.*

---

## Cách bắt đầu sử dụng (làm 1 lần đầu tiên)

1. **Lấy chìa khoá AI miễn phí (Gemini API Key):**
   - Vào trang [Google AI Studio](https://aistudio.google.com/apikey) và đăng nhập bằng Gmail của bạn.
   - Bấm nút **Create API key** → bấm **Copy** để sao chép đoạn mã.
2. **Dán vào ứng dụng:**
   - Mở **FavSongsEngine** → chọn mục **Cài đặt** ở cột bên trái.
   - Dán đoạn mã vừa copy vào ô **Gemini API Key** → bấm **Lưu cài đặt**.
   - Khi chấm tròn góc dưới bên trái hiện màu xanh **Sẵn sàng**, bạn bấm **Thiết lập gu** (dán vài link YouTube bài bạn thích) rồi bấm dấu **`+`** ở mục **Playlist** để bắt đầu tìm nhạc!

---

## Riêng tư & Bảo mật
Mọi API Key, hồ sơ gu nhạc và playlist của bạn đều chỉ lưu ngay trên máy tính cá nhân của bạn, không gửi về bất kỳ máy chủ nào khác.
