import { getTranslations } from 'next-intl/server';

import { FoundMarker } from '@/components/shared/found-marker';
import { ScoreBadge } from '@/components/shared/score-badge';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const ROWS = 6;
const COLUMNS = 7;
/** The one citron tile: the mark's idea at panel scale. Many businesses, one good lead. */
const FOUND_TILE = { row: 2, column: 4 } as const;

const TILES = Array.from({ length: ROWS * COLUMNS }, (_, index) => ({
  key: index,
  found:
    Math.floor(index / COLUMNS) === FOUND_TILE.row &&
    index % COLUMNS === FOUND_TILE.column,
}));

const SAMPLE_SCORE = 91;

/**
 * The cobalt panel to the right of the auth forms (sign-in.png), from 1024px up. A `.light` island: cobalt and the
 * white sample card read the same in both themes, like the logo. The grid and the card are decorative; the wordmark
 * and the tagline stay readable. The card's entrance motion is off under prefers-reduced-motion.
 */
export const AuthBrandPanel = async () => {
  const t = await getTranslations('auth.brand');

  return (
    <div className="light m-2.5 hidden w-[560px] shrink-0 flex-col justify-between gap-10 overflow-hidden rounded-xl bg-primary p-10 text-primary-foreground lg:flex">
      <p
        lang="ar"
        dir="rtl"
        className="text-left font-display text-[64px] leading-none font-semibold text-white/60"
      >
        {t('wordmark')}
      </p>

      <div aria-hidden className="relative grid grid-cols-7 gap-2.5">
        {TILES.map((tile) => (
          <div
            key={tile.key}
            className={cn(
              'aspect-square rounded-md',
              tile.found ? 'bg-found' : 'bg-white/13',
            )}
          />
        ))}

        {/* Anchored on the citron tile: column 5 of 7, overlapping its lower half. */}
        <div className="absolute top-[calc(33.333%+54px)] left-[calc(57.143%+4px)] grid w-[210px] gap-0.5 rounded-lg bg-background px-3 py-2.5 text-[13px] text-foreground shadow-float motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
          <span className="text-sm font-semibold">{t('sampleName')}</span>
          <span className="text-muted-foreground">{t('sampleArea')}</span>
          <span className="mt-2 flex items-center justify-between">
            <Badge variant="status-new">
              <FoundMarker decorative className="size-[7px]" />
              {t('sampleStatus')}
            </Badge>
            <ScoreBadge score={SAMPLE_SCORE} />
          </span>
        </div>
      </div>

      <p className="max-w-[22ch] font-display text-[22px] leading-[1.3] font-semibold tracking-[-0.01em] text-white">
        {t('tagline')}
      </p>
    </div>
  );
};
