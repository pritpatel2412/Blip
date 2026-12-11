import React, { useEffect, useRef, useState } from 'react';

export type ScrollRevealVariant = 'up' | 'slide-right' | 'scale';

interface ScrollRevealProps {
  children: React.ReactNode;
  delayMs?: number;
  variant?: ScrollRevealVariant;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * SSR-safe IntersectionObserver scroll reveal: renders visible in static HTML for SEO,
 * then reveals below-the-fold elements with crisp Framer spring choreography on scroll.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  delayMs = 0,
  variant = 'up',
  className = '',
  style
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'idle' | 'hidden' | 'visible'>('idle');

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setState('visible');
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.94) {
      setState('visible');
      return;
    }

    setState('hidden');
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setState('visible');
            obs.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -36px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const variantClass = variant !== 'up' ? `scroll-reveal--${variant}` : '';

  return (
    <div
      ref={ref}
      className={`scroll-reveal ${variantClass} ${state === 'hidden' ? 'is-pending' : 'is-visible'} ${className}`.trim()}
      style={{ transitionDelay: state === 'visible' ? `${delayMs}ms` : '0ms', ...style }}
    >
      {children}
    </div>
  );
};
