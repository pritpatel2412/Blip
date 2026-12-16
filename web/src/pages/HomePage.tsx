import React, { useState } from 'react';
import {
  Download,
  ShieldCheck,
  Clock,
  Cpu,
  HardDrive,
  ArrowRight,
  ExternalLink
} from 'lucide-react';
import {
  APP_VERSION,
  COMPANIONS,
  DIRECT_INSTALLER_URL,
  RELEASES_LATEST_URL,
  GITHUB_REPO_URL
} from '../data/companions';
import { COMPARISON_ROWS, DISAMBIGUATION_STATEMENT, FAQ_ITEMS, HOME_FAQ_COUNT } from '../data/seo';
import { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';
import { ChangelogSection } from '../components/ChangelogSection';
import { AsciiBaseStage } from '../components/AsciiBaseStage';
import { BentoFeatures } from '../components/ui/animated-bento-features';
import { LiveV108Showcase } from '../components/LiveV108Showcase';

interface HomePageProps {
  onNavigate: (route: WebRoute) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [activeCompanionId, setActiveCompanionId] = useState<string>('axolotl');
  const [activePose, setActivePose] = useState<string>('idle');

  const activeCompanion = COMPANIONS.find((c) => c.id === activeCompanionId) || COMPANIONS[0];

  return (
    <main>
      {/* HERO SECTION + LIVE CANVAS2D "BASE" ASCII/DITHER STAGE */}
      <section style={{ padding: '56px 0 40px' }}>
        <div className="web-container">
          <div className="two-col-grid hero-stage-grid">
            <div>
              <div
                className="caption-text tnum hero-stagger-1"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: 12,
                  fontWeight: 500,
                  letterSpacing: '0.02em',
                  color: 'var(--ink-muted)',
                  marginBottom: 16
                }}
              >
                <span style={{ color: 'var(--accent-blue)', fontWeight: 600 }}>v{APP_VERSION}</span>
                <span aria-hidden="true" style={{ opacity: 0.35 }}>/</span>
                <span>Windows 11 (x64)</span>
                <span aria-hidden="true" style={{ opacity: 0.35 }}>/</span>
                <span>Open Source</span>
              </div>

              <h1 className="display-hero hero-stagger-2" style={{ marginBottom: 18 }}>
                MeetBlip (Blip Desktop). Your tiny workday buddy.
              </h1>

              <p
                className="body-text hero-stagger-3"
                style={{ maxWidth: 540, fontSize: 16, color: 'rgba(255,255,255,0.8)', marginBottom: 24 }}
              >
                An open-source, local-first AI focus companion for Windows 11. Cropped RAM-only OCR with zero disk
                screenshots, 25/50m sprints, Day Replay, local call awareness, and validated OpenUI nightly recaps.
              </p>

              {/* Primary Download & Secondary CTAs */}
              <div className="hero-stagger-4" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <a href={DIRECT_INSTALLER_URL} className="btn-primary">
                  <Download size={16} /> Download for Windows 11
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('/download')}
                  className="btn-secondary"
                >
                  Installer & Source <ArrowRight size={15} />
                </button>
                <a
                  href={RELEASES_LATEST_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary"
                  style={{ background: 'transparent' }}
                >
                  <ExternalLink size={15} /> Releases
                </a>
              </div>

              {/* Compact 10-Companion Quick Switcher synced live to Canvas2D Stage */}
              <div className="hero-companion-strip hero-stagger-5">
                <span className="caption-text" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Preview Companion ({COMPANIONS.length}):
                </span>
                <div className="hero-avatar-rail" role="group" aria-label="Choose preview companion">
                  {COMPANIONS.map((pet) => {
                    const selected = activeCompanionId === pet.id;
                    return (
                      <button
                        key={pet.id}
                        type="button"
                        onClick={() => setActiveCompanionId(pet.id)}
                        title={pet.name}
                        aria-label={`Select ${pet.name}`}
                        aria-pressed={selected}
                        className={`hero-avatar-btn ${selected ? 'is-selected' : ''}`}
                        style={{ borderColor: selected ? pet.accent : undefined }}
                      >
                        <img
                          src={`/assets/pets/${pet.id}/idle.webp`}
                          alt=""
                          width={26}
                          height={26}
                          style={{ width: 26, height: 26, objectFit: 'contain', imageRendering: 'pixelated' }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="hero-stagger-5">
              <AsciiBaseStage
                companion={activeCompanion}
                pose={activePose}
                onSelectPose={setActivePose}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ANIMATED BENTO PRODUCT ARCHITECTURE */}
      <BentoFeatures accent="#0099ff" />

      {/* INTERACTIVE v1.0.8 OPENUI & DAY REPLAY PREVIEW */}
      <LiveV108Showcase companion={activeCompanion} onNavigate={onNavigate} />

      {/* COMPARISON MATRIX (AEO & GEO ENTITY TABLE) */}
      <section aria-labelledby="compare-heading" style={{ padding: '24px 0 48px' }}>
        <div className="web-container">
          <ScrollReveal>
            <div style={{ marginBottom: 22 }}>
              <h2 id="compare-heading" className="display-xl" style={{ marginBottom: 8 }}>
                MeetBlip (Blip Desktop) vs. Cloud Time Trackers.
              </h2>
              <p className="caption-text" style={{ fontSize: 14 }}>
                Why Windows 11 developers, writers, and students pick open-source RAM-only focus tracking over subscription SaaS monitors.
              </p>
            </div>
            <div className="comparison-table-wrap">
              <table className="comparison-table">
                <thead>
                  <tr>
                    <th scope="col">Capability</th>
                    <th scope="col" style={{ color: 'var(--ink)' }}>
                      MeetBlip (Blip Desktop · Windows 11)
                    </th>
                    <th scope="col">Typical Cloud Trackers</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature}>
                      <th scope="row">{row.feature}</th>
                      <td style={{ color: 'rgba(255,255,255,0.92)' }}>{row.blip}</td>
                      <td style={{ color: 'var(--ink-muted)' }}>{row.cloudTrackers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 18 }}>
              <a
                href="/compare/activitywatch"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/compare/activitywatch');
                }}
                className="framer-link"
                style={{ fontSize: 13 }}
              >
                vs ActivityWatch →
              </a>
              <a
                href="/compare/rescuetime"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/compare/rescuetime');
                }}
                className="framer-link"
                style={{ fontSize: 13 }}
              >
                vs RescueTime →
              </a>
              <a
                href="/compare/manictime"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/compare/manictime');
                }}
                className="framer-link"
                style={{ fontSize: 13 }}
              >
                vs ManicTime →
              </a>
              <a
                href="/architecture"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/architecture');
                }}
                className="framer-link"
                style={{ fontSize: 13 }}
              >
                Inspect Open-Source Architecture →
              </a>
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/privacy');
                }}
                className="framer-link"
                style={{ fontSize: 13 }}
              >
                Read Privacy Guarantee →
              </a>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* DIRECT ANSWERS / FAQ PREVIEW */}
      <section aria-labelledby="faq-heading" style={{ padding: '24px 0 48px' }}>
        <div className="web-container">
          <ScrollReveal>
            <div style={{ marginBottom: 22, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 14 }}>
              <div>
                <h2 id="faq-heading" className="display-xl" style={{ marginBottom: 8 }}>
                  Frequently asked questions.
                </h2>
                <p className="caption-text" style={{ fontSize: 14 }}>
                  Clear answers about local OCR, privacy guarantees, AI keys, and Windows 11 system overhead.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/faq')}
                className="btn-secondary"
              >
                View all {FAQ_ITEMS.length} FAQs <ArrowRight size={14} />
              </button>
            </div>
          </ScrollReveal>
          <div className="two-col-grid">
            {FAQ_ITEMS.slice(0, HOME_FAQ_COUNT).map((item, idx) => (
              <ScrollReveal key={item.id} delayMs={(idx % 2) * 55}>
                <article className="framer-card framer-card-hover" style={{ height: '100%' }}>
                  <h3 className="headline-sm" style={{ marginBottom: 8 }}>
                    {item.question}
                  </h3>
                  <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.82)' }}>
                    {item.directAnswer}
                  </p>
                </article>
              </ScrollReveal>
            ))}
          </div>
          <p className="caption-text" style={{ marginTop: 18, fontSize: 13, lineHeight: 1.55 }}>
            {DISAMBIGUATION_STATEMENT}
          </p>
        </div>
      </section>

      {/* RELEASE CHANGELOG & SEALED FUTURE TRACKS */}
      <ChangelogSection mode="preview" onNavigate={onNavigate} />

      {/* RESOURCE BUDGET & FINAL DOWNLOAD CTA */}
      <section style={{ padding: '24px 0 32px' }}>
        <div className="web-container">
          <ScrollReveal>
            <div className="framer-card" style={{ padding: 32, borderRadius: 'var(--rounded-xxl)' }}>
              <div className="two-col-grid" style={{ alignItems: 'center', gap: 28 }}>
                <div>
                  <h2 className="display-xl" style={{ fontSize: 'clamp(30px, 4vw, 44px)', marginBottom: 14 }}>
                    Light on your laptop. Serious about privacy.
                  </h2>
                  <p className="body-text" style={{ color: 'var(--ink-muted)', marginBottom: 24 }}>
                    Built with Electron, local SQLite (native WAL / WASM fallback), and PII redaction for Windows 11.
                    Inspect every redacted payload before it leaves your machine, or wipe all local data in one click.
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                    <a href={DIRECT_INSTALLER_URL} className="btn-primary">
                      <Download size={16} /> Download Blip v{APP_VERSION} (.exe)
                    </a>
                    <button type="button" onClick={() => onNavigate('/features')} className="btn-secondary">
                      Explore Features <ArrowRight size={14} />
                    </button>
                  </div>
                </div>

                <div className="two-col-grid" style={{ gap: 12 }}>
                  <div className="framer-card framer-card-hover telemetry-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                    <Cpu size={18} color="var(--accent-blue)" style={{ marginBottom: 10 }} />
                    <div className="tnum" style={{ fontSize: 22, fontWeight: 600 }}>
                      1.88% CPU
                    </div>
                    <div className="caption-text">30m soak avg · 0.94% idle · 4 ms tick</div>
                  </div>
                  <div className="framer-card framer-card-hover telemetry-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                    <HardDrive size={18} color="#a855f7" style={{ marginBottom: 10 }} />
                    <div className="tnum" style={{ fontSize: 22, fontWeight: 600 }}>
                      302.1 MB RAM
                    </div>
                    <div className="caption-text">&lt; 400 MB cap · +2.19 MB/hr · 43/43 WinRT</div>
                  </div>
                  <div className="framer-card framer-card-hover telemetry-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                    <ShieldCheck size={18} color="var(--semantic-success)" style={{ marginBottom: 10 }} />
                    <div style={{ fontSize: 22, fontWeight: 600 }}>0 Disk Images</div>
                    <div className="caption-text">Screenshots stay strictly in RAM</div>
                  </div>
                  <div className="framer-card framer-card-hover telemetry-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                    <Clock size={18} color="#fb923c" style={{ marginBottom: 10 }} />
                    <div style={{ fontSize: 22, fontWeight: 600 }}>₹0 / Free</div>
                    <div className="caption-text">
                      <a
                        href={GITHUB_REPO_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="framer-link"
                        style={{ fontSize: 12 }}
                      >
                        Open source on GitHub
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </main>
  );
};
