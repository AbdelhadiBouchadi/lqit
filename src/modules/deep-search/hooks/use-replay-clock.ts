"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { ReplayRate } from "../constants";

const FALLBACK_TICK_MS = 250;

// the video drives the time when it loads; without it, a timer plays the journal alone at the same pace
export const useReplayClock = (duration: number) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const timeRef = useRef(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRateState] = useState<ReplayRate>(1);
  const [fallback, setFallback] = useState(false);

  const moveTo = useCallback(
    (seconds: number) => {
      const next = Math.min(duration, Math.max(0, seconds));
      timeRef.current = next;
      setTime(next);
      return next;
    },
    [duration],
  );

  useEffect(() => {
    if (!fallback || !playing) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const next = moveTo(timeRef.current + ((now - last) / 1000) * rate);
      last = now;
      if (next >= duration) setPlaying(false);
    }, FALLBACK_TICK_MS);
    return () => window.clearInterval(id);
  }, [fallback, playing, rate, duration, moveTo]);

  const toggle = useCallback(() => {
    const video = videoRef.current;
    if (fallback || !video || video.error) {
      if (!fallback) setFallback(true);
      if (!playing && timeRef.current >= duration) moveTo(0);
      setPlaying(!playing);
      return;
    }
    if (!video.paused) {
      video.pause();
      return;
    }
    if (timeRef.current >= duration) video.currentTime = moveTo(0);
    video.playbackRate = rate;
    // a browser that refuses to play the file still gets the journal; a pause before playback starts aborts the request, and stays a pause
    video.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFallback(true);
      setPlaying(true);
    });
  }, [duration, fallback, moveTo, playing, rate]);

  const seek = useCallback(
    (seconds: number) => {
      const next = moveTo(seconds);
      const video = videoRef.current;
      if (!fallback && video) video.currentTime = next;
    },
    [fallback, moveTo],
  );

  const setRate = useCallback((next: ReplayRate) => {
    setRateState(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  }, []);

  // a missing file can fail before hydration, when React isn't listening yet: the element keeps the error
  const attachVideo = useCallback((node: HTMLVideoElement | null) => {
    videoRef.current = node;
    if (node?.error) setFallback(true);
  }, []);

  // spread on the <video>: its own events keep the clock in step
  const videoProps = {
    ref: attachVideo,
    onTimeUpdate: () => {
      if (videoRef.current) moveTo(videoRef.current.currentTime);
    },
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onEnded: () => {
      moveTo(duration);
      setPlaying(false);
    },
    onError: () => setFallback(true),
  };

  return { time, playing, rate, fallback, ended: time >= duration, toggle, seek, setRate, videoProps };
};

export type ReplayClock = ReturnType<typeof useReplayClock>;
