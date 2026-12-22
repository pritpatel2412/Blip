import React, { useState } from 'react';
import {
  Download,
  ShieldCheck,
  Clock,
  Cpu,
  HardDrive,
  ArrowRight,
  ExternalLink,
  Bug,
  Keyboard,
  Package,
  Activity,
  ChevronDown
} from 'lucide-react';
import {
  APP_VERSION,
  COMPANIONS,
  DIRECT_INSTALLER_URL,
  DIRECT_PORTABLE_URL,
  RELEASES_LATEST_URL,
  GITHUB_REPO_URL
} from '../data/companions';
import { DISAMBIGUATION_STATEMENT, FAQ_ITEMS } from '../data/seo';
import { SHIPPED_RELEASES } from '../data/changelog';
import { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';
import { AsciiBaseStage } from '../components/AsciiBaseStage';
import { BentoFeatures } from '../components/ui/animated-bento-features';
import { LiveV108Showcase } from '../components/LiveV108Showcase';

interface HomePageProps {
  onNavigate: (route: WebRoute) => void;
}

const V109_HIGHLIGHTS = [
  {
    icon: Package,
    color: '#0099ff',
    title: 'Portable EXE',
    stat: 'No install needed',
    caption: 'NSIS installer + standalone x64 build'
  },
  {
    icon: Bug,
    color: '#22c55e',
    title: 'Redacted Diagnostics',
    stat: 'On-device privacy',
    caption: 'Preview & email masked app logs'
  },
  {
    icon: Activity,
    color: '#a855f7',
    title: 'Live Progress Bars',
    stat: 'Taskbar + Header',
    caption: 'Sprint timers & update downloads'
  },
  {
    icon: Keyboard,
    color: '#fb923c',
    title: 'Keyboard-First UX',
    stat: 'Ctrl+1–6 · ?',
    caption: 'Fast navigation & tray accelerators'
  }
];

const COMPARE_POINTS = [
  { label: 'Screenshots on disk', blip: '0 (RAM-only OCR)' },
  { label: 'Offline storage', blip: 'Local SQLite (no cloud required)' },
  { label: 'Verified tests & size', blip: '123/123 passing · < 400 MB RAM' }
];

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [activeCompanionId, setActiveCompanionId] = useState<string>('axolotl');
  const [activePose, setActivePose] = useState<string>('idle');

  const activeCompanion = COMPANIONS.find((c) => c.id === activeCompanionId) || COMPANIONS[0];
  const latestRelease = SHIPPED_RELEASES[0];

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
                style={{ maxWidth: 520, fontSize: 16, color: 'rgba(255,255,255,0.8)', marginBottom: 24 }}
              >
                Local-first AI focus companion for Windows 11. RAM-only OCR, 25/50m sprints, Day Replay, and OpenUI
                nightly recaps.
              </p>

              {/* Single-row Primary & Portable CTAs */}
              <div className="hero-stagger-4" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <a href={DIRECT_INSTALLER_URL} className="btn-primary">
                  <Download size={16} /> Download v{APP_VERSION}
                </a>
                <a href={DIRECT_PORTABLE_URL} className="btn-secondary">
                  Portable .exe
                </a>
                <a
                  href={RELEASES_LATEST_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary"
                  style={{ background: 'transparent' }}
                >
                  <ExternalLink size={14} /> Releases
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

      {/* INTERACTIVE OPENUI & DAY REPLAY PREVIEW */}
      <LiveV108Showcase companion={activeCompanion} onNavigate={onNavigate} />

      {/* VISUAL "WHAT'S NEW IN v1.0.9" STRIP (links to /changelog) */}
      <section aria-labelledby="whats-new-heading" style={{ padding: '24px 0 36px' }}>
        <div className="web-container">
          <ScrollReveal>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: 14,
                marginBottom: 18
              }}
            >
              <div>
                <div
                  className="caption-text tnum"
                  style={{ color: 'var(--accent-blue)', fontWeight: 600, fontSize: 12, marginBottom: 6 }}
                >
                  NEW IN v{latestRelease?.version || APP_VERSION} · {latestRelease?.date || '2026-12-22'}
                </div>
                <h2 id="whats-new-heading" className="display-xl" style={{ fontSize: 'clamp(28px, 3.6vw, 40px)' }}>
                  Sharper, portable, keyboard-first.
                </h2>
              </div>
              <button type="button" onClick={() => onNavigate('/changelog')} className="btn-secondary">
                Full Changelog <ArrowRight size={14} />
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 14
              }}
            >
              {V109_HIGHLIGHTS.map(({ icon: Icon, color, title, stat, caption }) => (
                <div
                  key={title}
                  className="framer-card framer-card-hover telemetry-card"
                  style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: `${color}1a`,
                      border: `1px solid ${color}33`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Icon size={17} color={color} />
                  </div>
                  <div>
                    <div className="headline-sm" style={{ marginBottom: 2 }}>
                      {title}
                    </div>
                    <div className="tnum" style={{ fontSize: 13, color, fontWeight: 600, marginBottom: 4 }}>
                      {stat}
                    </div>
                    <div className="caption-text" style={{ fontSize: 12 }}>
                      {caption}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* COMPACT VISUAL SPLIT: COMPARE & COLLAPSIBLE FAQ (links to /compare & /faq) */}
      <section style={{ padding: '16px 0 36px' }}>
        <div className="web-container">
          <div className="two-col-grid" style={{ gap: 16, alignItems: 'stretch' }}>
            {/* Left: Compact Compare Card */}
            <ScrollReveal>
              <div
                className="framer-card"
                style={{ height: '100%', padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 18 }}
              >
                <div>
                  <div className="caption-text" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                    Why MeetBlip
                  </div>
                  <h2 className="headline-sm" style={{ fontSize: 22, marginBottom: 16 }}>
                    Local-first vs. cloud trackers.
                  </h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {COMPARE_POINTS.map((pt) => (
                      <div
                        key={pt.label}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: 'var(--canvas)',
                          border: '1px solid var(--hairline-soft)',
                          fontSize: 13
                        }}
                      >
                        <span style={{ color: 'var(--ink-muted)' }}>{pt.label}</span>
                        <span className="tnum" style={{ color: 'var(--ink)', fontWeight: 500, textAlign: 'right' }}>
                          {pt.blip}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    { label: 'vs ActivityWatch', route: '/compare/activitywatch' as WebRoute },
                    { label: 'vs RescueTime', route: '/compare/rescuetime' as WebRoute },
                    { label: 'vs ManicTime', route: '/compare/manictime' as WebRoute },
                    { label: 'Privacy →', route: '/privacy' as WebRoute }
                  ].map((item) => (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => onNavigate(item.route)}
                      className="btn-secondary"
                      style={{ fontSize: 12, padding: '6px 12px' }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </ScrollReveal>

            {/* Right: Minimal Collapsible FAQ Card */}
            <ScrollReveal delayMs={60}>
              <div
                className="framer-card"
                style={{ height: '100%', padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 18 }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <div>
                      <div className="caption-text" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                        Quick Answers
                      </div>
                      <h2 className="headline-sm" style={{ fontSize: 22 }}>
                        FAQ
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/faq')}
                      className="btn-secondary"
                      style={{ fontSize: 12, padding: '6px 12px' }}
                    >
                      All {FAQ_ITEMS.length} <ArrowRight size={13} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {FAQ_ITEMS.slice(0, 3).map((item) => (
                      <details
                        key={item.id}
                        style={{
                          borderRadius: 10,
                          background: 'var(--canvas)',
                          border: '1px solid var(--hairline-soft)',
                          padding: '10px 14px'
                        }}
                      >
                        <summary
                          style={{
                            cursor: 'pointer',
                            fontSize: 13,
                            fontWeight: 500,
                            color: 'var(--ink)',
                            listStyle: 'none',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10
                          }}
                        >
                          <span>{item.question}</span>
                          <ChevronDown size={14} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                        </summary>
                        <p className="caption-text" style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5, color: 'rgba(255,255,255,0.78)' }}>
                          {item.directAnswer}
                        </p>
                      </details>
                    ))}
                  </div>
                </div>

                <p className="caption-text" style={{ fontSize: 11, lineHeight: 1.45, opacity: 0.78 }}>
                  {DISAMBIGUATION_STATEMENT}
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* RESOURCE BUDGET & FINAL DOWNLOAD CTA */}
      <section style={{ padding: '16px 0 36px' }}>
        <div className="web-container">
          <ScrollReveal>
            <div className="framer-card" style={{ padding: 32, borderRadius: 'var(--rounded-xxl)' }}>
              <div className="two-col-grid" style={{ alignItems: 'center', gap: 28 }}>
                <div>
                  <h2 className="display-xl" style={{ fontSize: 'clamp(30px, 4vw, 44px)', marginBottom: 14 }}>
                    Light on your laptop. Serious about privacy.
                  </h2>
                  <p className="body-text" style={{ color: 'var(--ink-muted)', marginBottom: 24 }}>
                    Local SQLite, zero disk screenshots, one-click data wipe, and redacted bug reports.
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    <a href={DIRECT_INSTALLER_URL} className="btn-primary">
                      <Download size={16} /> Installer v{APP_VERSION} (.exe)
                    </a>
                    <a href={DIRECT_PORTABLE_URL} className="btn-secondary">
                      Portable (.exe)
                    </a>
                    <button type="button" onClick={() => onNavigate('/features')} className="btn-secondary" style={{ background: 'transparent' }}>
                      Features <ArrowRight size={14} />
                    </button>
                  </div>
                </div>

                <div className="two-col-grid" style={{ gap: 12 }}>
                  <div className="framer-card framer-card-hover telemetry-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                    <Cpu size={18} color="var(--accent-blue)" style={{ marginBottom: 10 }} />
                    <div className="tnum" style={{ fontSize: 22, fontWeight: 600 }}>
                      1.88% CPU
                    </div>
                    <div className="caption-text">30m soak avg · 0.94% idle</div>
                  </div>
                  <div className="framer-card framer-card-hover telemetry-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                    <HardDrive size={18} color="#a855f7" style={{ marginBottom: 10 }} />
                    <div className="tnum" style={{ fontSize: 22, fontWeight: 600 }}>
                      302.1 MB RAM
                    </div>
                    <div className="caption-text">&lt; 400 MB cap · 43/43 WinRT</div>
                  </div>
                  <div className="framer-card framer-card-hover telemetry-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                    <ShieldCheck size={18} color="var(--semantic-success)" style={{ marginBottom: 10 }} />
                    <div style={{ fontSize: 22, fontWeight: 600 }}>0 Disk Images</div>
                    <div className="caption-text">Screenshots stay in RAM</div>
                  </div>
                  <div className="framer-card framer-card-hover telemetry-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                    <Clock size={18} color="#fb923c" style={{ marginBottom: 10 }} />
                    <div style={{ fontSize: 22, fontWeight: 600 }}>Free · MIT</div>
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
