import {
  Compass,
  Disc3,
  KeyRound,
  ListMusic,
  PlayCircle,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type { Language } from "../types";
import type { NavTab } from "../components/Sidebar";

export const GUIDE_STORAGE_KEY = "favsongs_guide_hide_v2";

export type TourPlacement = "right" | "bottom" | "top" | "left";

export interface TourStepMeta {
  id: string;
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

  const candidateCoords = (side: TourPlacement): { x: number; y: number } => {
    if (side === "right") {
      return {
        x: hole.x + hole.w + gap,
        y: hole.y + hole.h / 2 - cardH / 2,
      };
    }
    if (side === "left") {
      return {
        x: hole.x - gap - cardW,
        y: hole.y + hole.h / 2 - cardH / 2,
      };
    }
    if (side === "bottom") {
      return {
        x: hole.x + hole.w / 2 - cardW / 2,
        y: hole.y + hole.h + gap,
      };
    }
    return {
      x: hole.x + hole.w / 2 - cardW / 2,
      y: hole.y - gap - cardH,
    };
  };

  // Pass 1: find a side that fits cleanly inside bounds with ZERO overlap with hole
  for (const side of ordered) {
    const raw = candidateCoords(side);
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

  // Pass 2: even if clamped, pick the first side with ZERO overlap
  for (const side of ordered) {
    const raw = candidateCoords(side);
    const clamped = clampToBounds(raw.x, raw.y, cardW, cardH, bounds, margin);
    const box: RectBox = { x: clamped.x, y: clamped.y, w: cardW, h: cardH };
    if (intersectionArea(box, hole) === 0) {
      return clamped;
    }
  }

  // Pass 3: fallback to minimum intersection area clamped inside bounds
  let best = clampToBounds(
    candidateCoords(preferred).x,
    candidateCoords(preferred).y,
    cardW,
    cardH,
    bounds,
    margin
  );
  let minOverlap = Infinity;
  for (const side of ordered) {
    const raw = candidateCoords(side);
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
      id: "api-key",
      tab: "settings",
      selector: '[data-tour="settings-api-card"]',
      placement: "right",
      icon: KeyRound,
      color: "#E05A47",
      shortLabel: "API Key",
      title: isVi ? "1. Kết nối Gemini API Key" : "1. Connect Gemini API Key",
      what: isVi
        ? "Chìa khoá giúp AI nghe trực tiếp âm thanh YouTube và chạy hoàn toàn trên máy bạn."
        : "Your personal key lets AI listen directly to YouTube audio locally on your machine.",
      steps: isVi
        ? [
            "Bấm «Lấy API Key miễn phí» bên trên ô nhập, đăng nhập Gmail và tạo key.",
            "Dán mã vào ô Gemini API Key rồi bấm Lưu cài đặt ở cuối trang.",
          ]
        : [
            "Click «Get free API Key» above the input, sign in with Gmail, and create a key.",
            "Paste it into Gemini API Key and click Save settings below.",
          ],
      bestTip: isVi
        ? "App tự động chọn model tối ưu cho từng việc và tự đổi sang model dự phòng khi quá tải — bạn chỉ cần dán 1 Key miễn phí."
        : "Models are routed automatically per task with instant failover — just paste 1 free key, no manual model picking needed.",
      actionUrl: `https://aistudio.google.com/apikey?hl=${isVi ? "vi" : "en"}`,
      actionText: isVi ? "Lấy API Key miễn phí" : "Get free API Key",
    },
    {
      id: "onboarding-dna",
      tab: "onboarding",
      selector: '[data-tour="onboarding-liked"]',
      placement: "right",
      icon: Sparkles,
      color: "#D98A2B",
      shortLabel: isVi ? "Gu gốc" : "Taste DNA",
      title: isVi ? "2. Thiết lập Gu gốc (Core DNA)" : "2. Build Core Taste DNA",
      what: isVi
        ? "Dạy AI tiêu chuẩn chất lượng chung của đôi tai bạn và những thứ tuyệt đối phải loại (Veto)."
        : "Teaches AI your baseline ear standards and global Veto rules.",
      steps: isVi
        ? [
            "Dán 3–5 link YouTube bài bạn cực thích ở đây (dán nhiều dòng sẽ tự tách).",
            "Kéo xuống thêm 1–2 bài ghét và chọn thẻ Veto nếu muốn AI né triệt để.",
          ]
        : [
            "Paste 3–5 YouTube links you love (multi-line paste splits automatically).",
            "Scroll down to add 1–2 disliked tracks and global Veto chips.",
          ],
      bestTip: isVi
        ? "Đừng chỉ dán link trần: bấm thêm 1–2 thẻ chọn nhanh (VD: Hook cuốn 10s đầu, Vocal ấm) và ghi 1 câu ngắn lý do để AI bắt trúng gu ngay lần đầu."
        : "Don't paste bare links alone: tap 1–2 quick chips and write a 1-line note explaining why so AI nails your taste on the first build.",
    },
    {
      id: "playlists",
      tab: "onboarding",
      selector: '[data-tour="sidebar-playlists"]',
      placement: "right",
      icon: ListMusic,
      color: "#4E8B6E",
      shortLabel: "Playlist",
      title: isVi ? "3. Tạo Playlist theo từng mood" : "3. Create Mood Playlists",
      what: isVi
        ? "Mỗi Playlist là một không gian nghe riêng biệt (Chill đêm, Workout, Ballad, Remix...) với bộ lọc riêng."
        : "Each Playlist is a dedicated taste space (Late Night, Workout, Ballad, Remix...) with its own filter.",
      steps: isVi
        ? [
            "Bấm dấu + ở đây để đặt tên, chọn màu và bật Khám phá nếu muốn tìm nghệ sĩ mới.",
            "Trong trang Playlist, bạn có thể tạo ADN riêng chỉ dành cho thể loại đó.",
          ]
        : [
            "Click + here to name it, pick a color, and toggle Explore for fresh artists.",
            "Inside any Playlist, you can build a dedicated Playlist DNA for that genre.",
          ],
      bestTip: isVi
        ? "Mỗi Playlist chỉ nên tập trung 1 vibe rõ ràng. Playlist DNA lo thể loại/mood riêng, còn Gu gốc lo chất lượng & Veto chung."
        : "Keep 1 clear mood per Playlist. Playlist DNA handles genre/vibe while Core DNA guards quality & Vetos.",
    },
    {
      id: "discover",
      tab: "discover",
      selector: '[data-tour="discover-hunt"]',
      placement: "bottom",
      icon: Compass,
      color: "#3B6FD4",
      shortLabel: isVi ? "Tìm nhạc" : "Discover",
      title: isVi ? "4. Khám phá & Viết Prompt tìm nhạc" : "4. Discover & Write Prompts",
      what: isVi
        ? "AI kết hợp YouTube Radio Mix từ bài hạt giống và tìm kiếm thông minh, nghe âm thanh thật để lọc ra 5 bài hợp tai."
        : "Blends Seed YouTube Mixes with smart search, listens to real audio, and curates 5 matching tracks.",
      steps: isVi
        ? [
            "Chọn Playlist ở trên, gõ cảm giác muốn nghe vào ô này rồi bấm Tìm nhạc.",
            "Bài dưới 6.5 điểm hoặc dính Veto bị loại tự động và app tự tìm bù đủ 5 bài.",
          ]
        : [
            "Pick a Playlist above, describe the vibe here, and click Discover.",
            "Tracks under 6.5 or hitting a Veto are dropped and auto-replaced up to 5.",
          ],
      bestTip: isVi
        ? "Công thức Prompt chuẩn: [Thể loại / Mood] + [Vocal & Beat] + [Điều cần tránh]. VD: «Nhạc Việt UK Garage nhẹ, vocal nữ trong, vào nhịp nhanh 10s đầu, tránh rap gắt»."
        : "Prompt formula: [Genre / Mood] + [Vocal & Beat] + [What to avoid]. E.g. «Soft UK Garage, airy female vocal, fast 10s hook, avoid harsh rap».",
    },
    {
      id: "evaluate",
      tab: "evaluate",
      selector: '[data-tour="evaluate-box"]',
      placement: "bottom",
      icon: SlidersHorizontal,
      color: "#9A67EA",
      shortLabel: isVi ? "Nuôi gu" : "Evaluate",
      title: isVi ? "5. Chấm điểm link & Nuôi gu thông minh" : "5. Batch Evaluate & Train AI",
      what: isVi
        ? "Dán tối đa 10 link YouTube để AI nghe trước, chấm điểm 1–10 và đánh dấu đoạn hay/dở."
        : "Paste up to 10 YouTube links for AI to audition, score 1–10, and mark key moments.",
      steps: isVi
        ? [
            "Chọn lọc theo Gu gốc hoặc một Playlist cụ thể ở góc trên bên phải.",
            "Lịch sử bên dưới mặc định thu gọn 1 dòng — có ô tìm kiếm & lọc nhanh.",
          ]
        : [
            "Evaluate against Core DNA or any specific Playlist at the top-right.",
            "History below defaults to compact 1-line rows with instant search & filters.",
          ],
      bestTip: isVi
        ? "Khi bạn chấm lại điểm thật khác với AI kèm 1 dòng ghi chú ngắn (VD: «drop 0:45 cuốn»), AI tự tiến hóa hồ sơ để các đợt sau sát tai hơn."
        : "Whenever your rating differs from AI's, add a 1-line note (e.g. «clean 0:45 drop») so AI evolves your profile for sharper future hunts.",
    },
    {
      id: "player",
      tab: "discover",
      selector: '[data-tour="bottom-player"]',
      placement: "top",
      icon: PlayCircle,
      color: "#E05A47",
      shortLabel: isVi ? "Nghe thử" : "Player",
      title: isVi ? "6. Trình phát nhạc & Nhảy mốc hay" : "6. Player & Highlight Jumps",
      what: isVi
        ? "Thanh phát nhạc cố định dưới đáy giúp nghe thử ngay trong app mà không cần mở tab YouTube."
        : "Persistent bottom player lets you audition tracks inside the app without leaving.",
      steps: isVi
        ? [
            "Bấm vào các chấm tròn màu trên thanh tua hoặc mốc giờ trên thẻ bài để nhảy thẳng tới hook/drop.",
            "Kéo thanh âm lượng bên phải tới mức dễ chịu cho tai của bạn.",
          ]
        : [
            "Click colored dots on the seek bar or timestamp chips on cards to jump to hooks/drops.",
            "Adjust the volume slider on the right to your comfort level.",
          ],
      bestTip: isVi
        ? "Âm lượng lần đầu mở mặc định 10% để không bị giật mình; mọi mức bạn chỉnh đều được tự động lưu cho các lần mở app sau."
        : "First-launch volume starts safely at 10% and automatically remembers every adjustment across sessions.",
    },
    {
      id: "footer",
      tab: "discover",
      selector: '[data-tour="sidebar-footer"]',
      placement: "right",
      icon: Disc3,
      color: "#4E8B6E",
      shortLabel: isVi ? "Tiện ích" : "Controls",
      title: isVi ? "7. Quota AI, Widget & Xem lại hướng dẫn" : "7. Quota, Widget & Replay",
      what: isVi
        ? "Cụm điều khiển góc dưới trái theo dõi trạng thái hệ thống, quota miễn phí trong ngày và các nút nhanh."
        : "Bottom-left controls show system readiness, daily free quota usage, and quick toggles.",
      steps: isVi
        ? [
            "Chấm xanh là sẵn sàng; thanh số liệu bấm vào để xem chi tiết token đã dùng hôm nay.",
            "Biểu tượng đĩa than bật/tắt Vinyl Widget nổi gọn (mặc định tắt); nút Sáng/Tối đổi giao diện.",
          ]
        : [
            "Green dot means Ready; click the usage pill to inspect today's token & request stats.",
            "The vinyl icon toggles the floating Vinyl Widget (off by default); theme button switches Light/Dark.",
          ],
      bestTip: isVi
        ? "Bất cứ lúc nào muốn xem lại hướng dẫn động này, chỉ cần bấm nút «Hướng dẫn» ở ngay góc dưới này!"
        : "Whenever you want to replay this interactive tour, just click the «Tutorial» button right in this corner!",
    },
  ];
}
