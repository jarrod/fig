// The home page: every design as a card, at fixed settings. A card animates
// while it is hovered or focused. Each design's own page has the full controls.
import { useEffect, useState } from 'react';
import { DicesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GenCard } from '@/components/GenCard';
import { Hero } from '@/components/Hero';
import { KindPicker } from '@/components/KindPicker';
import { DESIGNS } from '@/designs/index.js';
import { Link } from '@/lib/router';

// The gallery's fixed settings. Field designs fill the card edge to edge;
// the others ignore the frame.
const DETAIL = 5;
const FRAME = 'fill';

const randomSeed = () => 1 + Math.floor(Math.random() * 9998);

// Lives outside the component so the seeds survive visits to design pages.
let saved = Object.fromEntries(DESIGNS.map((d) => [d.id, randomSeed()]));

// The gallery can show one kind of design at a time. Like the seeds, the
// choice survives visits to design pages.
const KINDS = [
  ['all', 'All'],
  ['shape', 'Shapes'],
  ['orbit', 'Orbits'],
  ['particle', 'Particles'],
  ['solid', 'Solids'],
  ['line', 'Lines'],
];
const KIND_COUNTS = {
  all: DESIGNS.length,
  ...Object.fromEntries(KINDS.slice(1).map(([id]) => [id, DESIGNS.filter((d) => d.kind === id).length])),
};
let savedKind = 'all';

// Links carry the seed, and the frame for field designs, over to the design page.
const hrefFor = (design, seed) => `?d=${design.id}&seed=${seed}&detail=${DETAIL}${design.framed ? `&frame=${FRAME}` : ''}`;


export default function Gallery() {
  const [seeds, setSeeds] = useState(saved);
  const [kind, setKind] = useState(savedKind);
  const chooseKind = (next) => {
    if (!next) return;
    savedKind = next;
    setKind(next);
  };
  const shown = DESIGNS.filter((d) => kind === 'all' || d.kind === kind);
  const reshuffle = (id) =>
    setSeeds((prev) => {
      let seed = randomSeed();
      while (seed === prev[id]) seed = randomSeed();
      return (saved = { ...prev, [id]: seed });
    });
  const reshuffleVisible = () =>
    setSeeds((prev) => {
      const next = { ...prev };
      for (const d of shown) {
        let seed = randomSeed();
        while (seed === prev[d.id]) seed = randomSeed();
        next[d.id] = seed;
      }
      return (saved = next);
    });

  useEffect(() => {
    document.title = 'Fig';
  }, []);

  return (
    <>
      <Hero />

      {/* The heading is for screen readers only. */}
      <header className="mt-8 mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="sr-only">The collection</h2>
        <KindPicker kinds={KINDS} value={kind} counts={KIND_COUNTS} onChange={chooseKind} />
        <button
          type="button"
          onClick={reshuffleVisible}
          aria-label="Shuffle seeds for shown designs"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 font-mono text-xs text-muted-foreground transition hover:border-white/20 hover:bg-white/[0.05] hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
        >
          <DicesIcon className="size-3.5" aria-hidden="true" />
          Shuffle
        </button>
      </header>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
        {shown.map((design) => {
          const seed = seeds[design.id];
          // Figure numbers are each design's place in the whole collection.
          const i = DESIGNS.indexOf(design);
          // The button sits beside the link rather than inside it, since a
          // link can't contain another control.
          return (
            <div key={design.id} className="group relative [--gen-card-title-gap:30px]">
              <Link
                href={hrefFor(design, seed)}
                aria-label={`Open ${design.id}, seed ${seed}`}
                className="block h-full rounded-xl outline-none transition hover:brightness-125 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <GenCard form={design.id} seed={seed} detail={DETAIL} fig={`0.${i + 1}`} frame={FRAME} animate="hover" />
              </Link>
              <Button
                variant="outline"
                size="icon-xs"
                aria-label={`New seed for ${design.id}`}
                title="New seed"
                onClick={() => reshuffle(design.id)}
                className="absolute right-3.5 bottom-3.5 z-10 border-[#26292b] bg-[#0e1011]/85 text-[#858a8f] opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-[#1a1d1f] hover:text-[#d7dade] focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <DicesIcon />
              </Button>
            </div>
          );
        })}
      </div>
    </>
  );
}
