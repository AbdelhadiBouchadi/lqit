"use client";

import { GlobeIcon, LockIcon, PauseIcon, PlayIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { DemoLock } from "@/components/shared/demo-lock";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { APP_TIME_ZONE } from "@/constants";

import { DEMO_REPLAY_POSTER, DEMO_REPLAY_VIDEO, REPLAY_RATES, type ReplayRate } from "../constants";
import type { ReplayClock } from "../hooks/use-replay-clock";
import { formatClock } from "../lib/budget";
import type { DeepBatch } from "../types";

type Replay = NonNullable<DeepBatch["replay"]>;

const ReplayStrip = ({ replay }: { replay: Replay }) => {
  const t = useTranslations();
  const format = useFormatter();
  const date = format.dateTime(new Date(replay.recordedAt), { day: "numeric", month: "long", timeZone: APP_TIME_ZONE });
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-muted px-4 py-2.5">
      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        <PlayIcon aria-hidden className="size-3.5" />
        {t("demo.replay.badge")}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm">
        {replay.real ? t("demo.replay.real", { date, domain: replay.domain }) : t("demo.replay.example", { domain: replay.domain })}
      </span>
      <DemoLock locked>
        <Button variant="outline" disabled>
          <LockIcon data-icon="inline-start" aria-hidden />
          {t("deepSearch.strip.takeOver")}
        </Button>
      </DemoLock>
    </div>
  );
};

const ReplayControls = ({ clock, replay }: { clock: ReplayClock; replay: Replay }) => {
  const t = useTranslations("demo.replay");
  const total = replay.durationSeconds;
  const position = t("time", { current: formatClock(clock.time), total: formatClock(total) });
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t px-4 py-3">
      <Button variant="outline" size="icon" onClick={clock.toggle} aria-label={clock.playing ? t("pause") : t("play")}>
        {clock.playing ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
      </Button>
      <span className="shrink-0 font-mono text-sm tabular-nums" aria-hidden>
        {position}
      </span>
      {/* its own line: the chapter labels need the panel's whole width not to collide */}
      <div className="relative order-last basis-full pb-5">
        <input
          type="range"
          min={0}
          max={total}
          step={1}
          value={Math.floor(clock.time)}
          onChange={(event) => clock.seek(Number(event.target.value))}
          aria-label={t("track")}
          aria-valuetext={position}
          className="relative z-10 block h-4 w-full cursor-pointer accent-primary"
        />
        {replay.chapters.map((chapter) => {
          const share = chapter.at / total;
          const left = `${share * 100}%`;
          return (
            <span key={chapter.key} aria-hidden>
              <span className="absolute top-0.5 h-3 w-px bg-border" style={{ left }} />
              {/* a label this close to the end would run past the track */}
              <span className="absolute top-5 text-xs whitespace-nowrap text-muted-foreground" style={share > 0.9 ? { right: 0 } : { left }}>
                {t(`chapters.${chapter.key}`)}
              </span>
            </span>
          );
        })}
      </div>
      <ToggleGroup
        className="ml-auto"
        aria-label={t("rate")}
        variant="outline"
        size="sm"
        value={[String(clock.rate)]}
        onValueChange={(next) => {
          const value = Number(next[next.length - 1]);
          if (REPLAY_RATES.includes(value as ReplayRate)) clock.setRate(value as ReplayRate);
        }}
      >
        {REPLAY_RATES.map((rate) => (
          <ToggleGroupItem
            key={rate}
            value={String(rate)}
            className="min-w-10 font-mono tabular-nums aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90"
          >
            {t("rateValue", { rate })}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
};

// a recording stored with the app: no live browser, no third-party request, nothing to take over
export const ReplayPlayer = ({ clock, replay }: { clock: ReplayClock; replay: Replay }) => {
  const t = useTranslations("demo.replay");
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <ReplayStrip replay={replay} />
      <div className="aspect-[16/10] bg-muted">
        {clock.fallback ? (
          <div className="flex size-full flex-col items-center justify-center gap-2 px-6 text-center">
            <GlobeIcon aria-hidden className="size-6 text-muted-foreground" />
            <span className="font-mono text-sm">{replay.domain}</span>
            <p className="max-w-80 text-sm text-pretty text-muted-foreground">{t("noVideo")}</p>
          </div>
        ) : (
          <video
            {...clock.videoProps}
            src={DEMO_REPLAY_VIDEO}
            poster={DEMO_REPLAY_POSTER}
            preload="metadata"
            playsInline
            muted
            className="size-full bg-black object-contain"
          />
        )}
      </div>
      <ReplayControls clock={clock} replay={replay} />
    </div>
  );
};
