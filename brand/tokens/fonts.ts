// src/lib/fonts.ts — load in src/app/layout.tsx:
// <html lang="fr" className={`${alexandria.variable} ${hankenGrotesk.variable} ${martianMono.variable}`}>
import { Alexandria, Hanken_Grotesk, Martian_Mono } from "next/font/google";

// Brand voice: logo-adjacent titles, page titles. Covers Latin and Arabic (لقيت).
export const alexandria = Alexandria({
  subsets: ["latin", "latin-ext", "arabic"],
  weight: ["500", "600", "700"],
  variable: "--font-alexandria",
  display: "swap",
});

// All UI text. Use tabular-nums in tables.
export const hankenGrotesk = Hanken_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-hanken-grotesk",
  display: "swap",
});

// Scores and key figures only. Never labels, domains or body text.
export const martianMono = Martian_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-martian-mono",
  display: "swap",
});
