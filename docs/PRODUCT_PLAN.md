# FavSongsEngine — Định Hướng Sản Phẩm & Kế Hoạch Release 1.0

> Tài liệu chuẩn (North Star) dùng để đối chiếu cho mọi quyết định thiết kế và phát triển tính năng của **FavSongsEngine**. Mọi tính năng mới cần phục vụ trực tiếp cho mục tiêu dưới đây — tránh lan man hoặc đi lệch hướng.

---

## 1. Sứ mệnh & Giá trị cốt lõi (Product Vision)

**FavSongsEngine** dành cho **tất cả mọi người** — bất kỳ ai muốn nghe nhạc và tìm ra những bài hát **hợp vibe, hợp tai một cách nhanh chóng**, thay vì phải lặn lội trong YouTube Music hay Spotify vốn thường xuyên lặp lại bài đã nghe hoặc gợi ý các bài "cùng thể loại trên giấy" nhưng lệch hoàn toàn cảm giác nghe thực tế.

### Điểm khác biệt cốt lõi (Why FavSongsEngine?)
- **Nghe âm thanh thật thay vì chỉ đọc tên bài:** AI phân tích trực tiếp giai điệu, độ sạch của beat, cách vào hook 5–10 giây đầu và độ hợp của giọng hát.
- **Hiểu sâu nhiều gu nhạc riêng biệt:** Có **ADN Gốc (Core Taste DNA)** làm nền chất lượng & Cổng Phủ Quyết (những thứ tuyệt đối ghét), kết hợp **ADN Lẻ cho từng Playlist** để tách bạch rạch ròi từng mood/thể loại (Chill, Workout, Ballad, Remix...).
- **Miễn phí, riêng tư, chạy cục bộ (BYOK):** Mọi dữ liệu, API Key, hồ sơ gu và playlist nằm hoàn toàn trên máy người dùng — không cần đăng ký tài khoản, không server trung gian, không thu phí.

---

## 2. Vòng lặp cốt lõi (Core User Loop)

Một phiên sử dụng chuẩn (5–10 phút) phải đạt trọn vẹn 4 bước mượt mà:

```text
1. Chọn Playlist (hoặc Khám phá)
   ↓
2. AI tìm nhanh 5 bài mới hợp vibe (ưu tiên nguồn bài liên quan từ Hạt giống + tìm kiếm thông minh, lọc trùng bản phối)
   ↓
3. Nghe thử trực tiếp ngay trong app (nhảy thẳng vào các mốc thời gian nổi bật, không giật mình nhờ âm lượng mặc định 10%)
   ↓
4. Lưu bài ưng vào Playlist riêng → Nghe trên máy tính hoặc copy/mở link Playlist sang YouTube trên điện thoại
```

---

## 3. Phạm vi Release 1.0 & Ranh giới "KHÔNG LÀM" (Scope & Non-Goals)

### Trong phạm vi Release 1.0 (In-Scope)
- Ứng dụng Desktop chạy cục bộ trên **macOS** và **Windows** (kèm bản Linux AppImage nếu thuận tiện).
- Mô hình **BYOK** (người dùng tự gắn Gemini API Key miễn phí, có hỗ trợ OpenAI-compatible cho tác vụ văn bản).
- Nguồn nhạc duy nhất được tối ưu thật sâu: **YouTube** (qua `yt-dlp` + `ffmpeg`).
- Bộ tính năng cốt lõi: Thiết lập gu gốc trực quan (kèm thẻ chọn nhanh 1 chạm & Veto), Tạo/Sửa ADN riêng cho từng Playlist, Tìm nhạc lai (Seed Mix + Smart Search), Chấm điểm link hàng loạt kèm Lịch sử thu gọn/lọc nhanh, Chat tinh chỉnh gu, Trình phát nhạc + Vinyl Widget (mặc định tắt), Theo dõi API Usage & chống quá tải quota.

### Tuyệt đối KHÔNG làm ở v1.0 (Non-Goals — chống lệch hướng)
- **KHÔNG** xây server trung tâm, hệ thống đăng nhập tài khoản hay gói thu phí.
- **KHÔNG** làm tính năng mạng xã hội (kết bạn, bảng tin, chia sẻ cộng đồng).
- **KHÔNG** phát triển app di động riêng (người dùng mang nhạc sang điện thoại qua link YouTube Playlist có sẵn).
- **KHÔNG** tích hợp công cụ tải nhạc MP3 lậu lưu trữ vĩnh viễn về máy (cache cục bộ chỉ phục vụ nghe thử & phân tích AI, tự dọn tối đa 30 file).
- **KHÔNG** dàn trải sang Spotify / SoundCloud / Apple Music trước khi trải nghiệm YouTube đạt độ chín 10/10.

---

## 4. Lộ trình & Thứ tự ưu tiên tiến tới Release 1.0

Mọi công việc tiếp theo được thực hiện theo đúng thứ tự ưu tiên sau:

### Giai đoạn 1 — Chất lượng AI lọc chuẩn vibe & Tốc độ tìm nhanh *(Ưu tiên số 1)*
- [x] Chuẩn hóa Output AI bằng `responseSchema`, tăng `maxOutputTokens: 1400`, áp dụng thang chấm chặt + tự kiểm tra điểm trừ (giữ ngưỡng duyệt `6.5`).
- [x] Tối ưu âm thanh gửi AI lên `64kbps stereo 44.1kHz` (sắc nét hơn, không tốn thêm token) + tải ngầm gối đầu (pipelined prefetch) tăng tốc ~40–50%.
- [x] Tìm nhạc lai: kết hợp YouTube Radio Mix từ Hạt giống bài mẫu (`seedVideoIds`) + từ khóa bám sát nghệ sĩ/producer + lọc trùng bản phối đa kênh + tự động tìm bù khi bị loại.
- [x] Chặn trùng thông minh (không khóa chết bài hay khi tạo playlist mới) + giữ lại bài tìm thấy ở các lượt trước.
- [ ] **Kiểm chứng thực tế:** Test liên tục trên nhiều gu nhạc khác nhau (Ballad, EDM/Remix, Indie, Lo-fi, Rap/R&B) để tinh chỉnh prompt & tỷ lệ trộn Seed Mix / Search cho độ trúng gu cao nhất.

### Giai đoạn 2 — Giảm ma sát cho người mới không rành kỹ thuật *(Ưu tiên số 2)*
- [x] Cửa sổ Hướng dẫn mở mặc định khi vào app + nút **"Không hiện lại"**.
- [x] Nút **"Lấy API Key miễn phí"** ngay trong Cài đặt (mở đúng ngôn ngữ app `?hl=vi|en`).
- [x] Màn hình Tạo gu chia từng bài kèm thẻ chọn nhanh 1 chạm + Veto + nhắc nhẹ khi quên chọn lý do.
- [x] Khóa tiến trình nặng (chỉ chạy 1 việc mỗi lúc, nút Dừng toàn cục ở Sidebar, kiểm tra đủ Key & công cụ trước khi chạy).
- [x] **Cải thiện thêm cho người phổ thông:** Tích hợp sẵn `yt-dlp` và `ffmpeg` ngay trong bộ cài Windows / macOS / Linux (không cần Terminal/PowerShell/`brew`/`winget`), kèm tự động cài khi thiếu và nút cập nhật `yt-dlp` 1 chạm trong Cài đặt.

### Giai đoạn 3 — Độ bóng bẩy UI/UX & Kiểm thử thực tế Mac + Windows *(Ưu tiên số 3)*
- [x] Âm lượng mặc định 10% tự lưu, Vinyl Widget mặc định tắt, hiển thị phiên bản góc trái (`vX.Y.Z`).
- [x] Thẻ thu gọn 1 dòng + lọc/tìm kiếm Lịch sử, nút mũi tên cuộn xuống tối giản, animation mượt 60fps không khựng.
- [ ] Kiểm thử toàn diện các luồng trên cả **macOS (Apple Silicon)** và **Windows 10/11** (mở link trình duyệt mặc định, âm thanh, dark/light mode, chuyển ngôn ngữ VI/EN, xử lý mất mạng / hết quota).

### Giai đoạn 4 — Đóng gói & Công bố Release 1.0 *(Ưu tiên số 4)*
- [ ] Cập nhật `README.md` gọn đẹp, ảnh minh họa / mô tả rõ tính năng bản 1.0.
- [ ] Nâng phiên bản lên `1.0.0`, kiểm tra CI/CD build sạch `.dmg` (Mac) + `.exe` (Windows) + `.AppImage` (Linux) và phát hành GitHub Release khi có xác nhận.

---

## 5. Quy tắc đối chiếu trước khi thêm tính năng mới
Trước khi xây dựng bất kỳ ý tưởng mới nào, hãy tự kiểm tra 3 câu hỏi:
1. Nó có giúp người dùng **tìm nhạc hợp tai nhanh hơn** hoặc **dễ dùng hơn cho người không rành kỹ thuật** không?
2. Nó có vi phạm danh sách **Non-Goals** ở Mục 3 không?
3. Nó có làm tăng độ phức tạp giao diện hay tốn thêm quota AI không cần thiết không?
