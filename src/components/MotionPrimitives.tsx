import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  computeTiltTransform,
  easeOutCubic,
  getNextGuideSection,
  GuideSectionTarget,
  NextGuideTarget,
} from '../utils/motionHelpers';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smoothly rolls a numeric value using requestAnimationFrame + cubic ease-out.
 * Respects prefers-reduced-motion and renders exact final value immediately if reduced.
 */
export const AnimatedNumber: React.FC<{
  value: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  formatLocale?: boolean;
  className?: string;
}> = ({
  value,
  durationMs = 420,
  prefix = '',
  suffix = '',
  formatLocale = false,
  className = '',
}) => {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    prevRef.current = value;

    if (startVal === value || prefersReducedMotion() || durationMs <= 0) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = easeOutCubic(progress);
      const current = Math.round(startVal + (value - startVal) * eased);
      setDisplay(current);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  const formatted = formatLocale ? display.toLocaleString('en-IN') : String(display);
  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

/**
 * Pointer-reactive subtle 3D tilt container with a soft cursor-following highlight sheen.
 * GPU-composited (transform + opacity only) and automatically disabled for reduced motion.
 */
export const InteractiveTiltCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  maxDeg?: number;
  glowColor?: string;
  as?: 'div' | 'button';
  type?: 'button' | 'submit' | 'reset';
  onClick?: () => void;
}> = ({
  children,
  className = '',
  maxDeg = 4.5,
  glowColor = 'rgba(255, 165, 52, 0.16)',
  as = 'div',
  type = 'button',
  onClick,
}) => {
  const ref = useRef<HTMLElement>(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, glowX: 50, glowY: 50 });
  const [hovering, setHovering] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (prefersReducedMotion()) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setTilt(computeTiltTransform(e.clientX, e.clientY, rect, maxDeg));
    if (!hovering) setHovering(true);
  };

  const handleMouseLeave = () => {
    setHovering(false);
    setTilt({ rotateX: 0, rotateY: 0, glowX: 50, glowY: 50 });
  };

  const style: React.CSSProperties = {
    transform: hovering
      ? `perspective(900px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) translateY(-3px)`
      : 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)',
    transition: hovering
      ? 'transform 110ms cubic-bezier(0.16, 1, 0.3, 1)'
      : 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)',
    willChange: 'transform',
  };

  const glowOverlay = (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] transition-opacity duration-300"
      style={{
        opacity: hovering ? 1 : 0,
        background: `radial-gradient(360px circle at ${tilt.glowX}% ${tilt.glowY}%, ${glowColor}, transparent 68%)`,
      }}
    />
  );

  if (as === 'button') {
    return (
      <button
        ref={ref as React.RefObject<HTMLButtonElement>}
        type={type}
        onClick={onClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={style}
        className={`relative ${className}`}
      >
        {glowOverlay}
        {children}
      </button>
    );
  }

  return (
    <div
      ref={ref as React.RefObject<HTMLDivElement>}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={style}
      className={`relative ${className}`}
    >
      {glowOverlay}
      {children}
    </div>
  );
};

/**
 * Lightweight IntersectionObserver scroll-reveal wrapper.
 * Immediately reveals content already in view or when prefers-reduced-motion is set.
 */
export const ScrollReveal: React.FC<{
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}> = ({ children, className = '', delayMs = 0 }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setVisible(true);
      return;
    }

    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    // Reveal immediately if already within initial viewport fold
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`scroll-reveal ${visible ? 'is-visible' : ''} ${className}`}
      style={{ transitionDelay: `${delayMs}ms` }}
    >
      {children}
    </div>
  );
};

const CONFETTI_PIECES = [
  { x: -46, y: -38, rot: -35, color: '#FF7A00', delay: 0 },
  { x: -24, y: -52, rot: 25, color: '#059669', delay: 30 },
  { x: 0, y: -58, rot: 12, color: '#1D4ED8', delay: 15 },
  { x: 26, y: -50, rot: -20, color: '#D97706', delay: 45 },
  { x: 48, y: -36, rot: 40, color: '#0D9488', delay: 20 },
  { x: -38, y: -16, rot: -55, color: '#059669', delay: 55 },
  { x: 38, y: -14, rot: 50, color: '#FF7A00', delay: 35 },
  { x: -12, y: -44, rot: 18, color: '#FF9933', delay: 60 },
  { x: 14, y: -42, rot: -28, color: '#138808', delay: 25 },
];

/**
 * Tasteful tricolor celebratory micro-burst triggered when a citizen hits 100% readiness.
 */
export const ConfettiBurst: React.FC<{ triggerKey: number }> = ({ triggerKey }) => {
  if (triggerKey <= 0) return null;

  return (
    <span
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible flex items-center justify-center z-30"
    >
      {CONFETTI_PIECES.map((piece, idx) => (
        <span
          key={idx}
          className="confetti-spark absolute w-2 h-2 rounded-xs"
          style={
            {
              backgroundColor: piece.color,
              '--tx': `${piece.x}px`,
              '--ty': `${piece.y}px`,
              '--rot': `${piece.rot}deg`,
              animationDelay: `${piece.delay}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
};

/**
 * Silky top-of-viewport luminous sweep ribbon that glides across on view switches.
 */
export const PageTransitionSweep: React.FC<{ transitionKey: string }> = ({
  transitionKey,
}) => {
  return (
    <div
      key={transitionKey}
      aria-hidden="true"
      className="fixed top-[152px] left-0 right-0 h-[3px] z-[55] pointer-events-none overflow-hidden no-print"
    >
      <div className="h-full w-full animate-page-sweep bg-gradient-to-r from-transparent via-saffron-accent via-50% to-emerald-active" />
    </div>
  );
};

/**
 * Architectural Hero Guiding Arrow — cascading double-chevron SVG beacon that invites
 * citizens to glide straight down to their personalized 3-step roadmap.
 */
export const HeroGuidingArrow: React.FC<{
  label: string;
  onClick: () => void;
}> = ({ label, onClick }) => {
  return (
    <div className="mt-8 pt-4 border-t border-white/10 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="group inline-flex items-center gap-3 px-4 py-2 rounded-full bg-white/10 hover:bg-white/18 border border-white/25 text-white/95 hover:text-white text-xs font-semibold tracking-wide transition-all duration-300 hover:-translate-y-0.5 active:scale-95 backdrop-blur-sm shadow-lg"
      >
        <span>{label}</span>
        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#FF9933]/25 border border-[#FFB047]/65 text-[#FFD28E] group-hover:bg-saffron-accent group-hover:border-saffron-accent group-hover:text-white transition-colors">
          <svg
            width="14"
            height="16"
            viewBox="0 0 14 16"
            fill="none"
            aria-hidden="true"
            className="overflow-visible"
          >
            <path
              d="M2.5 3.5L7 8L11.5 3.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-arrow-cascade-1"
            />
            <path
              d="M2.5 8.5L7 13L11.5 8.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-arrow-cascade-2"
            />
          </svg>
        </span>
      </button>
    </div>
  );
};

/**
 * Animated horizontal guiding connector arrow placed between sequential step cards on desktop.
 */
export const StepFlowArrow: React.FC<{
  tone?: 'saffron' | 'emerald';
}> = ({ tone = 'saffron' }) => {
  const stroke = tone === 'emerald' ? '#059669' : '#FF7A00';
  return (
    <div
      aria-hidden="true"
      className="hidden md:flex items-center justify-center pointer-events-none select-none shrink-0"
    >
      <svg width="36" height="24" viewBox="0 0 36 24" fill="none">
        <path
          d="M2 12H27"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="4 4"
          className="animate-route-dash opacity-80"
        />
        <g className="animate-arrow-glide">
          <path
            d="M22 6L29 12L22 18"
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
};

/**
 * Contextual Floating Guiding Arrow (bottom-left on desktop) that tracks the citizen's
 * scroll position across the Home Hub and lets them smoothly advance to the next section
 * with one click (or return to top once at the bottom).
 */
export const FloatingGuideArrow: React.FC<{
  sections: ReadonlyArray<{ id: string; label: string }>;
}> = ({ sections }) => {
  const [target, setTarget] = useState<NextGuideTarget>({
    id: sections[0]?.id ?? 'top',
    label: sections[0]?.label ?? 'Next Step',
    direction: 'down',
  });

  useEffect(() => {
    const compute = () => {
      const measured: GuideSectionTarget[] = sections
        .map((s) => {
          const el = document.getElementById(s.id);
          if (!el) return null;
          const top = el.getBoundingClientRect().top + window.scrollY;
          return { id: s.id, label: s.label, top };
        })
        .filter((x): x is GuideSectionTarget => x !== null);

      setTarget(getNextGuideSection(window.scrollY, measured, 160));
    };

    compute();
    window.addEventListener('scroll', compute, { passive: true });
    window.addEventListener('resize', compute, { passive: true });
    return () => {
      window.removeEventListener('scroll', compute);
      window.removeEventListener('resize', compute);
    };
  }, [sections]);

  const handleClick = () => {
    if (target.direction === 'up' || target.id === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(target.id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const buttonNode = (
    <button
      type="button"
      onClick={handleClick}
      aria-label={
        target.direction === 'up'
          ? 'Scroll back to top'
          : `Guide to next section: ${target.label}`
      }
      className="hidden md:inline-flex fixed bottom-5 left-5 z-[55] no-print group items-center gap-2.5 pl-3.5 pr-2.5 py-2 rounded-full bg-surface-card/95 backdrop-blur-md border border-border-subtle hover:border-saffron-accent/65 shadow-lg hover:shadow-xl text-primary transition-all duration-300 hover:-translate-y-0.5 active:scale-95 cursor-pointer"
    >
      <div className="text-left leading-tight">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
          {target.direction === 'up' ? 'Journey Complete' : 'Guided Next Step'}
        </span>
        <span className="block text-xs font-bold text-primary whitespace-nowrap">
          {target.label}
        </span>
      </div>
      <span
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
          target.direction === 'up'
            ? 'bg-emerald-subtle text-emerald-active group-hover:bg-emerald-active group-hover:text-white'
            : 'bg-saffron-subtle text-secondary group-hover:bg-saffron-accent group-hover:text-white'
        }`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          aria-hidden="true"
          className={`transition-transform duration-300 ${
            target.direction === 'up'
              ? 'rotate-180 group-hover:-translate-y-0.5'
              : 'animate-guide-float'
          }`}
        >
          <path
            d="M7 2.25V11.25M7 11.25L3.25 7.5M7 11.25L10.75 7.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(buttonNode, document.body);
};

