// The home page's hero: the rotating headline and copy on the left of a dark,
// softly lit stage, paired with a slowly moving magenta drawing on the right
// that cross-fades gently to match each word.
import { useEffect, useRef, useState } from 'react';
import { SiteBar } from '@/components/SiteBar';
import { Link } from '@/lib/router';
import { DESIGN, DESIGNS } from '@/designs/index.js';
import { drawingBounds, exportAnimatedSvg, exportSvg } from '@/core/render.js';

const STYLE = { line: '#d317b1', background: '#111316', transparent: true, width: 1.05 };
const HERO_FRAME = { width: 320, height: 270, radius: 0, borderWidth: 0, fill: false };
const HOLD_MS = 5600;
const FADE_MS = 1100;

const FEATURED = [
  { word: 'Algorithms', form: 'apollonianflow', seed: 77, detail: 6, speed: 1.0 },
  { word: 'Orbits', form: 'lensing', seed: 77, detail: 6, speed: 1.1 },
  { word: 'Particles', form: 'galaxy', seed: 2170, detail: 5, speed: 1.2 },
  { word: 'Geometry', form: 'hopf', seed: 77, detail: 4, speed: 1.2 },
  { word: 'Physics', form: 'harmonics3d', seed: 42, detail: 6, speed: 1.1 },
];

const reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const svgCache = new Map();
function buildSlideSvg(item) {
  const key = `${item.form}:${item.seed}:${item.detail}:${item.speed}:${reducedMotion ? 1 : 0}`;
  if (svgCache.has(key)) return svgCache.get(key);
  const design = DESIGN[item.form];
  const view = drawingBounds(design, item.seed, item.detail, true, HERO_FRAME);
  const svg = (
    reducedMotion
      ? exportSvg(design, item.seed, item.detail, STYLE, HERO_FRAME)
      : exportAnimatedSvg(design, item.seed, item.detail, STYLE, { speed: item.speed, frame: HERO_FRAME }).svg
  )
    .replace(/viewBox="[^"]*"/, `viewBox="${view.join(' ')}"`)
    .replace('<svg ', '<svg preserveAspectRatio="xMidYMid meet" ');
  svgCache.set(key, svg);
  return svg;
}

const SLIDES = FEATURED.map((item) => {
  const design = DESIGN[item.form];
  const fig = `0.${DESIGNS.indexOf(design) + 1}`;
  return {
    ...item,
    fig,
    href: `?d=${item.form}&seed=${item.seed}&detail=${item.detail}`,
  };
});

// Build the first slide immediately so initial paint has zero blank frame.
buildSlideSvg(SLIDES[0]);

export function Hero() {
  const [active, setActive] = useState(0);
  const [prev, setPrev] = useState(-1);
  const [readyCount, setReadyCount] = useState(1);
  const [inView, setInView] = useState(true);
  const [paused, setPaused] = useState(false);
  const stageRef = useRef(null);
  const svgRefs = useRef([]);

  // Hydrate the remaining 4 high-detail hero SVGs gently after first paint.
  useEffect(() => {
    if (readyCount >= SLIDES.length) return;
    const id = setTimeout(() => {
      buildSlideSvg(SLIDES[readyCount]);
      setReadyCount((c) => c + 1);
    }, 80);
    return () => clearTimeout(id);
  }, [readyCount]);

  const select = (next) => {
    buildSlideSvg(SLIDES[next]);
    if (next >= readyCount) setReadyCount(SLIDES.length);
    setActive((curr) => {
      if (curr === next) return curr;
      setPrev(curr);
      return next;
    });
  };

  // Track whether the hero is visible on screen so off-screen animations cost nothing.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const seen = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  // Gentle cycling between featured words and drawings; pauses on hover or off-screen.
  useEffect(() => {
    if (reducedMotion || !inView || paused) return;
    const id = setTimeout(() => {
      setActive((curr) => {
        setPrev(curr);
        return (curr + 1) % SLIDES.length;
      });
    }, HOLD_MS);
    return () => clearTimeout(id);
  }, [active, inView, paused]);

  // Keep the active SVG animating while visible, and let the outgoing SVG keep
  // moving during its fade-out before pausing so it never freezes mid-dissolve.
  useEffect(() => {
    const timers = [];
    svgRefs.current.forEach((host, i) => {
      const svg = host?.querySelector('svg');
      if (!svg?.pauseAnimations) return;
      if (!inView) {
        svg.pauseAnimations();
      } else if (i === active) {
        svg.unpauseAnimations();
      } else {
        timers.push(setTimeout(() => svg.pauseAnimations(), FADE_MS + 60));
      }
    });
    return () => timers.forEach(clearTimeout);
  }, [active, inView]);

  const current = SLIDES[active];

  return (
    <section
      ref={stageRef}
      aria-labelledby="hero-title"
      className="relative isolate left-1/2 -mt-6 w-screen -translate-x-1/2 overflow-hidden bg-[#111316] text-white"
    >
      {/* The stage's lighting: a soft spotlight from above. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10"
        style={{ background: 'radial-gradient(ellipse 70% 60% at 50% -5%, rgba(255,255,255,0.07), transparent 70%)' }}
      />

      {/* Text on the left, the drawing on the right; stacked on phones. */}
      <SiteBar className="relative mx-auto max-w-6xl px-4 pt-2" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-x-12 gap-y-6 px-4 pt-4 pb-12 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:pt-0 md:pb-16">
        <div>
          <h1
            id="hero-title"
            aria-label="Algorithms, in motion."
            className="hero-rise text-[clamp(2.75rem,6vw,5rem)] leading-[0.98] font-semibold tracking-[-0.045em] [--d:80ms]"
          >
            {/* Overlapping stacked words: zero layout shift, gentle blur-dissolve. */}
            <span aria-hidden="true" className="inline-grid align-bottom">
              {SLIDES.map((slide, i) => {
                const isActive = i === active;
                const isLeaving = i === prev && i !== active;
                return (
                  <span
                    key={slide.word}
                    className={`col-start-1 row-start-1 will-change-[translate,opacity,filter] ${
                      isActive
                        ? 'translate-y-0 opacity-100 blur-0 transition-[translate,opacity,filter] duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
                        : isLeaving
                          ? 'pointer-events-none -translate-y-2 opacity-0 blur-[5px] transition-[translate,opacity,filter] duration-[850ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
                          : 'pointer-events-none translate-y-2 opacity-0 blur-[5px] transition-none'
                    }`}
                  >
                    {slide.word}
                    <span className="text-brand">,</span>
                  </span>
                );
              })}
            </span>
            <span className="block bg-gradient-to-b from-white/70 to-white/25 bg-clip-text text-transparent">
              in motion.
            </span>
          </h1>
          <p className="hero-rise mt-5 max-w-[42ch] text-base leading-relaxed text-pretty text-white/55 [--d:160ms] md:text-lg">
            Orbits, particles, surfaces, linkages and fields, each grown from a seed. Find one you love and take it home
            as a single SVG that moves on its own.
          </p>
        </div>

        {/* Stacked drawings that cross-dissolve gently to match the active word. */}
        <figure
          className="hero-rise w-full max-w-[390px] justify-self-center [--d:240ms] md:justify-self-end"
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <Link
            href={current.href}
            aria-label={`Open ${current.word} featured drawing (Fig ${current.fig}, seed ${current.seed})`}
            className="grid aspect-[320/270] w-full rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
          >
            {SLIDES.map((slide, i) => {
              const isActive = i === active;
              const html = i < readyCount || isActive ? buildSlideSvg(slide) : '';
              return (
                <div
                  key={slide.form}
                  ref={(el) => {
                    svgRefs.current[i] = el;
                  }}
                  aria-hidden="true"
                  className={`col-start-1 row-start-1 size-full transition-[opacity,scale,filter] duration-[1100ms] ease-[cubic-bezier(0.22,1,0.36,1)] [&_circle]:[vector-effect:non-scaling-stroke] [&_path]:[vector-effect:non-scaling-stroke] [&_svg]:size-full ${
                    isActive ? 'scale-100 opacity-100 blur-0' : 'pointer-events-none scale-[0.97] opacity-0 blur-[3px]'
                  }`}
                  dangerouslySetInnerHTML={html ? { __html: html } : undefined}
                />
              );
            })}
          </Link>

          <figcaption className="mt-4 flex items-center justify-between gap-4 font-mono text-[11px] text-white/40">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Featured hero figures">
              {SLIDES.map((slide, i) => {
                const isActive = i === active;
                return (
                  <button
                    key={slide.word}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`${slide.word} (Fig ${slide.fig})`}
                    title={slide.word}
                    onClick={() => select(i)}
                    className="group flex h-4 cursor-pointer items-center px-0.5 outline-none focus-visible:ring-1 focus-visible:ring-brand"
                  >
                    <span
                      className={`block h-1 rounded-full transition-all duration-500 ease-out ${
                        isActive ? 'w-4 bg-brand/85' : 'w-1.5 bg-white/20 group-hover:bg-white/45'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3 tabular-nums">
              <span className="text-brand/80">Fig {current.fig}</span>
              <span>Seed {current.seed}</span>
            </div>
          </figcaption>
        </figure>
      </div>

      {/* In the dark theme the stage fades into the page below. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-24 bg-gradient-to-b from-transparent to-background dark:block"
      />
    </section>
  );
}
