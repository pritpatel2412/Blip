import React from 'react';
import { Target, Clock, Sparkles, VolumeX, Layers, Download, ArrowRight, ShieldCheck, CalendarDays, History } from 'lucide-react';
import { APP_VERSION, COMPANIONS, DIRECT_INSTALLER_URL } from '../data/companions';
import type { WebRoute } from '../components/Navbar';
import { ScrollReveal } from '../components/Motion';

interface FeaturesPageProps {
  onNavigate: (route: WebRoute) => void;
}

const PET_STATES = [
  { state: 'idle', trigger: 'Baseline presence docked cleanly flush on your taskbar.' },
  { state: 'focused', trigger: 'Enters automatically after 5+ minutes of continuous on-goal activity.' },
  { state: 'thinking', trigger: 'Pulses briefly while local rules or OCR inspect a newly opened app.' },
  { state: 'celebrate', trigger: 'Celebrates sprint completions, completed goals, or triple-tap headpats.' },
  { state: 'distracted', trigger: 'Shows a gentle nudge after exceeding your off-goal drift threshold (10m default).' },
  { state: 'alert', trigger: 'Signals attention when a sprint milestone finishes.' },
  { state: 'sleepy', trigger: 'Winds down gently during late-night sessions.' },
  { state: 'sleeping', trigger: 'Enters rest state automatically when system idle exceeds threshold.' }
];

export const FeaturesPage: React.FC<FeaturesPageProps> = ({ onNavigate }) => {
  return (
    <main style={{ padding: '56px 0 32px' }}>
      <div className="web-container" style={{ maxWidth: 960 }}>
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
          <span style={{ color: 'var(--ink)' }}>Features</span>
        </nav>

        <header className="framer-spotlight-blue spotlight-lift hero-stagger-1" style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9, marginBottom: 8 }}>
            WINDOWS 11 FOCUS ARCHITECTURE · 10 COMPANIONS
          </div>
          <h1 className="display-xl" style={{ marginBottom: 12 }}>
            MeetBlip (Blip Desktop) Features on Your Taskbar.
          </h1>
          <p className="body-text" style={{ maxWidth: 680, color: 'rgba(255,255,255,0.9)', marginBottom: 22 }}>
            MeetBlip (Blip Desktop) v{APP_VERSION} pairs passive local activity tracking with 10 pixel companions,
            25/50m sprints, ConsentStore call awareness, scrubbable Day Replay, Year in Blips heatmaps, and generative
            OpenUI nightly recaps on Windows 11.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <a href={DIRECT_INSTALLER_URL} className="btn-primary">
              <Download size={16} /> Download Blip v{APP_VERSION}
            </a>
            <button type="button" onClick={() => onNavigate('/how-it-works')} className="btn-translucent">
              How It Works <ArrowRight size={14} />
            </button>
          </div>
        </header>

        <section className="two-col-grid hero-stagger-2" style={{ marginBottom: 28 }}>
          <article className="framer-card framer-card-hover">
            <Target size={18} color="var(--accent-blue)" style={{ marginBottom: 12 }} />
            <h2 className="headline-sm" style={{ marginBottom: 8 }}>
              Morning Goals &amp; Drift Detection
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
              Pin 1 to 3 daily goals tagged by category (coding, writing, learning, communication, admin) and optional
              app names. When continuous off-goal activity passes your threshold (10 minutes default), Blip delivers a
              warm, bounded nudge—capped at 6 per day by default.
            </p>
          </article>

          <article className="framer-card framer-card-hover">
            <VolumeX size={18} color="#22c55e" style={{ marginBottom: 12 }} />
            <h2 className="headline-sm" style={{ marginBottom: 8 }}>
              ConsentStore Call &amp; Fullscreen Suppression
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
              Reads cached local Windows <code style={{ color: 'var(--ink)' }}>HKCU</code> mic/camera session flags
              paired with Zoom, Teams, and Meet title fallbacks to mark calls as neutral{' '}
              <strong style={{ color: 'var(--ink)' }}>Meetings</strong>, silence drift nudges, and never log audio or
              transcripts. Also pauses automatically on fullscreen apps, lock/UAC, or{' '}
              <code style={{ color: 'var(--ink)' }}>Ctrl+Alt+P</code>.
            </p>
          </article>

          <article className="framer-card framer-card-hover">
            <Clock size={18} color="#fb923c" style={{ marginBottom: 12 }} />
            <h2 className="headline-sm" style={{ marginBottom: 8 }}>
              25m/50m Sprints &amp; Instant Template Nudges
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
              Start a 25-minute or 50-minute focus sprint from the taskbar companion menu, tray icon, or Dashboard. Drift
              alerts fire instantaneously (&lt;5 ms) using local companion templates with zero blocking LLM calls.
            </p>
          </article>

          <article className="framer-card framer-card-hover">
            <Sparkles size={18} color="#a855f7" style={{ marginBottom: 12 }} />
            <h2 className="headline-sm" style={{ marginBottom: 8 }}>
              Generative OpenUI Nightly Recap &amp; Share PNG
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
              &ldquo;Blip Draws Your Day&rdquo; renders a lazy-loaded OpenUI component tree validated against host
              SQLite aggregates (plus an <strong style={{ color: 'var(--ink)' }}>Under the hood</strong> DSL inspector,
              one-click <code style={{ color: 'var(--ink)' }}>@SetFirstStep</code> tomorrow planning, offline deterministic
              templates, and an allowlisted Share PNG card).
            </p>
          </article>

          <article className="framer-card framer-card-hover">
            <History size={18} color="#38bdf8" style={{ marginBottom: 12 }} />
            <h2 className="headline-sm" style={{ marginBottom: 8 }}>
              Scrubbable Day Replay &amp; 300 Local Rules
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
              Play back your workday over ~20 seconds, fix any segment in one click (
              <strong style={{ color: 'var(--ink)' }}>On-goal / Off-goal / Meeting</strong> with 10s Undo) reusing
              up to 300 personal rules, and keep sensitive chat/mail/finance apps on the Capture/OCR denylist.
            </p>
          </article>

          <article className="framer-card framer-card-hover">
            <CalendarDays size={18} color="#FF6B4A" style={{ marginBottom: 12 }} />
            <h2 className="headline-sm" style={{ marginBottom: 8 }}>
              Year in Blips, Battery Saver &amp; Demo Mode
            </h2>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)' }}>
              Inspect 53 weeks of companion-themed focus heatmaps offline, scale capture (1.5x) &amp; OCR (2x) intervals
              automatically on battery via <code style={{ color: 'var(--ink)' }}>powerMonitor</code>, or test safely
              in isolated in-memory Demo Mode (<code style={{ color: 'var(--ink)' }}>BLIP_DEMO=1</code>).
            </p>
          </article>
        </section>

        <ScrollReveal>
          <section className="framer-card" style={{ marginBottom: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Layers size={18} color="var(--accent-blue)" />
              <h2 className="headline-sm">8-State Companion State Machine ({COMPANIONS.length} Characters)</h2>
            </div>
            <p className="body-text" style={{ fontSize: 14, color: 'var(--ink-muted)', marginBottom: 18 }}>
              Every buddy responds across 8 custom pixel poses (80 total sprites) without distracting alerts: tap for
              +1 mood, triple-tap to celebrate, double-click to hop safely along the taskbar (clamped within your
              screen bounds at 100%–150%+ DPI scaling), drag cleanly, or press{' '}
              <code style={{ color: 'var(--ink)' }}>Ctrl+Alt+R</code> anytime to re-anchor to the taskbar.
            </p>
            <div className="two-col-grid" style={{ gap: 12 }}>
              {PET_STATES.map((item) => (
                <div
                  key={item.state}
                  style={{
                    background: 'var(--canvas)',
                    border: '1px solid var(--hairline-soft)',
                    borderRadius: 'var(--rounded-md)',
                    padding: '12px 14px'
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 600, textTransform: 'capitalize', marginBottom: 4 }}>
                    {item.state}
                  </div>
                  <div className="caption-text" style={{ fontSize: 12 }}>
                    {item.trigger}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </ScrollReveal>

        <ScrollReveal>
          <section className="framer-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 18 }}>
            <div>
              <h2 className="headline-sm" style={{ marginBottom: 6 }}>
                Verify how Blip handles OCR and redaction under the hood.
              </h2>
              <p className="caption-text" style={{ fontSize: 13 }}>
                Inspect the 5 privacy boundaries from RAM frame capture to optional DPAPI-encrypted AI requests.
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" onClick={() => onNavigate('/how-it-works')} className="btn-secondary">
                <ShieldCheck size={15} /> Read How It Works <ArrowRight size={14} />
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
