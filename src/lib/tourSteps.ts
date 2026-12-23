import {
  Compass,
  Disc3,
  KeyRound,
  ListMusic,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { Language } from "../types";
import type { NavTab } from "../components/Sidebar";

export const GUIDE_STORAGE_KEY = "favsongs_guide_hide_v3";

export type TourPlacement = "right" | "bottom" | "top" | "left";

export interface TourStepMeta {
  id: string;
  groupIndex: number; // 1-based main step (1..9)
  subIndex?: number; // 0-based sub-step inside group
  subCount?: number; // total sub-steps in group (defaults to 1)
  tab: NavTab;
  selector: string;
  placement: TourPlacement;
  icon: typeof KeyRound;
  color: string;
  shortLabel: string;
  title: string;
  what: string;
  steps: string[];
  bestTip: string;
  visual?: "api-key-guide";
  actionUrl?: string;
  actionText?: string;
}

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function intersectionArea(a: RectBox, b: RectBox): number {
  const xOverlap = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const yOverlap = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return xOverlap * yOverlap;
}

function clampToBounds(x: number, y: number, w: number, h: number, bounds: RectBox, margin: number) {
  const minX = bounds.x + margin;
  const maxX = Math.max(minX, bounds.x + bounds.w - w - margin);
  const minY = bounds.y + margin;
  const maxY = Math.max(minY, bounds.y + bounds.h - h - margin);
  return {
    x: Math.round(Math.min(Math.max(minX, x), maxX)),
    y: Math.round(Math.min(Math.max(minY, y), maxY)),
  };
}

export function computeNonOverlappingPosition(
  hole: RectBox | null,
  cardW: number,
  cardH: number,
  preferred: TourPlacement,
  bounds: RectBox,
  gap = 16,
  margin = 12
): { x: number; y: number } {
  if (!hole) {
    return clampToBounds(
      bounds.x + (bounds.w - cardW) / 2,
      bounds.y + (bounds.h - cardH) / 2,
      cardW,
      cardH,
      bounds,
      margin
    );
  }

  const allSides: TourPlacement[] = ["right", "left", "bottom", "top"];
  const ordered: TourPlacement[] = [
    preferred,
    ...allSides.filter((s) => s !== preferred),
  ];

  const candidateCoords = (side: TourPlacement): Array<{ x: number; y: number }> => {
    if (side === "right") {
      return [
        { x: hole.x + hole.w + gap, y: hole.y + hole.h / 2 - cardH / 2 },
        { x: hole.x + hole.w + gap, y: hole.y },
        { x: hole.x + hole.w + gap, y: hole.y + hole.h - cardH },
      ];
    }
    if (side === "left") {
      return [
        { x: hole.x - gap - cardW, y: hole.y + hole.h / 2 - cardH / 2 },
        { x: hole.x - gap - cardW, y: hole.y },
        { x: hole.x - gap - cardW, y: hole.y + hole.h - cardH },
      ];
    }
    if (side === "bottom") {
      return [
        { x: hole.x + hole.w / 2 - cardW / 2, y: hole.y + hole.h + gap },
        { x: hole.x, y: hole.y + hole.h + gap },
        { x: hole.x + hole.w - cardW, y: hole.y + hole.h + gap },
      ];
    }
    return [
      { x: hole.x + hole.w / 2 - cardW / 2, y: hole.y - gap - cardH },
      { x: hole.x, y: hole.y - gap - cardH },
      { x: hole.x + hole.w - cardW, y: hole.y - gap - cardH },
    ];
  };

  const corners: Array<{ x: number; y: number }> = [
    { x: bounds.x + bounds.w - cardW - margin, y: bounds.y + margin },
    { x: bounds.x + bounds.w - cardW - margin, y: bounds.y + bounds.h - cardH - margin },
    { x: bounds.x + margin, y: bounds.y + bounds.h - cardH - margin },
    { x: bounds.x + margin, y: bounds.y + margin },
  ];

  // Pass 1: find a preferred-side candidate that fits cleanly with ZERO overlap with hole
  for (const side of ordered) {
    for (const raw of candidateCoords(side)) {
      const clamped = clampToBounds(raw.x, raw.y, cardW, cardH, bounds, margin);
      const box: RectBox = { x: clamped.x, y: clamped.y, w: cardW, h: cardH };
      const fitsExactly =
        raw.x >= bounds.x + margin &&
        raw.x + cardW <= bounds.x + bounds.w - margin &&
        raw.y >= bounds.y + margin &&
        raw.y + cardH <= bounds.y + bounds.h - margin;
      if (fitsExactly && intersectionArea(box, hole) === 0) {
        return clamped;
      }
    }
  }

  // Pass 2: even when clamped against window edge, pick the first side/alignment with ZERO overlap
  for (const side of ordered) {
    for (const raw of candidateCoords(side)) {
      const clamped = clampToBounds(raw.x, raw.y, cardW, cardH, bounds, margin);
      if (intersectionArea({ x: clamped.x, y: clamped.y, w: cardW, h: cardH }, hole) === 0) {
        return clamped;
      }
    }
  }

  // Pass 3: check all 4 viewport corners for ZERO overlap (handles huge targets / zoomed windows)
  for (const corner of corners) {
    const clamped = clampToBounds(corner.x, corner.y, cardW, cardH, bounds, margin);
    if (intersectionArea({ x: clamped.x, y: clamped.y, w: cardW, h: cardH }, hole) === 0) {
      return clamped;
    }
  }

  // Pass 4: fallback to minimum intersection area across all candidates + corners
  const allCandidates = [...ordered.flatMap((s) => candidateCoords(s)), ...corners];
  let best = clampToBounds(allCandidates[0].x, allCandidates[0].y, cardW, cardH, bounds, margin);
  let minOverlap = Infinity;
  for (const raw of allCandidates) {
    const clamped = clampToBounds(raw.x, raw.y, cardW, cardH, bounds, margin);
    const area = intersectionArea({ x: clamped.x, y: clamped.y, w: cardW, h: cardH }, hole);
    if (area < minOverlap) {
      minOverlap = area;
      best = clamped;
    }
  }
  return best;
}

export function getTourSteps(language: Language): TourStepMeta[] {
  const isVi = language === "vi";
  return [
    {
      id: "api-get",
      groupIndex: 1,
      tab: "settings",
      selector: '[data-tour="settings-api-btn"], [data-tour="settings-api-card"]',
      placement: "right",
      icon: KeyRound,
      color: "#E05A47",
      shortLabel: isVi ? "Lấy Key" : "Get Key",
      title: isVi ? "1. Lấy Gemini API Key miễn phí" : "1. Get a free Gemini API Key",
      what: isVi
        ? "Bấm mở Google AI Studio, đăng nhập Gmail rồi làm theo 4 ảnh khoanh đỏ bên dưới:"
        : "Open Google AI Studio, sign in with Gmail, and follow the 4 circled screenshots below:",
      visual: "api-key-guide",
      steps: isVi
        ? [
            "Xem lần lượt 4 ảnh (① → ② → ③ → ④) để biết chính xác nút cần bấm.",
            "Copy xong đoạn mã (AIzaSy...) thì quay lại app và bấm «Tiếp».",
          ]
        : [
            "Flip through all 4 screenshots (① → ② → ③ → ④) to see each exact button.",
            "Once copied (AIzaSy...), return here and click «Next».",
          ],
      bestTip: isVi
        ? "Cửa sổ hướng dẫn này sẽ luôn giữ nguyên kể cả khi bạn chuyển sang trình duyệt lấy Key."
        : "This guide stays open even when you switch to your browser to copy the key.",
      actionUrl: `https://aistudio.google.com/apikey?hl=${isVi ? "vi" : "en"}`,
      actionText: isVi ? "Mở Google AI Studio" : "Open Google AI Studio",
    },
    {
      id: "api-paste",
      groupIndex: 2,
      subIndex: 0,
      subCount: 2,
      tab: "settings",
      selector: '[data-tour="settings-api-input"], [data-tour="settings-api-card"]',
      placement: "right",
      icon: KeyRound,
      color: "#D98A2B",
      shortLabel: isVi ? "Dán & Lưu" : "Paste & Save",
      title: isVi ? "2.0 Dán API Key vào ô nhập" : "2.0 Paste your API Key",
      what: isVi
        ? "Bấm trực tiếp vào ô đang khoanh vùng để dán đoạn mã vừa sao chép."
        : "Click directly inside the highlighted box to paste your copied key.",
      steps: isVi
        ? [
            "Bấm vào ô «AIzaSy...» đang sáng rồi dán (Cmd+V trên Mac / Ctrl+V trên Windows).",
            "Dán xong, bấm nút «Tiếp» bên dưới để sang bước lưu.",
          ]
        : [
            "Click the highlighted «AIzaSy...» input and paste (Cmd+V / Ctrl+V).",
            "Once pasted, click «Next» below to save it.",
          ],
      bestTip: isVi
        ? "Key chỉ lưu cục bộ trên máy bạn, không gửi qua bất kỳ máy chủ trung gian nào."
        : "Your key stays 100% local on your machine with no middleman server.",
    },
    {
      id: "api-save",
      groupIndex: 2,
      subIndex: 1,
      subCount: 2,
      tab: "settings",
      selector: '[data-tour="settings-save-btn"], [data-tour="settings-api-card"]',
      placement: "right",
      icon: KeyRound,
      color: "#D98A2B",
      shortLabel: isVi ? "Dán & Lưu" : "Paste & Save",
      title: isVi ? "2.1 Bấm «Lưu cài đặt»" : "2.1 Click «Save settings»",
      what: isVi
        ? "Lưu lại mã vừa dán để kích hoạt AI ngay (hướng dẫn vẫn giữ nguyên, không tự tắt)."
        : "Save your pasted key to activate AI (this tutorial stays open).",
      steps: isVi
        ? [
            "Bấm thẳng vào nút «Lưu cài đặt» đang được khoanh vùng màu cam.",
            "Thấy hiện «Đã lưu!» là xong bước 2 — bấm «Tiếp» để qua bước 3.",
          ]
        : [
            "Click the highlighted «Save settings» button directly.",
            "Once you see «Saved!», click «Next» to continue to Step 3.",
          ],
      bestTip: isVi
        ? "App tự chọn model Gemini mới nhất cho tài khoản của bạn và tự đổi dự phòng khi server bận."
        : "The app auto-picks the newest available Gemini model and handles failover automatically.",
    },
    {
      id: "tools-ready",
      groupIndex: 3,
      tab: "settings",
      selector: '[data-tour="settings-tools-card"]',
      placement: "right",
      icon: Wrench,
      color: "#4E8B6E",
      shortLabel: isVi ? "Công cụ" : "Tools",
      title: isVi ? "3. Công cụ âm thanh (Đã cài sẵn)" : "3. Audio Tools (Built-in)",
      what: isVi
        ? "yt-dlp và ffmpeg đã tích hợp sẵn — bạn không cần cài thêm gì."
        : "yt-dlp and ffmpeg come pre-bundled — zero manual setup required.",
      steps: isVi
        ? [
            "Cả 2 dòng hiện «OK» là sẵn sàng nghe nhạc ngay.",
            "Nếu sau này YouTube đổi thuật toán, chỉ cần bấm «Cập nhật yt-dlp» tại đây.",
          ]
        : [
            "Both showing «OK» means you're ready to go.",
            "If YouTube ever changes later, just click «Update yt-dlp» right here.",
          ],
      bestTip: isVi
        ? "Nếu gặp lỗi YouTube 429, chọn trình duyệt đã đăng nhập YouTube ở dòng «YouTube Cookies»."
        : "If YouTube rate-limits (429), pick a logged-in browser under «YouTube Cookies».",
    },
    {
      id: "onboarding-open",
      groupIndex: 4,
      tab: "settings",
      selector: '[data-tour="sidebar-onboarding"], [data-tour="nav-profile"]',
      placement: "right",
      icon: Sparkles,
      color: "#D98A2B",
      shortLabel: isVi ? "Mở tạo gu" : "Setup DNA",
      title: isVi ? "4. Bấm vào «Thiết lập gu»" : "4. Open «Taste Setup»",
      what: isVi
        ? "Xong phần cài đặt! Bước tiếp theo là dạy AI hiểu đôi tai của bạn."
        : "Setup done! Next, teach AI what your ears love and hate.",
      steps: isVi
        ? [
            "Bấm nút đang được khoanh vùng ở cột bên trái để vào trình thiết lập 3 bước.",
            "Bước 1 chọn ngôn ngữ nhạc & kéo trọng số (Melody / Beat / Vocal / Lyric) theo thứ bạn để ý nhất.",
          ]
        : [
            "Click the highlighted button on the left sidebar to enter the 3-step wizard.",
            "Step 1 sets preferred languages and priority weights (Melody / Beat / Vocal / Lyric).",
          ],
      bestTip: isVi
        ? "Nếu bạn ưu tiên giai điệu & beat hơn lời, kéo Melody + Beat cao lên để AI chấm sát tai hơn."
        : "If you care more about groove than lyrics, weight Melody + Beat higher.",
    },
    {
      id: "onboarding-fill",
      groupIndex: 5,
      tab: "onboarding",
      selector: '[data-tour="onboarding-liked"]',
      placement: "right",
      icon: Sparkles,
      color: "#E05A47",
      shortLabel: isVi ? "Điền gu" : "Fill DNA",
      title: isVi ? "5. Cách điền để AI lọc chuẩn nhất" : "5. Best Inputs for Sharp Filtering",
      what: isVi
        ? "Đầu vào càng rõ ràng, AI bắt trúng gu ngay lần tìm nhạc đầu tiên."
        : "Clearer examples make AI nail your taste on the very first hunt.",
      steps: isVi
        ? [
            "Bài thích (3–5 bài): gõ tên tìm nhanh hoặc dán link YouTube, rồi tick 1–2 thẻ lý do nhanh.",
            "Hard Veto: chỉ chọn thứ khiến bạn tắt nhạc ngay (VD: Vinahouse, Rap gắt); thứ không thích nhẹ để ở Soft Dislike.",
          ]
        : [
            "Liked (3–5 tracks): search by title or paste YouTube links, then tap 1–2 quick reason chips.",
            "Hard Veto: reserve for instant deal-breakers; put mild dislikes under Soft Dislike.",
          ],
      bestTip: isVi
        ? "Ghi thêm 1 dòng ngắn (VD: «hook cuốn 10s đầu, vocal ấm») giúp AI hiểu sâu gấp đôi so với dán link trần."
        : "Adding a 1-line note (e.g. «catchy 10s hook, warm vocal») doubles AI accuracy over bare links.",
    },
    {
      id: "playlists",
      groupIndex: 6,
      tab: "onboarding",
      selector: '[data-tour="sidebar-playlists"]',
      placement: "right",
      icon: ListMusic,
      color: "#4E8B6E",
      shortLabel: "Playlist",
      title: isVi ? "6. Tạo Playlist theo từng mood" : "6. Mood Playlists",
      what: isVi
        ? "Tách riêng từng mood (Chill đêm, Đi đường, Workout...) để không bị trộn thể loại."
        : "Separate moods (Late Night, Drive, Workout...) so genres never clash.",
      steps: isVi
        ? [
            "Bấm dấu + để tạo Playlist và đặt tên mood rõ ràng.",
            "Mỗi Playlist có thể tạo ADN riêng mà vẫn giữ Veto chung từ Gu gốc.",
          ]
        : [
            "Click + to create a Playlist with one clear mood.",
            "Each Playlist can have its own DNA while inheriting Core Vetos.",
          ],
      bestTip: isVi
        ? "Mỗi Playlist chỉ nên theo 1 vibe cụ thể thay vì gộp tất cả nhạc vào chung 1 chỗ."
        : "Keep 1 distinct vibe per Playlist instead of mixing unrelated genres together.",
    },
    {
      id: "discover",
      groupIndex: 7,
      tab: "discover",
      selector: '[data-tour="discover-hunt"]',
      placement: "bottom",
      icon: Compass,
      color: "#3B6FD4",
      shortLabel: isVi ? "Tìm nhạc" : "Discover",
      title: isVi ? "7. Tìm nhạc & Viết Prompt 1 dòng" : "7. Discover & 1-Line Prompts",
      what: isVi
        ? "AI tự tìm bài liên quan, nghe trực tiếp âm thanh thật và chỉ giữ lại 5 bài đạt chuẩn."
        : "AI fetches candidates, auditions real audio, and keeps 5 matching tracks.",
      steps: isVi
        ? [
            "Chọn Playlist ở trên, gõ cảm giác muốn nghe rồi bấm Tìm nhạc.",
            "Bài dưới 6.5 điểm hoặc dính Veto tự bị loại và tìm bù tự động.",
          ]
        : [
            "Pick a Playlist above, describe the vibe, and click Discover.",
            "Tracks under 6.5 or hitting a Veto are auto-dropped and replaced.",
          ],
      bestTip: isVi
        ? "Công thức chuẩn: [Thể loại/Mood] + [Vocal & Beat] + [Tránh gì]. VD: «UK Garage nhẹ, vocal nữ trong, tránh rap gắt»."
        : "Formula: [Genre/Mood] + [Vocal & Beat] + [Avoid]. E.g. «Soft UK Garage, airy female vocal, no harsh rap».",
    },
    {
      id: "evaluate",
      groupIndex: 8,
      tab: "evaluate",
      selector: '[data-tour="evaluate-box"]',
      placement: "bottom",
      icon: SlidersHorizontal,
      color: "#9A67EA",
      shortLabel: isVi ? "Nuôi gu" : "Evaluate",
      title: isVi ? "8. Chấm điểm link & Nuôi gu AI" : "8. Evaluate Links & Train AI",
      what: isVi
        ? "Dán link YouTube bất kỳ (tối đa 10 bài) để AI nghe trước và đánh dấu đoạn hay nhất."
        : "Paste up to 10 YouTube links for AI to audition and mark best moments.",
      steps: isVi
        ? [
            "Bấm vào mốc giờ trên thẻ bài hoặc chấm màu trên thanh phát để nhảy thẳng vào hook/drop.",
            "Nếu AI chấm lệch tai bạn, chỉnh lại điểm kèm 1 dòng ngắn để AI tự học.",
          ]
        : [
            "Click timestamp chips or player dots to jump straight into hooks/drops.",
            "If AI misses your taste, override the score with a 1-line note so it learns.",
          ],
      bestTip: isVi
        ? "Mỗi lần bạn chỉnh điểm kèm lý do ngắn, hồ sơ gu sẽ tự tinh chỉnh để các đợt sau chính xác hơn."
        : "Overriding scores with short notes steadily sharpens future hunts.",
    },
    {
      id: "widget-controls",
      groupIndex: 9,
      tab: "discover",
      selector: '[data-tour="sidebar-widget-btn"], [data-tour="sidebar-footer"]',
      placement: "right",
      icon: Disc3,
      color: "#4E8B6E",
      shortLabel: "Widget",
      title: isVi ? "9. Bật/tắt Vinyl Widget & Xem lại" : "9. Vinyl Widget & Replay",
      what: isVi
        ? "Biểu tượng đĩa than góc dưới trái dùng để bật/tắt trình phát nổi mini trên màn hình."
        : "The vinyl icon at bottom-left toggles the floating mini player widget.",
      steps: isVi
        ? [
            "Mặc định khi mới tải app Widget sẽ ẩn — bấm nút đĩa than này để bật hoặc tắt bất kỳ lúc nào.",
            "App tự nhớ lựa chọn cuối cùng của bạn cho lần mở sau; nút «Hướng dẫn» ngay dưới để mở lại chỉ dẫn này.",
          ]
        : [
            "The Widget starts hidden by default — click this vinyl icon anytime to toggle it on/off.",
            "Your last choice is remembered across restarts; click «Tutorial» below to replay anytime.",
          ],
      bestTip: isVi
        ? "Âm lượng lần đầu mặc định 10% chống giật mình và tự nhớ mức bạn chỉnh."
        : "First-launch volume starts safely at 10% and remembers every adjustment.",
    },
  ];
}
