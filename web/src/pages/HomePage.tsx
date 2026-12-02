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
  Lock,
  ExternalLink
} from 'lucide-react';
import {
  COMPANIONS,
  POSE_LABELS,
  DIRECT_INSTALLER_URL,
  RELEASES_LATEST_URL,
  GITHUB_REPO_URL
} from '../data/companions';
import { COMPARISON_ROWS, FAQ_ITEMS } from '../data/seo';
import { WebRoute } from '../components/Navbar';

interface HomePageProps {
  onNavigate: (route: WebRoute) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [activeCompanionId, setActiveCompanionId] = useState<string>('axolotl');
  const [activePose, setActivePose] = useState<string>('idle');

  const activeCompanion = COMPANIONS.find((c) => c.id === activeCompanionId) || COMPANIONS[0];
  const activePoseInfo = POSE_LABELS.find((p) => p.id === activePose) || POSE_LABELS[0];

  return (
    <main>
      {/* HERO SECTION */}
      <section style={{ padding: '72px 0 48px' }}>
        <div className="web-container">
          <div style={{ maxWidth: 820 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 14px',
                borderRadius: 'var(--rounded-pill)',
                background: 'var(--surface-1)',
                border: '1px solid var(--hairline)',
                fontSize: 12,
                fontWeight: 500,
                color: 'var(--ink-muted)',
                marginBottom: 24
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'var(--semantic-success)',
                  display: 'inline-block'
                }}
              />
              Windows 11 · v1.0.0 · 100% Privacy-First · ₹0 Forever
            </div>

            <h1 className="display-hero" style={{ marginBottom: 22 }}>
              Your tiny workday buddy.
            </h1>

            <p className="body-text" style={{ maxWidth: 620, fontSize: 17, color: 'rgba(255,255,255,0.78)', marginBottom: 32 }}>
              Blip watches your workflow silently in RAM, sits flush on your Windows taskbar with 10 pixel
              companions, nudges gently when focus drifts, and compiles a private nightly summary — without a
              single screenshot ever touching disk.
            </p>

            {/* Primary Download & Secondary CTAs */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <a href={DIRECT_INSTALLER_URL} className="btn-primary">
                <Download size={16} /> Download for Windows 11
              </a>
              <button
                type="button"
                onClick={() => onNavigate('/download')}
                className="btn-secondary"
              >
                Installer Details & Source <ArrowRight size={15} />
              </button>
              <a
                href={RELEASES_LATEST_URL}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary"
                style={{ background: 'transparent' }}
              >
                <ExternalLink size={15} /> GitHub Releases
              </a>
            </div>
          </div>

          {/* LIVE INTERACTIVE TASKBAR SHOWCASE */}
          <div
            className="framer-card-featured"
            style={{
              marginTop: 48,
              padding: 28,
              borderRadius: 'var(--rounded-xxl)',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            <div className="two-col-grid" style={{ alignItems: 'center', gap: 28 }}>
              <div>
                <div className="caption-text" style={{ marginBottom: 8 }}>
                  LIVE INTERACTIVE PREVIEW
                </div>
                <h2 className="display-md" style={{ marginBottom: 12 }}>
                  {activeCompanion.title} · <span style={{ color: 'var(--accent-blue)' }}>{activePoseInfo.label}</span>
                </h2>
                <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)', marginBottom: 20 }}>
                  {activePoseInfo.caption}. Tap once for encouragement, double-click to hop across your taskbar,
                  or pet 3× for XP combos.
                </p>

                {/* Pose Switcher Pills */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {POSE_LABELS.map((pose) => {
                    const selected = activePose === pose.id;
                    return (
                      <button
                        key={pose.id}
                        type="button"
                        onClick={() => setActivePose(pose.id)}
                        style={{
                          padding: '7px 14px',
                          borderRadius: 'var(--rounded-pill)',
                          border: selected ? '1px solid var(--ink)' : '1px solid var(--hairline-soft)',
                          background: selected ? 'var(--ink)' : 'var(--canvas)',
                          color: selected ? 'var(--canvas)' : 'var(--ink-muted)',
                          fontSize: 12,
                          fontWeight: 500,
                          cursor: 'pointer'
                        }}
                      >
                        {pose.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Simulated Windows 11 Taskbar Stage */}
              <div
                style={{
                  background: 'radial-gradient(circle at 50% 35%, rgba(109, 40, 217, 0.22), #08080b 72%)',
                  borderRadius: 'var(--rounded-xl)',
                  border: '1px solid var(--hairline-soft)',
                  minHeight: 230,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  overflow: 'hidden',
                  position: 'relative'
                }}
              >
                {/* Speech Bubble */}
                <div
                  style={{
                    alignSelf: 'center',
                    marginBottom: 8,
                    background: 'rgba(17, 17, 20, 0.94)',
                    border: '1px solid rgba(255,255,255,0.14)',
                    padding: '6px 12px',
                    borderRadius: 12,
                    fontSize: 12,
                    color: 'var(--ink)'
                  }}
                >
                  {activePose === 'focused'
                    ? `Deep in flow with ${activeCompanion.name}!`
                    : activePose === 'celebrate'
                    ? '+5 XP! Headpat combo unlocked!'
                    : activePose === 'distracted'
                    ? 'Gentle nudge — ready for a 25m sprint?'
                    : activePose === 'thinking'
                    ? 'Reading active context in RAM...'
                    : activePose === 'sleepy'
                    ? 'Late night session — wind down soon'
                    : `Anchored cleanly on taskbar!`}
                </div>

                {/* Companion Sprite Flush on Taskbar */}
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', height: 124 }}>
                  <img
                    src={`/assets/pets/${activeCompanion.id}/${activePose}.png`}
                    alt={`${activeCompanion.title} in ${activePose} pose on Windows 11 taskbar`}
                    width={120}
                    height={120}
                    className={activePose === 'idle' || activePose === 'celebrate' ? 'pet-float' : ''}
                    style={{ width: 120, height: 120, objectFit: 'contain' }}
                  />
                </div>

                {/* Taskbar Strip */}
                <div
                  style={{
                    height: 34,
                    background: 'rgba(18, 18, 22, 0.96)',
                    borderTop: '1px solid rgba(255,255,255,0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0 14px',
                    fontSize: 11,
                    color: 'var(--ink-muted)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <img
                      src="/assets/brand/blip-logo.png"
                      alt="Blip logo"
                      width={16}
                      height={16}
                      style={{ width: 16, height: 16, borderRadius: 4 }}
                    />
                    <span>Windows 11 Taskbar · Docked</span>
                  </div>
                  <span className="tnum">Ctrl+Alt+P · Pause</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* THREE SPOTLIGHT CARDS (FRAMER SIGNATURE RHYTHM) */}
      <section style={{ padding: '24px 0 48px' }}>
        <div className="web-container">
          <div className="spotlight-grid">
            <div className="framer-spotlight-violet">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, fontSize: 12, fontWeight: 600 }}>
                <ShieldCheck size={16} /> ZERO DISK SCREENSHOTS
              </div>
              <h3 className="display-md" style={{ fontSize: 24, marginBottom: 10 }}>
                In-memory OCR. Wiped in milliseconds.
              </h3>
              <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.88)' }}>
                Downscaled frames live only inside RAM for local Tesseract OCR and vanish immediately. Password
                managers, banking keywords, and Incognito tabs are skipped completely.
              </p>
            </div>

            <div className="framer-spotlight-orange">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, fontSize: 12, fontWeight: 600 }}>
                <Zap size={16} /> GENTLE FOCUS DRIFT
              </div>
              <h3 className="display-md" style={{ fontSize: 24, marginBottom: 10 }}>
                Respectful nudges, never nagging.
              </h3>
              <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.88)' }}>
                Set 1–3 daily goals or launch 25/50m focus sprints. Blip stays silent during calls and
                fullscreen apps, then nudges warmly when off-goal drift crosses your threshold.
              </p>
            </div>

            <div className="framer-spotlight-magenta">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, fontSize: 12, fontWeight: 600 }}>
                <Sparkles size={16} /> NIGHTLY AI REVIEW
              </div>
              <h3 className="display-md" style={{ fontSize: 24, marginBottom: 10 }}>
                Aggregates only — or 100% offline.
              </h3>
              <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.88)' }}>
                Connect your own free Groq or Gemini key encrypted with Windows DPAPI, or run completely offline
                with local rules and code-generated nightly summaries.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ALL 10 COMPANIONS SHOWCASE */}
      <section style={{ padding: '24px 0 48px' }}>
        <div className="web-container">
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

          <div className="companion-grid">
            {COMPANIONS.map((pet) => {
              const selected = activeCompanionId === pet.id;
              return (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => setActiveCompanionId(pet.id)}
                  className="framer-card"
                  style={{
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
                    src={`/assets/pets/${pet.id}/idle.png`}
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
              );
            })}
          </div>
        </div>
      </section>

      {/* COMPARISON MATRIX (AEO & GEO ENTITY TABLE) */}
      <section aria-labelledby="compare-heading" style={{ padding: '24px 0 48px' }}>
        <div className="web-container">
          <div style={{ marginBottom: 22 }}>
            <h2 id="compare-heading" className="display-xl" style={{ marginBottom: 8 }}>
              Blip vs. Cloud Time Trackers.
            </h2>
            <p className="caption-text" style={{ fontSize: 14 }}>
              Why developers, writers, and students pick local RAM-only focus tracking over subscription SaaS monitors.
            </p>
          </div>
          <div className="comparison-table-wrap">
            <table className="comparison-table">
              <thead>
                <tr>
                  <th scope="col">Capability</th>
                  <th scope="col" style={{ color: 'var(--ink)' }}>
                    Blip (Windows 11)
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
        </div>
      </section>

      {/* DIRECT ANSWERS / FAQ (AEO & GEO) */}
      <section aria-labelledby="faq-heading" style={{ padding: '24px 0 48px' }}>
        <div className="web-container">
          <div style={{ marginBottom: 22 }}>
            <h2 id="faq-heading" className="display-xl" style={{ marginBottom: 8 }}>
              Frequently asked questions.
            </h2>
            <p className="caption-text" style={{ fontSize: 14 }}>
              Clear answers about local OCR, privacy guarantees, AI keys, and Windows 11 system overhead.
            </p>
          </div>
          <div className="two-col-grid">
            {FAQ_ITEMS.map((item) => (
              <article key={item.question} className="framer-card">
                <h3 className="headline-sm" style={{ marginBottom: 8 }}>
                  {item.question}
                </h3>
                <p className="body-text" style={{ fontSize: 14, color: 'rgba(255,255,255,0.78)' }}>
                  {item.answer}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* RESOURCE BUDGET & FINAL DOWNLOAD CTA */}
      <section style={{ padding: '24px 0 32px' }}>
        <div className="web-container">
          <div className="framer-card" style={{ padding: 32, borderRadius: 'var(--rounded-xxl)' }}>
            <div className="two-col-grid" style={{ alignItems: 'center', gap: 28 }}>
              <div>
                <h2 className="display-xl" style={{ fontSize: 'clamp(30px, 4vw, 44px)', marginBottom: 14 }}>
                  Light on your laptop. Serious about privacy.
                </h2>
                <p className="body-text" style={{ color: 'var(--ink-muted)', marginBottom: 24 }}>
                  Built with Electron, SQLite (WASM), and local redaction for Windows 11. Inspect every redacted
                  payload before it leaves your machine, or wipe all local data in one click.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                  <a href={DIRECT_INSTALLER_URL} className="btn-primary">
                    <Download size={16} /> Download Blip v1.0.0 (.exe)
                  </a>
                  <button type="button" onClick={() => onNavigate('/privacy')} className="btn-secondary">
                    <Lock size={14} /> Read Privacy Promise
                  </button>
                </div>
              </div>

              <div className="two-col-grid" style={{ gap: 12 }}>
                <div className="framer-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                  <Cpu size={18} color="var(--accent-blue)" style={{ marginBottom: 10 }} />
                  <div className="tnum" style={{ fontSize: 22, fontWeight: 600 }}>
                    &lt; 5% CPU
                  </div>
                  <div className="caption-text">Lightweight 5s active window loop</div>
                </div>
                <div className="framer-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                  <HardDrive size={18} color="#a855f7" style={{ marginBottom: 10 }} />
                  <div className="tnum" style={{ fontSize: 22, fontWeight: 600 }}>
                    &lt; 400 MB RAM
                  </div>
                  <div className="caption-text">Idle OCR unloads automatically</div>
                </div>
                <div className="framer-card" style={{ background: 'var(--canvas)', padding: 18 }}>
                  <ShieldCheck size={18} color="var(--semantic-success)" style={{ marginBottom: 10 }} />
                  <div style={{ fontSize: 22, fontWeight: 600 }}>0 Disk Images</div>
                  <div className="caption-text">Screenshots stay strictly in RAM</div>
                </div>
                <div className="framer-card" style={{ background: 'var(--canvas)', padding: 18 }}>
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
        </div>
      </section>
    </main>
  );
};
