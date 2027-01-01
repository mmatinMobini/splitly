import {
  useEffect,
  useState,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
} from 'react';
import { ChartPie, ChevronLeft, ChevronRight, Pause, Play, ShieldCheck, Sparkles } from 'lucide-react';
import { cn } from '../../lib/cn';

interface Slide {
  key: string;
  eyebrow: string;
  title: string;
  body: string;
  icon: typeof Sparkles;
  art: ReactNode;
}

const SLIDES: Slide[] = [
  {
    key: 'welcome',
    eyebrow: 'Welcome to Splitly',
    title: 'Split smarter, live brighter.',
    body: 'Track shared costs in one place and see exactly where every euro, dollar, or toman goes.',
    icon: Sparkles,
    art: (
      <div aria-hidden="true" className="relative h-24 w-32">
        <span
          className="orb-3d top-2 left-2 h-14 w-14"
          style={{ '--orb': 'var(--violet)' } as CSSProperties}
        />
        <span
          className="orb-3d top-10 left-14 h-9 w-9"
          style={
            {
              '--orb': 'var(--sky)',
              animationDelay: '-2.5s',
            } as CSSProperties
          }
        />
        <span
          className="orb-3d top-1 left-20 h-6 w-6"
          style={
            {
              '--orb': 'var(--amber)',
              animationDelay: '-4.5s',
            } as CSSProperties
          }
        />
      </div>
    ),
  },
  {
    key: 'insights',
    eyebrow: 'Live charts',
    title: 'Your group at a glance.',
    body: 'Donuts and balance bars turn raw expenses into answers you can read in seconds.',
    icon: ChartPie,
    art: (
      <div aria-hidden="true" className="flex items-center gap-4">
        <div
          className="flex h-20 w-20 items-center justify-center rounded-full shadow-card"
          style={{
            background:
              'conic-gradient(var(--chart-1) 0 42%, var(--chart-2) 42% 70%, var(--chart-3) 70% 88%, var(--chart-4) 88% 100%)',
          }}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface" />
        </div>
        <div className="flex h-16 items-end gap-1.5">
          {[38, 62, 46, 82].map((height, index) => (
            <span
              key={height}
              className="bar-rise w-3 rounded-full"
              style={{
                height: `${height}%`,
                background:
                  index % 2 === 0
                    ? 'linear-gradient(180deg, var(--violet), var(--accent))'
                    : 'linear-gradient(180deg, var(--sky), var(--mint))',
                animationDelay: `${index * 90}ms`,
              }}
            />
          ))}
        </div>
      </div>
    ),
  },
  {
    key: 'settle',
    eyebrow: 'Both sides confirm',
    title: 'Settle up with confidence.',
    body: 'Payments stay pending until the other person confirms, so every balance stays trustworthy.',
    icon: ShieldCheck,
    art: (
      <div aria-hidden="true" className="relative flex h-24 w-32 items-center justify-center">
        <span className="absolute top-3 left-6 flex h-12 w-12 items-center justify-center rounded-full bg-[#4338ca] text-sm font-bold text-white shadow-float">
          AM
        </span>
        <span className="absolute top-9 left-16 flex h-12 w-12 items-center justify-center rounded-full bg-[#0e7490] text-sm font-bold text-white shadow-float">
          SR
        </span>
        <span className="bg-accent-gradient absolute top-1 left-20 flex h-8 w-8 items-center justify-center rounded-full text-accent-ink shadow-glow">
          <ShieldCheck className="h-4 w-4" />
        </span>
      </div>
    ),
  },
];

const AUTOPLAY_MS = 6500;

export function HighlightsSlider() {
  const [active, setActive] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    if (reducedMotion || userPaused || interacting) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setActive((current) => (current + 1) % SLIDES.length);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [reducedMotion, userPaused, interacting]);

  function move(delta: number) {
    setActive((current) => (current + delta + SLIDES.length) % SLIDES.length);
  }

  function handleBlur(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setInteracting(false);
    }
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Splitly highlights"
      onPointerEnter={() => setInteracting(true)}
      onPointerLeave={() => setInteracting(false)}
      onFocusCapture={() => setInteracting(true)}
      onBlurCapture={handleBlur}
      className="mb-6 overflow-hidden rounded-3xl border border-line/80 bg-surface/85 shadow-card backdrop-blur-xl sm:mb-7"
    >
      <div className="overflow-hidden">
        <div
          className="flex transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateX(-${active * 100}%)` }}
        >
          {SLIDES.map((slide, index) => {
            const isActive = index === active;
            const Icon = slide.icon;
            return (
              <article
                key={slide.key}
                aria-roledescription="slide"
                aria-label={`${index + 1} of ${SLIDES.length}`}
                aria-hidden={!isActive}
                inert={!isActive ? true : undefined}
                className="flex min-w-full items-center gap-4 px-4 pt-4 pb-3 sm:px-6 sm:pt-5"
              >
                <span className="bg-accent-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-accent-ink shadow-glow sm:h-12 sm:w-12">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[0.64rem] font-bold tracking-[0.14em] text-accent uppercase">
                    {slide.eyebrow}
                  </p>
                  <p className="mt-1 font-display text-xl leading-tight text-ink sm:text-2xl">
                    {slide.title}
                  </p>
                  <p className="mt-1 line-clamp-2 max-w-xl text-xs leading-relaxed text-muted sm:text-sm">
                    {slide.body}
                  </p>
                </div>
                <div className="hidden shrink-0 sm:block">{slide.art}</div>
              </article>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-4 pb-3 sm:px-6">
        <div className="flex items-center gap-1.5">
          {SLIDES.map((slide, index) => {
            const isActive = index === active;
            return (
              <button
                key={slide.key}
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Show slide ${index + 1}: ${slide.eyebrow}`}
                aria-current={isActive ? 'true' : undefined}
                className="inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'block h-2.5 rounded-full transition-all duration-300',
                    isActive
                      ? 'bg-accent-gradient w-6'
                      : 'w-2.5 bg-muted/45 hover:bg-muted',
                  )}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          {!reducedMotion ? (
            <button
              type="button"
              onClick={() => setUserPaused((paused) => !paused)}
              aria-label={userPaused ? 'Play slideshow' : 'Pause slideshow'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {userPaused ? (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label="Previous slide"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            aria-label="Next slide"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
