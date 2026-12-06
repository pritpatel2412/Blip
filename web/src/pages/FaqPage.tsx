import React from 'react';
import { Download, ArrowRight } from 'lucide-react';
import { FAQ_ITEMS } from '../data/seo';
import { DIRECT_INSTALLER_URL } from '../data/companions';
import type { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';

interface FaqPageProps {
  onNavigate: (route: WebRoute) => void;
}

export const FaqPage: React.FC<FaqPageProps> = ({ onNavigate }) => {
  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 920 }}>
        <nav aria-label="Breadcrumb" className="breadcrumb-nav">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="framer-link"
          >
            Overview
          </a>
          <span aria-hidden="true">/</span>
          <span style={{ color: 'var(--ink)' }}>FAQ</span>
        </nav>

        <header className="hero-stagger-1" style={{ marginBottom: 32 }}>
          <div className="caption-text" style={{ color: 'var(--accent-blue)', marginBottom: 10 }}>
            ANSWERS &amp; TECHNICAL DOCUMENTATION
          </div>
          <h1 className="display-xl" style={{ marginBottom: 14 }}>
            Frequently asked questions about Blip.
          </h1>
          <p className="body-text" style={{ fontSize: 16, color: 'rgba(255,255,255,0.8)', maxWidth: 740 }}>
            Direct answers covering RAM-only local OCR, offline functionality, API keys, Windows 11 system usage,
            SmartScreen, and how Blip differs from cloud time trackers and employee surveillance tools.
          </p>
        </header>

        <section aria-label="Questions and direct answers" className="hero-stagger-2" style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 28 }}>
          {FAQ_ITEMS.map((item, idx) => (
            <ScrollReveal key={item.id} delayMs={idx < 4 ? 0 : (idx % 4) * 40}>
              <article id={item.id} className="framer-card framer-card-hover">
                <h2 className="headline-sm" style={{ marginBottom: 10 }}>
                  {item.question}
                </h2>
                <p className="body-text" style={{ fontSize: 15, color: 'var(--ink)', marginBottom: 8 }}>
                  {item.directAnswer}
                </p>
                <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
                  {item.details}
                </p>
              </article>
            </ScrollReveal>
          ))}
        </section>

        <ScrollReveal>
          <section className="framer-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <div>
              <h2 className="headline-sm" style={{ marginBottom: 4 }}>
                Want technical proof or side-by-side comparisons?
              </h2>
              <p className="caption-text">Explore our redaction architecture or compare Blip with RescueTime and ActivityWatch.</p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" onClick={() => onNavigate('/how-it-works')} className="btn-secondary">
                How It Works <ArrowRight size={14} />
              </button>
              <a href={DIRECT_INSTALLER_URL} className="btn-primary">
                <Download size={15} /> Download Windows 11
              </a>
            </div>
          </section>
        </ScrollReveal>
      </div>
    </main>
  );
};
