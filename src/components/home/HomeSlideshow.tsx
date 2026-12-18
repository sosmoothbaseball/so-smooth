"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const INTERVAL_MS = 6000;

export default function HomeSlideshow({ srcs }: { srcs: string[] }) {
  const [current, setCurrent] = useState(0);
  const [under, setUnder] = useState(0);
  const indexRef = useRef(0);

  useEffect(() => {
    if (srcs.length < 2) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;
    const timer = window.setInterval(() => {
      const next = (indexRef.current + 1) % srcs.length;
      setUnder(indexRef.current);
      indexRef.current = next;
      setCurrent(next);
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [srcs]);

  return (
    <div className="isolate relative h-[32rem] w-full overflow-hidden bg-neutral-900 sm:h-[40rem]" aria-hidden>
      {srcs.map((src, position) => {
        const active = position === current;
        const holding = position === under;
        return (
          <div
            key={src}
            className={cn(
              "absolute inset-0 transition-opacity duration-1000",
              active ? "z-10 opacity-100" : holding ? "z-0 opacity-100" : "z-0 opacity-0",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover blur-3xl" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="absolute inset-0 h-full w-full object-contain object-center" />
          </div>
        );
      })}
      <div className="absolute inset-0 z-20 bg-bone/35" />
    </div>
  );
}
