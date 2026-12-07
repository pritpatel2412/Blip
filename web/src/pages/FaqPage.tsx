import React from 'react';
import { Download, ArrowRight } from 'lucide-react';
import { FAQ_ITEMS, DISAMBIGUATION_STATEMENT } from '../data/seo';
import { APP_VERSION, DIRECT_INSTALLER_URL } from '../data/companions';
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

        <header className="framer-spotlight-orange spotlight-lift hero-stagger-1" style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9, marginBottom: 8 }}>
            DIRECT ANSWERS &amp; TECHNICAL REFERENCE
          </div>
          <h1 className="display-xl" style={{ marginBottom: 12 }}>
            MeetBlip (Blip Desktop) Frequently Asked Questions.
          </h1>
          <p className="body-text" style={{ maxWidth: 700, color: 'rgba(255,255,255,0.9)', marginBottom: 22 }}>
            Direct, verifiable answers covering entity disambiguation, RAM-only Windows WinRT and Tesseract OCR, zero
            disk screenshots, focus sprints, 10 pixel companions, optional Groq/Gemini keys, and MIT source access.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <a href={DIRECT_INSTALLER_URL} className="btn-primary">
              <Download size={16} /> Download MeetBlip v{APP_VERSION}
            </a>
            <button type="button" onClick={() => onNavigate('/architecture')} className="btn-translucent">
              Inspect Architecture <ArrowRight size={14} />
            </button>
          </div>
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
          <section className="framer-card" style={{ marginBottom: 20 }}>
            <h2 className="headline-sm" style={{ marginBottom: 8 }}>
              Brand Disambiguation Summary
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
              {DISAMBIGUATION_STATEMENT}
            </p>
          </section>
        </ScrollReveal>

        <ScrollReveal>
          <section className="framer-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <div>
              <h2 className="headline-sm" style={{ marginBottom: 4 }}>
                Need technical proof or side-by-side comparisons?
              </h2>
              <p className="caption-text">Explore our architecture, privacy model, or head-to-head guides.</p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" onClick={() => onNavigate('/privacy')} className="btn-secondary">
                Privacy Policy <ArrowRight size={14} />
              </button>
              <button type="button" onClick={() => onNavigate('/compare/activitywatch')} className="btn-secondary">
                vs ActivityWatch <ArrowRight size={14} />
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
