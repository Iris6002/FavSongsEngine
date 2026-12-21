# FavSongsEngine

**FavSongsEngine** là ứng dụng web chạy hoàn toàn trên máy cá nhân (local, mã nguồn mở), dùng **API AI cá nhân của bạn** (mặc định **Gemini API**) để **nghe trực tiếp âm thanh thật từ YouTube** — không đoán mò theo tiêu đề hay hashtag — từ đó xây dựng Hồ sơ Gu Âm Nhạc (`user-data/profiles/core-dna.md`), lọc bỏ các bản phối làm tuột mood qua **Cổng Phủ Quyết (Veto Gate)** và tạo playlist sạch xuất sang YouTube để nghe khi đi đường.

## Tính năng chính
- **Nghe âm thanh thật theo trình tự thời gian:** Tải audio tạm qua `yt-dlp` + `ffmpeg`, AI nghe từ Intro → Verse → Drop 1 → Drop 2/Outro và phân tích kèm timestamp.
- **Cổng Phủ Quyết (Veto Gate):** Nếu 60–90 giây đầu dính lỗi loại cứng (beat công nghiệp rỗng, vocal gắt chệch mood...), bài bị kéo điểm ngay thay vì lấy đoạn sau bù đoạn trước.
- **Bộ nhớ Gu lưu thẳng trên máy (`user-data/`):** `core-dna.md` + các chế độ `vibes/*.md` (*Đi đường cuốn*, *Đêm muộn suy nhẹ*, *Explore & Reset Mood*). Càng chấm điểm và chat với AI, hồ sơ càng sắc nét.
- **Săn nhạc theo đợt 5 bài:** AI tự tìm, nghe kiểm duyệt, loại bài rớt Veto Gate và trả về 5 bài tinh lọc nhất.
- **Trình phát tích hợp + Xuất YouTube 1 chạm:** Bấm trực tiếp vào timestamp AI nhận xét để tua nghe ngay đoạn đó, lưu vào playlist sạch và mở thành YouTube Playlist chỉ với 1 nút bấm.
- **Song ngữ Tiếng Việt & English.**

## Cài đặt & Khởi chạy (3 bước)

### 1. Cài công cụ tải & xử lý âm thanh (`yt-dlp` và `ffmpeg`)
- **macOS (Homebrew):**
  ```bash
  brew install yt-dlp ffmpeg
  ```
- **Windows (winget):**
  ```powershell
  winget install yt-dlp.yt-dlp Gyan.FFmpeg
  ```

### 2. Chạy dưới dạng App Desktop độc lập (có Floating Vinyl Widget)
- **Mở nhanh chế độ Desktop App:**
  ```bash
  npm run desktop
  ```
- **Đóng gói thành file app độc lập:**
  - macOS (`release/mac*/FavSongsEngine.app`): `npm run package:mac` (hoặc `npm run package:dmg`)
  - Windows (`.exe`): `npm run package:win`

*(Hoặc chạy chế độ web local truyền thống: `./start.sh` → mở `http://localhost:5173`)*

### 3. Gắn Gemini API Key cá nhân
1. Lấy API Key miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey).
2. Mở mục **Cài đặt (Settings)** trong app, dán key vào và lưu (key chỉ lưu ở `user-data/config.json` trên máy bạn).

## Cấu trúc thư mục dữ liệu người dùng (`user-data/`)
```text
user-data/
├── config.json              # API key, model & ngôn ngữ
├── profiles/
│   └── core-dna.md          # Hồ sơ DNA Gu Âm Nhạc gốc (có thể mở sửa trực tiếp)
├── vibes/                   # Các chế độ Mood/Vibe & Explore
├── playlists/               # Playlist sạch đã lưu (.json)
├── history.json             # Lịch sử các bài đã nghe & chấm điểm
├── chat-history.json        # Lịch sử chat tinh chỉnh gu
└── .cache/                  # Cache MP3 tạm (tự dọn giữ tối đa 30 bài gần nhất)
```
