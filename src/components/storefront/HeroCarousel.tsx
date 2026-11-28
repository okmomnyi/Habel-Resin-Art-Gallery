"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { GalleryIcon } from "@/components/GalleryIcon";

export type HeroSlide = {
  title: string; label: string; description: string; href: string; action: string;
  image: string; alt: string; credit: string;
};

export function HeroCarousel({ slides }: { slides: readonly [HeroSlide, ...HeroSlide[]] }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovering, setHovering] = useState(false);
  const slide = slides[active];
  const lastWordStart = slide.title.lastIndexOf(" ") + 1;
  const count = slides.length;

  useEffect(() => {
    if (!playing || hovering || count < 2) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number | undefined;
    function sync() {
      window.clearInterval(timer);
      if (!motion.matches && !document.hidden) {
        timer = window.setInterval(() => setActive(index => (index + 1) % count), 7000);
      }
    }
    sync();
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [count, playing, hovering]);

  function choose(index: number) {
    setPlaying(false);
    setActive((index + count) % count);
  }
  return <section aria-label="Studio highlights" aria-roledescription="carousel" className="studio-hero"
    onPointerEnter={e => { if (e.pointerType === "mouse") setHovering(true); }} onPointerLeave={() => setHovering(false)}
    onFocusCapture={e => { if (e.target.matches(":focus-visible")) setPlaying(false); }}>
    <div className="hero-photos">
      {slides.map((item, index) => <Image key={item.image} src={item.image} alt={index === active ? item.alt : ""} aria-hidden={index !== active}
        fill unoptimized loading={index === 0 ? "eager" : "lazy"} fetchPriority={index === 0 ? "high" : "auto"} sizes="100vw"
        className={`object-cover transition-opacity duration-700 ${active === index ? "opacity-100" : "opacity-0"}`}/>)}
    </div>
    <div aria-hidden="true" className="hero-wash"/>
    <div className="hero-inner">
      <div aria-live={playing ? "off" : "polite"} aria-atomic="true">
        <p className="gallery-kicker">{slide.label}</p>
        <h1 className="mt-4 min-h-[3lh] max-w-[10ch] font-serif text-[clamp(2.65rem,4.6vw,4.4rem)] leading-[1.02] font-semibold tracking-tight">{slide.title.slice(0, lastWordStart)}<em className="text-gallery-green">{slide.title.slice(lastWordStart)}</em></h1>
        <p className="mt-4 min-h-[3lh] max-w-[35ch] text-base leading-relaxed text-gallery-copy">{slide.description}</p>
        <Link href={slide.href} className="mt-5 inline-flex min-h-12 items-center gap-3 bg-masthead px-5 font-semibold text-white hover:underline">{slide.action}<span aria-hidden="true">→</span></Link>
      </div>
      <div role="group" aria-label="Carousel controls" className="mt-3 flex items-center gap-1">
        {slides.map((item, index) => <button type="button" key={item.href} onClick={() => choose(index)}
          aria-label={`Show slide ${index + 1}: ${item.title}`} aria-current={index === active ? "true" : undefined}
          className="group grid h-11 min-w-8 cursor-pointer place-items-center rounded-full px-1">
          <span aria-hidden="true" className={`h-1.5 rounded-full transition-[width] ${active === index ? "w-7 bg-charcoal" : "w-2 bg-gallery-secondary/65 group-hover:bg-charcoal"}`}/>
        </button>)}
        <button type="button" aria-label={playing ? "Pause slide rotation" : "Play slide rotation"} onClick={() => setPlaying(value => !value)}
          className="hero-control ml-1 motion-reduce:hidden"><GalleryIcon name={playing ? "pause" : "play"} className="size-4"/></button>
        <button type="button" aria-label="Previous slide" onClick={() => choose(active - 1)} className="hero-control ml-auto md:absolute md:top-1/2 md:left-4 md:-translate-y-1/2"><GalleryIcon name="previous"/></button>
        <button type="button" aria-label="Next slide" onClick={() => choose(active + 1)} className="hero-control md:absolute md:top-1/2 md:right-4 md:-translate-y-1/2"><GalleryIcon name="next"/></button>
      </div>
    </div>
    <p className="relative mx-5 mb-4 w-fit rounded bg-masthead px-2.5 py-1 text-[0.8125rem] leading-5 text-white md:absolute md:right-4 md:bottom-3 md:m-0">Illustrative photo · {slide.credit} / Pexels</p>
  </section>;
}
