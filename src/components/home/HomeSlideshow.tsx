"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const INTERVAL_MS = 6000;

export default function HomeSlideshow({ srcs }: { srcs: string[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (srcs.length < 2) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % srcs.length);
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [srcs]);

  return (
    <div className="absolute inset-0" aria-hidden>
      {srcs.map((src, position) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt=""
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-1000",
            position === index ? "opacity-100" : "opacity-0",
          )}
        />
      ))}
      <div className="absolute inset-0 bg-bone/50" />
    </div>
  );
}
