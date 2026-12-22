import { Check, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { t } from "../i18n";
import type { CoreTasteProfile, Language } from "../types";

interface TasteProbeCardProps {
  language: Language;
  profile: CoreTasteProfile | null;
  compact?: boolean;
  onProfileUpdated?: (updated: CoreTasteProfile) => void;
}

export function TasteProbeCard({
  language,
  profile,
  compact = false,
  onProfileUpdated,
}: TasteProbeCardProps) {
  const L = t(language);
  const [submitting, setSubmitting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [justSaved, setJustSaved] = useState(false);

  const activeQuestion = (profile?.confidence?.openQuestions || []).find((q) => !q.dismissed);
  if (!profile || !activeQuestion) return null;

  const handleAnswer = async (optionsToSend: string[]) => {
    if (submitting || optionsToSend.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/profile/probe-answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: activeQuestion.id,
          selectedOptions: optionsToSend,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile?: CoreTasteProfile };
        setSelected([]);
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 1600);
        if (data.profile) onProfileUpdated?.(data.profile);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDismiss = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/profile/probe-dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: activeQuestion.id }),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile?: CoreTasteProfile };
        if (data.profile) onProfileUpdated?.(data.profile);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const toggleOption = (opt: string) => {
    if (!activeQuestion.multiSelect) {
      void handleAnswer([opt]);
      return;
    }
    setSelected((prev) =>
      prev.includes(opt) ? prev.filter((item) => item !== opt) : [...prev, opt]
    );
  };

  return (
    <div
      className={`rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent)]/8 ${
        compact ? "px-4 py-3" : "p-4"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
            <Sparkles className="h-3 w-3" />
            {L.probeCardBadge}
          </span>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            {L.tasteClarityLabel}: {profile.confidence.overallScore}%
          </span>
          {justSaved && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3B7358] dark:text-[#6EB593]">
              <Check className="h-3 w-3" />
              {L.savedToast}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void handleDismiss()}
          disabled={submitting}
          title={L.dismissBtn}
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-1.5 text-xs font-medium text-[var(--text-primary)]">
        {activeQuestion.question}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {activeQuestion.options.map((opt) => {
          const isPicked = selected.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              disabled={submitting}
              onClick={() => toggleOption(opt)}
              className={`btn-tactile rounded-full border px-3 py-1 text-xs transition ${
                isPicked
                  ? "border-[var(--accent)] bg-[var(--accent)] font-medium text-[var(--accent-fg)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
              }`}
            >
              {opt}
            </button>
          );
        })}

        {activeQuestion.multiSelect && selected.length > 0 && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleAnswer(selected)}
            className="btn-tactile inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-[var(--accent-fg)]"
          >
            <Check className="h-3 w-3" />
            {L.approveBtn}
          </button>
        )}
      </div>
    </div>
  );
}
