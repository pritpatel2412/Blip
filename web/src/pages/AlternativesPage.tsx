import React from 'react';
import { Download, ArrowRight, ShieldCheck } from 'lucide-react';
import { APP_VERSION, DIRECT_INSTALLER_URL } from '../data/companions';
import { COMPETITOR_MATRIX } from '../data/seo';
import type { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';

interface AlternativesPageProps {
  onNavigate: (route: WebRoute) => void;
}

export const AlternativesPage: React.FC<AlternativesPageProps> = ({ onNavigate }) => {
  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 1040 }}>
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
          <span style={{ color: 'var(--ink)' }}>Alternatives &amp; Comparisons</span>
        </nav>

        <header className="framer-spotlight-coral spotlight-lift hero-stagger-1" style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9, marginBottom: 8 }}>
            LOCAL-FIRST VS. CLOUD TIME TRACKERS
          </div>
          <h1 className="display-xl" style={{ marginBottom: 12 }}>
            MeetBlip (Blip Desktop) Alternatives &amp; Comparisons.
          </h1>
          <p className="body-text" style={{ maxWidth: 700, color: 'rgba(255,255,255,0.9)', marginBottom: 22 }}>
            Comparing MeetBlip (Blip Desktop) against RescueTime, Rize, ActivityWatch, and ManicTime across data
            ownership, offline functionality, RAM-only OCR, focus coaching, and MIT open-source licensing.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <a href={DIRECT_INSTALLER_URL} className="btn-primary">
              <Download size={16} /> Try MeetBlip Free on Windows 11
            </a>
            <button type="button" onClick={() => onNavigate('/compare/activitywatch')} className="btn-translucent">
              vs ActivityWatch <ArrowRight size={14} />
            </button>
            <button type="button" onClick={() => onNavigate('/compare/rescuetime')} className="btn-translucent">
              vs RescueTime <ArrowRight size={14} />
            </button>
            <button type="button" onClick={() => onNavigate('/compare/manictime')} className="btn-translucent">
              vs ManicTime <ArrowRight size={14} />
            </button>
          </div>
        </header>

        <section className="hero-stagger-2" style={{ marginBottom: 32 }}>
          <div className="comparison-table-wrap">
            <table className="comparison-table">
              <thead>
                <tr>
                  <th scope="col">Capability</th>
                  <th scope="col" style={{ color: 'var(--ink)' }}>Blip Desktop</th>
                  <th scope="col">RescueTime / Rize</th>
                  <th scope="col">ActivityWatch</th>
                  <th scope="col">ManicTime / Memtime</th>
                </tr>
              </thead>
              <tbody>
                {COMPETITOR_MATRIX.map((row) => (
                  <tr key={row.dimension}>
                    <th scope="row">{row.dimension}</th>
                    <td style={{ color: 'rgba(255,255,255,0.94)' }}>{row.blip}</td>
                    <td style={{ color: 'var(--ink-muted)' }}>{row.rescueTimeRize}</td>
                    <td style={{ color: 'var(--ink-muted)' }}>{row.activityWatch}</td>
                    <td style={{ color: 'var(--ink-muted)' }}>{row.manicTimeMemtime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="two-col-grid" style={{ marginBottom: 28 }}>
          <ScrollReveal>
            <article className="framer-card framer-card-hover" style={{ height: '100%' }}>
              <h2 className="headline-sm" style={{ marginBottom: 8 }}>
                Looking for a RescueTime or Rize alternative?
              </h2>
              <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
                Cloud trackers deliver polished automated focus categorization and daily summaries, at the cost of
                recurring subscriptions and syncing every window title to remote vendor servers. Blip delivers automatic
                categorization, sprint timers, and nightly recaps locally on Windows 11—with zero subscription and
                optional redacted Groq/Gemini calls only under your own API key.
              </p>
            </article>
          </ScrollReveal>

          <ScrollReveal delayMs={70}>
            <article className="framer-card framer-card-hover" style={{ height: '100%' }}>
              <h2 className="headline-sm" style={{ marginBottom: 8 }}>
                Looking for an ActivityWatch or ManicTime alternative?
              </h2>
              <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
                ActivityWatch excels as an extensible open-source activity logger, and ManicTime/Memtime offer mature
                local timelines for billable hours. Blip targets solo makers who want immediate zero-regex rules,
                RAM-only context understanding, meeting-aware gentle drift nudges, and an ambient taskbar buddy instead of
                complex manual tagging workflows.
              </p>
            </article>
          </ScrollReveal>
        </section>

        <ScrollReveal>
          <section className="framer-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <div>
              <h2 className="headline-sm" style={{ marginBottom: 4 }}>
                Inspect our RAM-only OCR pipeline or read the full FAQ.
              </h2>
              <p className="caption-text">Zero mandatory accounts · Zero cloud storage · MIT Open Source</p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" onClick={() => onNavigate('/how-it-works')} className="btn-secondary">
                <ShieldCheck size={14} /> How It Works <ArrowRight size={14} />
              </button>
              <a href={DIRECT_INSTALLER_URL} className="btn-primary">
                <Download size={15} /> Download Blip v{APP_VERSION}
              </a>
            </div>
          </section>
        </ScrollReveal>
      </div>
    </main>
  );
};
