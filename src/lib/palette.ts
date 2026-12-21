import type { PlaylistColor } from "../types";

export interface PaletteSwatch {
  id: PlaylistColor;
  hex: string;
  softLight: string;
  softDark: string;
  border: string;
  labelVi: string;
  labelEn: string;
}

export const PLAYLIST_COLORS: Record<PlaylistColor, PaletteSwatch> = {
  coral: {
    id: "coral",
    hex: "#E05A47",
    softLight: "rgba(224, 90, 71, 0.10)",
    softDark: "rgba(235, 107, 86, 0.16)",
    border: "rgba(224, 90, 71, 0.35)",
    labelVi: "San hô",
    labelEn: "Coral",
  },
  amber: {
    id: "amber",
    hex: "#D98A2B",
    softLight: "rgba(217, 138, 43, 0.11)",
    softDark: "rgba(217, 138, 43, 0.16)",
    border: "rgba(217, 138, 43, 0.35)",
    labelVi: "Hổ phách",
    labelEn: "Amber",
  },
  sage: {
    id: "sage",
    hex: "#4E8B6E",
    softLight: "rgba(78, 139, 110, 0.10)",
    softDark: "rgba(78, 139, 110, 0.16)",
    border: "rgba(78, 139, 110, 0.35)",
    labelVi: "Xanh lá dịu",
    labelEn: "Sage",
  },
  cobalt: {
    id: "cobalt",
    hex: "#3B6FD4",
    softLight: "rgba(59, 111, 212, 0.10)",
    softDark: "rgba(92, 138, 229, 0.16)",
    border: "rgba(59, 111, 212, 0.35)",
    labelVi: "Xanh lam",
    labelEn: "Cobalt",
  },
  plum: {
    id: "plum",
    hex: "#8A56AC",
    softLight: "rgba(138, 86, 172, 0.10)",
    softDark: "rgba(156, 107, 189, 0.16)",
    border: "rgba(138, 86, 172, 0.35)",
    labelVi: "Tím mận",
    labelEn: "Plum",
  },
  terracotta: {
    id: "terracotta",
    hex: "#C86442",
    softLight: "rgba(200, 100, 66, 0.10)",
    softDark: "rgba(214, 116, 82, 0.16)",
    border: "rgba(200, 100, 66, 0.35)",
    labelVi: "Đất nung",
    labelEn: "Terracotta",
  },
  teal: {
    id: "teal",
    hex: "#2D8A8A",
    softLight: "rgba(45, 138, 138, 0.10)",
    softDark: "rgba(62, 160, 160, 0.16)",
    border: "rgba(45, 138, 138, 0.35)",
    labelVi: "Xanh ngọc",
    labelEn: "Teal",
  },
  rose: {
    id: "rose",
    hex: "#C9527A",
    softLight: "rgba(201, 82, 122, 0.10)",
    softDark: "rgba(217, 101, 140, 0.16)",
    border: "rgba(201, 82, 122, 0.35)",
    labelVi: "Hồng trầm",
    labelEn: "Rose",
  },
};

export const PLAYLIST_COLOR_LIST: PaletteSwatch[] = Object.values(PLAYLIST_COLORS);

export function getPlaylistSwatch(color?: PlaylistColor): PaletteSwatch {
  return (color && PLAYLIST_COLORS[color]) || PLAYLIST_COLORS.coral;
}
