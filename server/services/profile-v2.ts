import crypto from "node:crypto";
import type {
  ConfidenceLevel,
  CoreTasteProfile,
  Language,
  OpenTasteQuestion,
  PriorityWeights,
  TasteChangeLogEntry,
  TasteProfilePatch,
} from "../types.js";

function dedupStrings(items: string[] | undefined): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function mergeStrings(existing: string[], toAdd?: string[], toRemove?: string[]): string[] {
  const removeSet = new Set((toRemove || []).map((s) => s.trim().toLowerCase()).filter(Boolean));
  const filtered = existing.filter((s) => !removeSet.has(s.trim().toLowerCase()));
  return dedupStrings([...filtered, ...(toAdd || [])]);
}

export function normalizePriorityWeights(weights?: Partial<PriorityWeights>): PriorityWeights {
  const m = Math.max(0, Number(weights?.melody ?? 30));
  const b = Math.max(0, Number(weights?.beat ?? 30));
  const v = Math.max(0, Number(weights?.vocal ?? 25));
  const l = Math.max(0, Number(weights?.lyric ?? 15));
  const total = m + b + v + l;
  if (total <= 0) {
    return { melody: 30, beat: 30, vocal: 25, lyric: 15 };
  }
  const melody = Math.round((m / total) * 100);
  const beat = Math.round((b / total) * 100);
  const vocal = Math.round((v / total) * 100);
  const lyric = Math.max(0, 100 - melody - beat - vocal);
  return { melody, beat, vocal, lyric };
}

export function createDefaultCoreTasteProfile(partial?: Partial<CoreTasteProfile>): CoreTasteProfile {
  const now = new Date().toISOString();
  const base: CoreTasteProfile = {
    version: 2,
    languages: {
      preferred: dedupStrings(partial?.languages?.preferred),
      openTo: dedupStrings(partial?.languages?.openTo),
      avoid: dedupStrings(partial?.languages?.avoid),
      strictLanguageLock: partial?.languages?.strictLanguageLock ?? true,
      allowLocalArtistsInEnglish: partial?.languages?.allowLocalArtistsInEnglish ?? true,
    },
    priorityWeights: normalizePriorityWeights(partial?.priorityWeights),
    sonicProfile: {
      energyRange: partial?.sonicProfile?.energyRange || "medium-high",
      hookSpeed: partial?.sonicProfile?.hookSpeed || "instant_5_10s",
      coreGenres: dedupStrings(partial?.sonicProfile?.coreGenres),
      eras: dedupStrings(partial?.sonicProfile?.eras),
      vocalGender: partial?.sonicProfile?.vocalGender || "any",
      productionStyle: dedupStrings(partial?.sonicProfile?.productionStyle),
      vocalPreference: dedupStrings(partial?.sonicProfile?.vocalPreference),
      contexts: dedupStrings(partial?.sonicProfile?.contexts),
      extraNotes: dedupStrings(partial?.sonicProfile?.extraNotes),
    },
    explorationAppetite: partial?.explorationAppetite || "balanced",
    hardVetos: dedupStrings(partial?.hardVetos),
    softDislikes: dedupStrings(partial?.softDislikes),
    seedEntities: {
      artists: dedupStrings(partial?.seedEntities?.artists),
      producers: dedupStrings(partial?.seedEntities?.producers),
      subgenres: dedupStrings(partial?.seedEntities?.subgenres),
    },
    calibrationAnchors: {
      loved: Array.isArray(partial?.calibrationAnchors?.loved) ? partial.calibrationAnchors.loved : [],
      disliked: Array.isArray(partial?.calibrationAnchors?.disliked)
        ? partial.calibrationAnchors.disliked
        : [],
    },
    confidence: partial?.confidence || {
      overallScore: 0,
      dimensions: {
        languages: "low",
        priorityWeights: "medium",
        sonicProfile: "low",
        hardVetos: "low",
        vocalBoundary: "low",
        seedEntities: "low",
      },
      openQuestions: [],
    },
    changeLog: Array.isArray(partial?.changeLog) ? partial.changeLog : [],
    updatedAt: partial?.updatedAt || now,
  };
  return base;
}

function buildFallbackQuestions(
  profile: CoreTasteProfile,
  language: Language
): OpenTasteQuestion[] {
  const existing = (profile.confidence?.openQuestions || []).filter((q) => !q.dismissed);
  const existingIds = new Set(existing.map((q) => q.id));
  const candidates: OpenTasteQuestion[] = [];
  const isEn = language === "en";

  if (profile.confidence.dimensions.vocalBoundary === "low" && !existingIds.has("q-vocal-rap")) {
    candidates.push({
      id: "q-vocal-rap",
      dimension: "vocalBoundary",
      question: isEn
        ? "How do you feel about rap verses inside melodic songs?"
        : "Bạn thấy sao nếu bài hát có đoạn rap xen vào?",
      options: isEn
        ? ["Love melodic rap", "Short rap verse is fine", "Prefer pure singing (no rap)"]
        : ["Thích melodic rap", "Rap nhẹ/ngắn thì ổn", "Tránh hẳn đoạn rap"],
      multiSelect: false,
    });
  }

  if (profile.confidence.dimensions.languages === "low" && !existingIds.has("q-languages")) {
    candidates.push({
      id: "q-languages",
      dimension: "languages",
      question: isEn
        ? "Which music languages should AI prioritize first?"
        : "AI nên ưu tiên tìm nhạc theo ngôn ngữ nào nhất?",
      options: isEn
        ? ["V-Pop", "US-UK", "K-Pop", "Instrumental / Lo-fi"]
        : ["Nhạc Việt (V-Pop)", "Âu Mỹ (US-UK)", "K-Pop / J-Pop", "Nhạc không lời / Lo-fi"],
      multiSelect: true,
    });
  }

  if (profile.confidence.dimensions.sonicProfile === "low" && !existingIds.has("q-hook-speed")) {
    candidates.push({
      id: "q-hook-speed",
      dimension: "sonicProfile",
      question: isEn
        ? "How patient are you with track intros?"
        : "Bạn thích cách vào bài của một ca khúc mới như thế nào?",
      options: isEn
        ? ["Must hook in 5-10s", "15-25s build is fine", "Slow atmospheric intro is great"]
        : ["Phải cuốn ngay 5-10s đầu", "Vào vừa (15-25s) là ổn", "Intro chậm sâu lắng cũng thích"],
      multiSelect: false,
    });
  }

  if (profile.confidence.dimensions.hardVetos === "low" && !existingIds.has("q-veto-check")) {
    candidates.push({
      id: "q-veto-check",
      dimension: "hardVetos",
      question: isEn
        ? "Which sound makes you instant-skip a song?"
        : "Kiểu âm thanh nào khiến bạn bấm qua bài ngay lập tức?",
      options: isEn
        ? ["Noisy club/Vinahouse beat", "Heavy artificial Auto-tune", "Cheesy/dated ballad", "None of these"]
        : ["Beat ồn / Vinahouse", "Auto-tune quá gắt", "Nhạc sến / lỗi thời", "Không có lỗi nào trên"],
      multiSelect: true,
    });
  }

  return [...existing, ...candidates].slice(0, 4);
}

export function recalculateConfidence(
  input: CoreTasteProfile,
  language: Language = "vi"
): CoreTasteProfile {
  const profile = createDefaultCoreTasteProfile(input);

  const langCount = profile.languages.preferred.length + profile.languages.openTo.length;
  const languages: ConfidenceLevel =
    profile.languages.preferred.length >= 1 && (profile.languages.strictLanguageLock || langCount >= 2)
      ? "high"
      : langCount >= 1
      ? "medium"
      : "low";

  const w = profile.priorityWeights;
  const isDefaultWeights = w.melody === 30 && w.beat === 30 && w.vocal === 25 && w.lyric === 15;
  const priorityWeights: ConfidenceLevel = !isDefaultWeights ? "high" : "medium";

  const sonicSignals =
    (profile.sonicProfile.coreGenres?.length || 0) * 1.5 +
    (profile.sonicProfile.eras?.length || 0) +
    profile.sonicProfile.productionStyle.length +
    profile.sonicProfile.extraNotes.length +
    profile.calibrationAnchors.loved.length;
  const sonicProfile: ConfidenceLevel =
    sonicSignals >= 5 ? "high" : sonicSignals >= 2 ? "medium" : "low";

  const vetoSignals =
    profile.hardVetos.length +
    profile.softDislikes.length +
    profile.calibrationAnchors.disliked.length;
  const hardVetos: ConfidenceLevel =
    vetoSignals >= 3 ? "high" : vetoSignals >= 1 ? "medium" : "low";

  const vocalSignals =
    profile.sonicProfile.vocalPreference.length +
    (profile.sonicProfile.vocalGender && profile.sonicProfile.vocalGender !== "any" ? 1 : 0);
  const vocalBoundary: ConfidenceLevel =
    vocalSignals >= 2 ? "high" : vocalSignals >= 1 ? "medium" : "low";

  const seedCount =
    profile.seedEntities.artists.length +
    profile.seedEntities.producers.length +
    profile.seedEntities.subgenres.length;
  const seedEntities: ConfidenceLevel =
    seedCount >= 5 ? "high" : seedCount >= 2 ? "medium" : "low";

  const scoreMap: Record<ConfidenceLevel, number> = { low: 35, medium: 70, high: 100 };
  const dims = { languages, priorityWeights, sonicProfile, hardVetos, vocalBoundary, seedEntities };
  const avg =
    (scoreMap[languages] * 1.1 +
      scoreMap[priorityWeights] * 0.9 +
      scoreMap[sonicProfile] * 1.2 +
      scoreMap[hardVetos] * 1.0 +
      scoreMap[vocalBoundary] * 0.9 +
      scoreMap[seedEntities] * 0.9) /
    6;
  const anchorBonus = Math.min(10, profile.calibrationAnchors.loved.length * 3);
  const overallScore = Math.max(10, Math.min(100, Math.round(avg + anchorBonus - 10)));

  const next: CoreTasteProfile = {
    ...profile,
    confidence: {
      overallScore,
      dimensions: dims,
      openQuestions: profile.confidence.openQuestions || [],
    },
    updatedAt: new Date().toISOString(),
  };

  next.confidence.openQuestions = buildFallbackQuestions(next, language);
  return next;
}

export function compileProfileToMarkdown(
  profile: CoreTasteProfile,
  language: Language = "vi"
): string {
  const isEn = language === "en";
  const w = profile.priorityWeights;
  const lines: string[] = [];

  lines.push(isEn ? "# Core Music Taste DNA" : "# Core Music Taste DNA (Hồ sơ gu gốc)");
  lines.push("");

  lines.push(isEn ? "## 1. Priority Weights & Languages" : "## 1. Trọng số ưu tiên & Ngôn ngữ");
  lines.push(
    `- **${isEn ? "Priority" : "Ưu tiên"}:** Melody ${w.melody}% | Beat ${w.beat}% | Vocal ${w.vocal}% | Lyric ${w.lyric}%`
  );
  if (profile.languages.preferred.length > 0) {
    lines.push(
      `- **${isEn ? "Music Scenes / Origins" : "Cảnh nhạc / Xuất xứ"}:** ${profile.languages.preferred.join(", ")}`
    );
  }
  if (profile.languages.strictLanguageLock) {
    lines.push(
      `- **${isEn ? "Strict Region Lock" : "Khóa cứng vùng nhạc"}:** ${
        isEn
          ? "YES — strictly reject tracks outside selected music scenes/languages"
          : "BẬT — loại thẳng nhạc ngoài vùng/ngôn ngữ đã chọn"
      }`
    );
  }
  if (profile.languages.allowLocalArtistsInEnglish) {
    lines.push(
      `- **${isEn ? "Local artists in English" : "Nghệ sĩ Việt hát tiếng Anh"}:** ${
        isEn ? "Allowed" : "Chấp nhận"
      }`
    );
  }
  if (profile.languages.openTo.length > 0) {
    lines.push(`- **${isEn ? "Open to" : "Cởi mở thêm"}:** ${profile.languages.openTo.join(", ")}`);
  }
  if (profile.languages.avoid.length > 0) {
    lines.push(`- **${isEn ? "Avoid languages" : "Tránh ngôn ngữ"}:** ${profile.languages.avoid.join(", ")}`);
  }
  lines.push(`- **${isEn ? "Exploration" : "Độ khám phá"}:** ${profile.explorationAppetite}`);
  lines.push("");

  lines.push(isEn ? "## 2. Core Genres, Era & Sonic Profile" : "## 2. Thể loại cốt lõi, Thời đại & Màu âm thanh");
  if ((profile.sonicProfile.coreGenres?.length || 0) > 0) {
    lines.push(
      `- **${isEn ? "Core Genres" : "Thể loại cốt lõi"}:** ${profile.sonicProfile.coreGenres!.join(", ")}`
    );
  }
  if ((profile.sonicProfile.eras?.length || 0) > 0) {
    lines.push(
      `- **${isEn ? "Preferred Era" : "Thời đại nhạc"}:** ${profile.sonicProfile.eras!.join(", ")}`
    );
  }
  lines.push(
    `- **${isEn ? "Tempo / Energy" : "Nhịp độ / Năng lượng"}:** ${profile.sonicProfile.energyRange} | **Hook:** ${profile.sonicProfile.hookSpeed}`
  );
  if (profile.sonicProfile.vocalGender && profile.sonicProfile.vocalGender !== "any") {
    lines.push(
      `- **${isEn ? "Vocal Gender" : "Giới tính giọng"}:** ${profile.sonicProfile.vocalGender}`
    );
  }
  if (profile.sonicProfile.productionStyle.length > 0) {
    lines.push(
      `- **${isEn ? "Production" : "Chất beat / Phối khí"}:** ${profile.sonicProfile.productionStyle.join(", ")}`
    );
  }
  if (profile.sonicProfile.vocalPreference.length > 0) {
    lines.push(
      `- **${isEn ? "Vocals" : "Màu giọng & Rap"}:** ${profile.sonicProfile.vocalPreference.join(", ")}`
    );
  }
  for (const note of profile.sonicProfile.extraNotes.slice(0, 4)) {
    lines.push(`- ${note}`);
  }
  lines.push("");

  lines.push(
    isEn
      ? "## 3. Veto Gate (Hard vs Soft Dislikes)"
      : "## 3. Cổng Phủ Quyết (Loại cứng vs Trừ nhẹ)"
  );
  lines.push(
    `- **Hard Veto (${isEn ? "instant 1-4 score" : "loại thẳng"}):** ${
      profile.hardVetos.length > 0 ? profile.hardVetos.join("; ") : isEn ? "(None)" : "(Chưa đặt)"
    }`
  );
  if (profile.softDislikes.length > 0) {
    lines.push(
      `- **Soft Dislike (${isEn ? "minor penalty" : "trừ nhẹ"}):** ${profile.softDislikes.join("; ")}`
    );
  }
  lines.push("");

  lines.push(isEn ? "## 4. Seed Artists, Producers & Sub-genres" : "## 4. Nghệ sĩ, Producer & Từ khóa hạt giống");
  if (profile.seedEntities.artists.length > 0) {
    lines.push(`- **Artists:** ${profile.seedEntities.artists.slice(0, 10).join(", ")}`);
  }
  if (profile.seedEntities.producers.length > 0) {
    lines.push(`- **Producers:** ${profile.seedEntities.producers.slice(0, 6).join(", ")}`);
  }
  if (profile.seedEntities.subgenres.length > 0) {
    lines.push(`- **Sub-genres:** ${profile.seedEntities.subgenres.slice(0, 8).join(", ")}`);
  }
  lines.push("");

  lines.push(isEn ? "## 5. Calibration Anchors (Loved vs Disliked)" : "## 5. Mốc đối chiếu (Thích vs Ghét)");
  for (const a of profile.calibrationAnchors.loved.slice(0, 5)) {
    const reasons = a.reasons.length > 0 ? ` [${a.reasons.join(", ")}]` : "";
    const sum = a.sonicSummary ? ` — ${a.sonicSummary}` : "";
    lines.push(`- **[LOVED]** ${a.title}${reasons}${sum}`);
  }
  for (const a of profile.calibrationAnchors.disliked.slice(0, 3)) {
    const reasons = a.reasons.length > 0 ? ` [${a.reasons.join(", ")}]` : "";
    const sum = a.sonicSummary ? ` — ${a.sonicSummary}` : "";
    lines.push(`- **[DISLIKED]** ${a.title}${reasons}${sum}`);
  }

  return lines.join("\n").trim();
}

function isMajorPatch(current: CoreTasteProfile, patch: TasteProfilePatch): boolean {
  if ((patch.addHardVetos?.length || 0) > 0 || (patch.removeHardVetos?.length || 0) > 0) {
    return true;
  }
  if (patch.priorityWeights) {
    const n = normalizePriorityWeights(patch.priorityWeights);
    const c = current.priorityWeights;
    const maxDiff = Math.max(
      Math.abs(n.melody - c.melody),
      Math.abs(n.beat - c.beat),
      Math.abs(n.vocal - c.vocal),
      Math.abs(n.lyric - c.lyric)
    );
    if (maxDiff >= 15) return true;
  }
  return false;
}

function applyPatchFields(current: CoreTasteProfile, patch: TasteProfilePatch): {
  next: CoreTasteProfile;
  previousSnapshot: Partial<CoreTasteProfile>;
} {
  const previousSnapshot: Partial<CoreTasteProfile> = {
    languages: structuredClone(current.languages),
    priorityWeights: structuredClone(current.priorityWeights),
    sonicProfile: structuredClone(current.sonicProfile),
    explorationAppetite: current.explorationAppetite,
    hardVetos: [...current.hardVetos],
    softDislikes: [...current.softDislikes],
    seedEntities: structuredClone(current.seedEntities),
  };

  const next: CoreTasteProfile = {
    ...current,
    languages: {
      preferred: mergeStrings(
        current.languages.preferred,
        patch.addLanguagesPreferred,
        patch.removeLanguagesPreferred
      ),
      openTo: mergeStrings(current.languages.openTo, patch.addLanguagesOpenTo),
      avoid: mergeStrings(current.languages.avoid, patch.addLanguagesAvoid),
      strictLanguageLock: current.languages.strictLanguageLock ?? true,
      allowLocalArtistsInEnglish: current.languages.allowLocalArtistsInEnglish ?? true,
    },
    priorityWeights: patch.priorityWeights
      ? normalizePriorityWeights(patch.priorityWeights)
      : current.priorityWeights,
    sonicProfile: {
      energyRange: patch.energyRange || current.sonicProfile.energyRange,
      hookSpeed: patch.hookSpeed || current.sonicProfile.hookSpeed,
      coreGenres: current.sonicProfile.coreGenres || [],
      eras: current.sonicProfile.eras || [],
      vocalGender: current.sonicProfile.vocalGender || "any",
      productionStyle: mergeStrings(current.sonicProfile.productionStyle, patch.addProductionStyles),
      vocalPreference: mergeStrings(current.sonicProfile.vocalPreference, patch.addVocalPreferences),
      contexts: mergeStrings(current.sonicProfile.contexts, patch.addContexts),
      extraNotes: mergeStrings(current.sonicProfile.extraNotes, patch.sonicNotesAdd).slice(-8),
    },
    explorationAppetite: patch.explorationAppetite || current.explorationAppetite,
    hardVetos: mergeStrings(current.hardVetos, patch.addHardVetos, patch.removeHardVetos),
    softDislikes: mergeStrings(current.softDislikes, patch.addSoftDislikes, patch.removeSoftDislikes),
    seedEntities: {
      artists: mergeStrings(current.seedEntities.artists, patch.addArtists, patch.removeArtists),
      producers: mergeStrings(current.seedEntities.producers, patch.addProducers),
      subgenres: mergeStrings(current.seedEntities.subgenres, patch.addSubgenres),
    },
  };

  return { next, previousSnapshot };
}

export function applyProfilePatch(
  current: CoreTasteProfile,
  patch: TasteProfilePatch,
  meta: {
    source: TasteChangeLogEntry["source"];
    summary: string;
    language: Language;
    forceApply?: boolean;
    newOpenQuestions?: OpenTasteQuestion[];
  }
): { profile: CoreTasteProfile; entry: TasteChangeLogEntry; applied: boolean } {
  const major = isMajorPatch(current, patch);
  const id = `chg_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  let updatedQuestions = current.confidence.openQuestions || [];
  if (meta.newOpenQuestions && meta.newOpenQuestions.length > 0) {
    const existingIds = new Set(updatedQuestions.map((q) => q.id));
    const additions = meta.newOpenQuestions.filter((q) => q.id && !existingIds.has(q.id));
    updatedQuestions = [...additions, ...updatedQuestions].slice(0, 4);
  }

  if (major && !meta.forceApply) {
    const entry: TasteChangeLogEntry = {
      id,
      at: now,
      source: meta.source,
      summary: meta.summary,
      isMajor: true,
      status: "pending",
      patch,
    };
    const next: CoreTasteProfile = {
      ...current,
      confidence: { ...current.confidence, openQuestions: updatedQuestions },
      changeLog: [entry, ...(current.changeLog || [])].slice(0, 30),
    };
    return { profile: next, entry, applied: false };
  }

  const { next, previousSnapshot } = applyPatchFields(current, patch);
  const entry: TasteChangeLogEntry = {
    id,
    at: now,
    source: meta.source,
    summary: meta.summary,
    isMajor: major,
    status: "applied",
    patch,
    previousSnapshot,
  };
  next.confidence = { ...next.confidence, openQuestions: updatedQuestions };
  next.changeLog = [entry, ...(current.changeLog || [])].slice(0, 30);

  return {
    profile: recalculateConfidence(next, meta.language),
    entry,
    applied: true,
  };
}

export function revertChangeLogEntry(
  current: CoreTasteProfile,
  entryId: string,
  language: Language
): CoreTasteProfile {
  const idx = (current.changeLog || []).findIndex((e) => e.id === entryId);
  if (idx < 0) return current;
  const entry = current.changeLog[idx];
  if (entry.status !== "applied" || !entry.previousSnapshot) return current;

  const snap = entry.previousSnapshot;
  const nextLog = current.changeLog.map((e) =>
    e.id === entryId ? { ...e, status: "reverted" as const } : e
  );
  const restored: CoreTasteProfile = {
    ...current,
    languages: snap.languages || current.languages,
    priorityWeights: snap.priorityWeights || current.priorityWeights,
    sonicProfile: snap.sonicProfile || current.sonicProfile,
    explorationAppetite: snap.explorationAppetite || current.explorationAppetite,
    hardVetos: snap.hardVetos || current.hardVetos,
    softDislikes: snap.softDislikes || current.softDislikes,
    seedEntities: snap.seedEntities || current.seedEntities,
    changeLog: nextLog,
  };
  return recalculateConfidence(restored, language);
}

export function resolvePendingChangeLogEntry(
  current: CoreTasteProfile,
  entryId: string,
  action: "approve" | "dismiss",
  language: Language
): CoreTasteProfile {
  const entry = (current.changeLog || []).find((e) => e.id === entryId);
  if (!entry || entry.status !== "pending") return current;

  if (action === "dismiss") {
    return {
      ...current,
      changeLog: current.changeLog.map((e) =>
        e.id === entryId ? { ...e, status: "dismissed" as const } : e
      ),
    };
  }

  const { next, previousSnapshot } = applyPatchFields(current, entry.patch);
  next.changeLog = current.changeLog.map((e) =>
    e.id === entryId ? { ...e, status: "applied" as const, previousSnapshot } : e
  );
  return recalculateConfidence(next, language);
}

export function applyProbingAnswer(
  current: CoreTasteProfile,
  questionId: string,
  selectedOptions: string[],
  language: Language
): CoreTasteProfile {
  const q = (current.confidence.openQuestions || []).find((item) => item.id === questionId);
  const remaining = (current.confidence.openQuestions || []).filter((item) => item.id !== questionId);
  const choices = selectedOptions.map((s) => s.trim()).filter(Boolean);
  if (!q || choices.length === 0) {
    return recalculateConfidence(
      { ...current, confidence: { ...current.confidence, openQuestions: remaining } },
      language
    );
  }

  const patch: TasteProfilePatch = {};
  const joined = choices.join(" ").toLowerCase();

  if (questionId === "q-vocal-rap") {
    if (joined.includes("tránh") || joined.includes("no rap")) {
      patch.addHardVetos = ["Rap trong bài hát (ưu tiên hát thuần)"];
      patch.addVocalPreferences = ["Hát thuần, không rap"];
    } else if (joined.includes("melodic")) {
      patch.addVocalPreferences = ["Chấp nhận melodic rap"];
    } else {
      patch.addVocalPreferences = ["Ổn với đoạn rap ngắn/nhẹ"];
    }
  } else if (questionId === "q-languages") {
    const mapped = choices.map((c) => {
      if (c.includes("V-Pop")) return "V-Pop";
      if (c.includes("US-UK")) return "US-UK";
      if (c.includes("K-Pop")) return "K-Pop / J-Pop";
      if (c.includes("Lo-fi") || c.includes("Instrumental")) return "Instrumental / Lo-fi";
      return c;
    });
    patch.addLanguagesPreferred = mapped;
  } else if (questionId === "q-hook-speed") {
    if (joined.includes("5-10s")) patch.hookSpeed = "instant_5_10s";
    else if (joined.includes("15-25s")) patch.hookSpeed = "moderate_15_25s";
    else patch.hookSpeed = "slow_build_ok";
  } else if (questionId === "q-veto-check") {
    const filtered = choices.filter(
      (c) => !c.toLowerCase().includes("không có") && !c.toLowerCase().includes("none of")
    );
    if (filtered.length > 0) patch.addHardVetos = filtered;
  } else {
    // AI-generated custom open question: record choice cleanly in vocal/production notes
    if (q.dimension === "vocalBoundary") {
      patch.addVocalPreferences = choices;
    } else if (q.dimension === "languages") {
      patch.addLanguagesPreferred = choices;
    } else {
      patch.sonicNotesAdd = [`${q.question} -> ${choices.join(", ")}`];
    }
  }

  const base: CoreTasteProfile = {
    ...current,
    confidence: { ...current.confidence, openQuestions: remaining },
  };
  const summary =
    language === "en"
      ? `Answered "${q.question}": ${choices.join(", ")}`
      : `Trả lời câu hỏi gu: ${choices.join(", ")}`;

  const res = applyProfilePatch(base, patch, {
    source: "probing_answer",
    summary,
    language,
    forceApply: true,
  });
  return res.profile;
}

export function dismissProbingQuestion(
  current: CoreTasteProfile,
  questionId: string
): CoreTasteProfile {
  return {
    ...current,
    confidence: {
      ...current.confidence,
      openQuestions: (current.confidence.openQuestions || []).map((q) =>
        q.id === questionId ? { ...q, dismissed: true } : q
      ),
    },
  };
}
