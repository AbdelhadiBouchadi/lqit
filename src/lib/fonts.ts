/**
 * The three brand faces (brand/tokens/fonts.ts). next/font self-hosts them at build time: no request leaves the app.
 * The root layout puts the three `variable`s on <html>; globals.css maps them to font-sans, font-display and font-mono.
 */
import { Alexandria, Hanken_Grotesk, Martian_Mono } from "next/font/google";

/** Brand voice: the lockup and page titles. One family covers Latin and Arabic (لقيت). */
export const alexandria = Alexandria({
  subsets: ["latin", "latin-ext", "arabic"],
  weight: ["500", "600", "700"],
  variable: "--font-alexandria",
  display: "swap",
});

/** All UI text. Tables use tabular-nums. */
export const hankenGrotesk = Hanken_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-hanken-grotesk",
  display: "swap",
});

/** Scores and key figures only. Never labels, domains or body text. */
export const martianMono = Martian_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-martian-mono",
  display: "swap",
});

/** The className that exposes every font variable; goes on <html>. */
export const fontVariables = [alexandria.variable, hankenGrotesk.variable, martianMono.variable].join(" ");
