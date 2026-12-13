// Plain display constants shared by the editor and the public player (no Yjs / collab imports here —
// the public /play bundle must stay free of the collaboration stack).
export const ENDING_META: Record<string, { label: string; color: string; icon: string }> = {
  good: { label: "Good ending", color: "#34d399", icon: "sun" },
  bad: { label: "Bad ending", color: "#f87171", icon: "skull" },
  neutral: { label: "Ending", color: "#a5b4fc", icon: "flag" },
  continue: { label: "Milestone", color: "#fbbf24", icon: "milestone" },
};

export const CHAPTER_COLORS = ["#a78bfa", "#60a5fa", "#34d399", "#fbbf24", "#f472b6", "#f97316", "#22d3ee", "#c084fc", "#84cc16", "#fb7185"];
