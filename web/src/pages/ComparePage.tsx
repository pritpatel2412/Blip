import React from 'react';
import { ArrowRight, CheckCircle2, Download, ExternalLink, Scale } from 'lucide-react';
import { APP_VERSION, DIRECT_INSTALLER_URL } from '../data/companions';
import { DISAMBIGUATION_STATEMENT, HEAD_TO_HEAD_COMPARISONS } from '../data/seo';
import type { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';

interface ComparePageProps {
  slug: 'activitywatch' | 'rescuetime' | 'manictime';
  onNavigate: (route: WebRoute) => void;
}

export const ComparePage: React.FC<ComparePageProps> = ({ slug, onNavigate }) => {
  const data = HEAD_TO_HEAD_COMPARISONS[slug];
  const siblings = (['activitywatch', 'rescuetime', 'manictime'] as const).filter((k) => k !== slug);

  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 1000 }}>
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
          <a
            href="/alternatives"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/alternatives');
            }}
            className="framer-link"
          >
            Alternatives
          </a>
          <span aria-hidden="true">/</span>
          <span style={{ color: 'var(--ink)' }}>vs {data.competitorName}</span>
        </nav>

        <header className="framer-spotlight-coral spotlight-lift hero-stagger-1" style={{ marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, opacity: 0.92, marginBottom: 8 }}>
            <Scale size={14} /> {data.heroEyebrow}
          </div>
          <h1 className="display-xl" style={{ marginBottom: 14 }}>
            {data.h1}
          </h1>
          <p className="body-text" style={{ maxWidth: 740, color: 'rgba(255,255,255,0.92)', marginBottom: 22 }}>
            {data.directAnswer}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <a href={DIRECT_INSTALLER_URL} className="btn-primary">
              <Download size={16} /> Try MeetBlip v{APP_VERSION} Free
            </a>
            <a href={data.competitorUrl} target="_blank" rel="noreferrer" className="btn-translucent">
              Visit {data.competitorName} <ExternalLink size={14} />
            </a>
          </div>
        </header>

        <section aria-labelledby="matrix-heading" className="hero-stagger-2" style={{ marginBottom: 28 }}>
          <h2 id="matrix-heading" className="display-md" style={{ marginBottom: 8 }}>
            Side-by-Side Feature &amp; Privacy Matrix
          </h2>
          <p className="body-text" style={{ color: 'var(--ink-muted)', marginBottom: 18 }}>
            MeetBlip (Blip Desktop) and {data.competitorName} serve distinct Windows 11 productivity workflows across
            open-source licensing, storage boundaries, screen OCR handling, AI recaps, desktop UI, and pricing.
          </p>
          <div className="comparison-table-wrap">
            <table className="comparison-table">
              <thead>
                <tr>
                  <th scope="col">Dimension</th>
                  <th scope="col" style={{ color: 'var(--ink)' }}>
                    MeetBlip (Blip Desktop)
                  </th>
                  <th scope="col">{data.competitorName}</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.criterion}>
                    <th scope="row">{row.criterion}</th>
                    <td style={{ color: 'rgba(255,255,255,0.94)' }}>{row.meetBlip}</td>
                    <td style={{ color: 'var(--ink-muted)' }}>{row.competitor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="two-col-grid" style={{ marginBottom: 28 }}>
          <ScrollReveal>
            <article className="framer-card framer-card-hover" style={{ height: '100%' }}>
              <h2 className="headline-sm" style={{ marginBottom: 10 }}>
                {data.whenCompetitorWinsHeading}
              </h2>
              <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.84)', marginBottom: 12 }}>
                {data.whenCompetitorWinsAnswer}
              </p>
              <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--ink-muted)' }}>
                {data.whenCompetitorWinsBullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </article>
          </ScrollReveal>

          <ScrollReveal delayMs={70}>
            <article className="framer-card framer-card-hover" style={{ height: '100%' }}>
              <h2 className="headline-sm" style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={17} color="var(--semantic-success)" /> {data.whenMeetBlipWinsHeading}
              </h2>
              <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.84)', marginBottom: 12 }}>
                {data.whenMeetBlipWinsAnswer}
              </p>
              <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'rgba(255,255,255,0.88)' }}>
                {data.whenMeetBlipWinsBullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </article>
          </ScrollReveal>
        </section>

        <ScrollReveal>
          <section className="framer-card" style={{ marginBottom: 24 }}>
            <h2 className="headline-sm" style={{ marginBottom: 8 }}>
              Compare MeetBlip (Blip Desktop) With Other Trackers
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)', marginBottom: 14 }}>
              {DISAMBIGUATION_STATEMENT}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {siblings.map((s) => {
                const sib = HEAD_TO_HEAD_COMPARISONS[s];
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onNavigate(sib.route)}
                    className="btn-secondary"
                  >
                    vs {sib.competitorName} <ArrowRight size={14} />
                  </button>
                );
              })}
              <button type="button" onClick={() => onNavigate('/architecture')} className="btn-secondary">
                Inspect Architecture <ArrowRight size={14} />
              </button>
              <button type="button" onClick={() => onNavigate('/privacy')} className="btn-secondary">
                Privacy Guarantees <ArrowRight size={14} />
              </button>
            </div>
          </section>
        </ScrollReveal>
      </div>
    </main>
  );
};
