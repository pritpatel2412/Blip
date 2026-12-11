import React, { useState } from 'react';
import {
  Download,
  ShieldCheck,
  Sparkles,
  Zap,
  Clock,
  Cpu,
  HardDrive,
  ArrowRight,
  ExternalLink
} from 'lucide-react';
import {
  APP_VERSION,
  COMPANIONS,
  POSE_LABELS,
  DIRECT_INSTALLER_URL,
  RELEASES_LATEST_URL,
  GITHUB_REPO_URL
} from '../data/companions';
import { COMPARISON_ROWS, DISAMBIGUATION_STATEMENT, FAQ_ITEMS, HOME_FAQ_COUNT } from '../data/seo';
import { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';
import { ChangelogSection } from '../components/ChangelogSection';
import { AsciiBaseStage } from '../components/AsciiBaseStage';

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
                An open-source, local-first AI focus companion for Windows 11. RAM-only OCR with zero disk
                screenshots, 25/50m focus sprints, and private nightly reviews.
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
                          style={{ width: 26, height: 26, objectFit: 'contain' }}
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

      {/* THREE SPOTLIGHT CARDS (FRAMER SIGNATURE RHYTHM) */}
      <section style={{ padding: '24px 0 48px' }}>
        <div className="web-container">
          <div className="spotlight-grid">
            <ScrollReveal delayMs={0}>
              <div className="framer-spotlight-violet spotlight-lift" style={{ height: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: 12, fontWeight: 600 }}>
                  <ShieldCheck size={16} /> ZERO DISK SCREENSHOTS
                </div>
                <h3 className="display-md" style={{ fontSize: 22, marginBottom: 8 }}>
                  RAM-only OCR. Wiped cleanly.
                </h3>
                <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.86)' }}>
                  Frames run WinRT or local Tesseract OCR in memory and vanish. Incognito, banking, and password windows are skipped.
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal delayMs={90}>
              <div className="framer-spotlight-orange spotlight-lift" style={{ height: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: 12, fontWeight: 600 }}>
                  <Zap size={16} /> GENTLE FOCUS DRIFT
                </div>
                <h3 className="display-md" style={{ fontSize: 22, marginBottom: 8 }}>
                  Respectful nudges, never nagging.
                </h3>
                <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.86)' }}>
                  Pair 1–3 daily goals with 25/50m sprints. Quiet during calls and fullscreen apps; nudges only when off-goal drift crosses threshold.
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal delayMs={180}>
              <div className="framer-spotlight-magenta spotlight-lift" style={{ height: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: 12, fontWeight: 600 }}>
                  <Sparkles size={16} /> NIGHTLY AI REVIEW
                </div>
                <h3 className="display-md" style={{ fontSize: 22, marginBottom: 8 }}>
                  Aggregates only — or 100% offline.
                </h3>
                <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.86)' }}>
                  Bring your free Groq/Gemini key (DPAPI-encrypted) or keep nightly reviews completely offline with local rules.
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* ALL 10 COMPANIONS SHOWCASE */}
      <section style={{ padding: '24px 0 48px' }}>
        <div className="web-container">
          <ScrollReveal>
            <div style={{ marginBottom: 24, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
              <div>
                <h2 className="display-xl" style={{ marginBottom: 8 }}>
                  Meet all 10 companions.
                </h2>
                <p className="caption-text" style={{ fontSize: 14 }}>
                  Click any buddy to preview them on the taskbar stage above.
                </p>
              </div>
              <span
                className="tnum"
                style={{
                  fontSize: 12,
                  padding: '6px 12px',
                  borderRadius: 'var(--rounded-pill)',
                  background: 'var(--surface-1)',
                  border: '1px solid var(--hairline-soft)',
                  color: 'var(--ink-muted)'
                }}
              >
                10 characters · 80 custom pixel poses
              </span>
            </div>
          </ScrollReveal>

          <div className="companion-grid">
            {COMPANIONS.map((pet, idx) => {
              const selected = activeCompanionId === pet.id;
              return (
                <ScrollReveal key={pet.id} delayMs={(idx % 5) * 45}>
                  <button
                    type="button"
                    onClick={() => setActiveCompanionId(pet.id)}
                    className={`framer-card companion-card-btn${selected ? ' is-selected' : ''}`}
                    style={{
                      width: '100%',
                      height: '100%',
                      padding: '18px 14px',
                      textAlign: 'center',
                      cursor: 'pointer',
                      border: selected ? '1px solid var(--accent-blue)' : '1px solid var(--hairline-soft)',
                      background: selected ? 'var(--surface-2)' : 'var(--surface-1)',
                      boxShadow: selected ? '0 0 0 1px rgba(0,153,255,0.35)' : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 8,
                      color: 'var(--ink)'
                    }}
                  >
                    <img
                      src={`/assets/pets/${pet.id}/idle.webp`}
                      alt={`${pet.title} — Windows taskbar companion`}
                      width={72}
                      height={72}
                      loading="lazy"
                      style={{ width: 72, height: 72, objectFit: 'contain' }}
                    />
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{pet.name}</div>
                    <div className="caption-text" style={{ fontSize: 11, lineHeight: 1.35 }}>
                      {pet.description}
                    </div>
                  </button>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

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
                      2.27% CPU
                    </div>
                    <div className="caption-text">Measured idle avg · 4–6 ms capture tick</div>
                  </div>
                  <div className="framer-card framer-card-hover telemetry-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                    <HardDrive size={18} color="#a855f7" style={{ marginBottom: 10 }} />
                    <div className="tnum" style={{ fontSize: 22, fontWeight: 600 }}>
                      ~315 MB RAM
                    </div>
                    <div className="caption-text">&lt; 400 MB budget · WinRT OCR + 3m unload</div>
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
