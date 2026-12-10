"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

// «jusqu’à» reads badly in the mono face, so only the number is set in it
export const SignalPoints = ({ points, graded }: { points: number; graded: boolean }) => {
  const t = useTranslations("icps");
  const num = (chunks: ReactNode) => <span className="font-mono tabular-nums">{chunks}</span>;
  return graded ? t.rich("pointsUpTo", { points, num }) : num(t("points", { points }));
};
