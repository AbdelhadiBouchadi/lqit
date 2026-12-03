import { cn } from "@/lib/utils";

interface Props {
  className?: string;
}

const CELLS = [0, 1, 2] as const;

/**
 * The mark «Le carreau» (brand/svg/lqit-mark.svg), inlined: a 3×3 grid of tiles on cobalt, one in citron.
 * Many businesses, one good lead. Fixed brand colours, readable on light and dark. Decorative: the lockup's text
 * («Lqit») names it. With FoundMarker, the only citron in the app UI.
 */
export const LqitMark = ({ className }: Props) => (
  <svg viewBox="0 0 64 64" aria-hidden focusable="false" className={cn("size-7 shrink-0", className)}>
    <rect width="64" height="64" rx="12" fill="#1F45D6" />
    {CELLS.flatMap((row) =>
      CELLS.map((column) => {
        const found = row === 1 && column === 2;
        return (
          <rect
            key={`${row}-${column}`}
            x={10 + column * 16}
            y={10 + row * 16}
            width="12"
            height="12"
            rx="1.5"
            fill={found ? "#F4C430" : "#FFFFFF"}
            fillOpacity={found ? 1 : 0.32}
          />
        );
      }),
    )}
  </svg>
);
