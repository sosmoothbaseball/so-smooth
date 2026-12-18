"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const INTERVAL_MS = 6000;
const MOVE_MS = 700;

export default function HomeSlideshow({ srcs }: { srcs: string[] }) {
  const [current, setCurrent] = useState(0);
  const [under, setUnder] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [reduce, setReduce] = useState(false);
  const indexRef = useRef(0);
  const srcsRef = useRef(srcs);
  const timer = useRef<number | null>(null);
  const lock = useRef(false);
  srcsRef.current = srcs;

  function clearTimer() {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
  }

  function arm() {
    clearTimer();
    if (srcsRef.current.length < 2) return;
    timer.current = window.setTimeout(() => step(1), INTERVAL_MS);
  }

  function step(dir: 1 | -1) {
    const count = srcsRef.current.length;
    if (count < 2 || lock.current) return;
    lock.current = true;
    window.setTimeout(() => {
      lock.current = false;
    }, MOVE_MS);
    const next = (indexRef.current + dir + count) % count;
    setDirection(dir);
    setUnder(indexRef.current);
    indexRef.current = next;
    setCurrent(next);
    arm();
  }

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(media.matches);
    arm();
    return clearTimer;
    // The timer only needs to start once per photo list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [srcs]);

  return (
    <div className="isolate relative h-[32rem] w-full overflow-hidden bg-neutral-900 sm:h-[40rem]">
      {srcs.map((src, position) => {
        const active = position === current;
        const holding = position === under;
        return (
          <div
            key={src}
            aria-hidden
            className={cn(
              "absolute inset-0",
              active ? "z-10 opacity-100" : holding ? "z-0 opacity-100" : "pointer-events-none z-0 opacity-0",
              reduce && "transition-opacity duration-700",
            )}
            style={
              active && !reduce
                ? {
                    animation: `${direction === 1 ? "home-slide-next" : "home-slide-prev"} ${MOVE_MS}ms cubic-bezier(0.22, 1, 0.36, 1) both`,
                  }
                : undefined
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover blur-3xl" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="absolute inset-0 h-full w-full object-contain object-center" />
          </div>
        );
      })}
      <div className="pointer-events-none absolute inset-0 z-20 bg-bone/35" />
      {srcs.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={() => step(-1)}
            className="absolute left-3 top-1/2 z-30 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/75 text-ink/70 shadow-sm backdrop-blur-sm transition hover:bg-white hover:text-ink sm:left-5"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next photo"
            onClick={() => step(1)}
            className="absolute right-3 top-1/2 z-30 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/75 text-ink/70 shadow-sm backdrop-blur-sm transition hover:bg-white hover:text-ink sm:right-5"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  );
}
