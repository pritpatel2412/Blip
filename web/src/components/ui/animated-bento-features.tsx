import * as React from 'react';
import { Code2, FileText, Globe, Headphones, Layers, Terminal } from 'lucide-react';

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export type BentoFeatureKey = 'connect' | 'performance' | 'action' | 'assets' | 'flow';

export interface BentoFeatureCopy {
  title: string;
  description: string;
}

export interface BentoFeaturesProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  /** Section headline */
  heading?: React.ReactNode;
  /** Override the copy of any card */
  features?: Partial<Record<BentoFeatureKey, BentoFeatureCopy>>;
  /** Accent color used by every illustration (defaults to MeetBlip #0099ff) */
  accent?: string;
  /** Brand mark shown on highlighted tiles (defaults to Blip logo) */
  logo?: React.ReactNode;
  /** Label next to the pulsing dot on the gauge card */
  liveLabel?: string;
  /** Label of the button on the action card */
  actionLabel?: string;
  /** Five chip labels on the flow card */
  flowLabels?: [string, string, string, string, string];
  /** Font stack for headline and card titles */
  fontFamily?: string;
}

const DEFAULT_COPY: Record<BentoFeatureKey, BentoFeatureCopy> = {
  connect: {
    title: 'Every app & call, understood',
    description:
      'Code editors, browsers, docs, and active calls via local HKCU ConsentStore—zero audio or cloud tracking.',
  },
  performance: {
    title: "Focus score that's honest",
    description:
      'Computed locally in SQLite with alt-tab smoothing, neutral meetings, and scrubbable Day Replay fixes.',
  },
  action: {
    title: 'OpenUI recap & sprints in one click',
    description:
      'Start 25/50m sprints or generate an AST-validated OpenUI nightly recap with Under the hood DSL inspection.',
  },
  assets: {
    title: '10 buddies, 80 custom poses',
    description:
      'Pick Mochi, Yuzu, Pip, Boba, or Minty — crisp pixel sprites anchored cleanly on your Windows 11 taskbar.',
  },
  flow: {
    title: 'Runs quietly offline at 1.88% CPU',
    description:
      'Window-rect WinRT & bundled Tesseract OCR stay strictly in RAM with narrow desktop skip and Battery Saver.',
  },
};

const STYLES = `
.bf-root {
  position: relative;
  width: 100%;
  padding: 28px 0 44px;
  color: var(--ink, #ffffff);
}
.bf-frame {
  max-width: 1120px;
  margin: 0 auto;
  border-radius: 28px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: #0b0b0e;
  padding: 44px 28px 28px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}
.bf-heading {
  max-width: 680px;
  margin: 0 auto;
  text-align: center;
  font-size: clamp(28px, 3.8vw, 42px);
  font-weight: 600;
  line-height: 1.08;
  letter-spacing: -0.025em;
  color: #ffffff;
}
.bf-grid {
  margin-top: 36px;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 14px;
}
.bf-card {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 22px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: var(--surface-1, #111114);
  color: #ffffff;
  transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.22s ease, background 0.22s ease;
}
.bf-card:hover {
  transform: translateY(-2px);
  border-color: rgba(255, 255, 255, 0.16);
}
.bf-card--narrow {
  grid-column: span 2 / span 2;
}
.bf-card--wide {
  grid-column: span 3 / span 3;
}
.bf-art {
  position: relative;
  width: 100%;
  overflow: hidden;
}
.bf-art--narrow { height: 196px; }
.bf-art--wide { height: 210px; }
.bf-copy {
  position: relative;
  padding: 4px 22px 22px;
}
.bf-card-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: -0.015em;
  color: #ffffff;
}
.bf-card-desc {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--ink-muted, #999999);
}

/* Flat core icon tile (zero gradient sheen) */
.bf-accent-tile {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bf-accent, #0099ff);
  border: 1px solid rgba(255, 255, 255, 0.24);
  box-shadow: 0 12px 26px -10px rgba(0, 153, 255, 0.45);
}

/* Connect marquee */
.bf-connect-track-wrap {
  position: absolute;
  inset: 0;
  mask-image: linear-gradient(90deg, transparent 0%, #000 16%, #000 calc(50% - 62px), transparent calc(50% - 54px), transparent calc(50% + 54px), #000 calc(50% + 62px), #000 84%, transparent 100%);
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 16%, #000 calc(50% - 62px), transparent calc(50% - 54px), transparent calc(50% + 54px), #000 calc(50% + 62px), #000 84%, transparent 100%);
}
.bf-connect-rail {
  position: absolute;
  left: 50%;
  top: 50%;
}
.bf-connect-row {
  display: flex;
  align-items: center;
}
.bf-app-chip {
  width: 50px;
  height: 50px;
  border-radius: 14px;
  background: #1a1a1f;
  border: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.bf-halo-center {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
}
.bf-halo-ring {
  position: absolute;
  left: 50%;
  top: 50%;
  border: 1px solid rgba(0, 153, 255, 0.22);
  background: rgba(0, 153, 255, 0.08);
}

/* Gauge */
.bf-gauge-top {
  position: absolute;
  left: 18px;
  right: 18px;
  top: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.85);
}
.bf-live-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.bf-dot-wrap {
  position: relative;
  width: 9px;
  height: 9px;
  display: inline-flex;
}
.bf-dot-ping {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: var(--bf-accent, #0099ff);
}
.bf-dot-solid {
  position: relative;
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: var(--bf-accent, #0099ff);
}
.bf-score-pill {
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(0, 153, 255, 0.14);
  border: 1px solid rgba(0, 153, 255, 0.3);
  color: #7ccbff;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.bf-gauge-svg-wrap {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  justify-content: center;
}

/* Action button + cursor */
.bf-action-stage {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.bf-action-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 18px;
  border-radius: 999px;
  background: var(--bf-accent, #0099ff);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  border: 1px solid rgba(255, 255, 255, 0.22);
  user-select: none;
}
.bf-action-ripple {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  border: 2px solid var(--bf-accent, #0099ff);
}

/* Assets floating companion tokens */
.bf-assets-stage {
  position: absolute;
  inset: 0;
}
.bf-token-ring-backdrop {
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translate(-50%, 52%);
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: #141419;
}
.bf-token-bubble {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  border-radius: 999px;
  background: #1a1a21;
  border: 2px solid #111114;
  box-shadow: 0 8px 18px -6px rgba(0, 0, 0, 0.55);
  overflow: hidden;
}

@keyframes bf-ping { 0% { transform: scale(1); opacity: .65 } 75%, 100% { transform: scale(2.4); opacity: 0 } }
@keyframes bf-halo { 0%, 100% { transform: scale(1); opacity: 1 } 50% { transform: scale(1.08); opacity: .55 } }
@keyframes bf-float { 0%, 100% { transform: translateY(0) rotate(var(--bf-r, 0deg)) } 50% { transform: translateY(-7px) rotate(calc(var(--bf-r, 0deg) + 5deg)) } }
@keyframes bf-dash { from { stroke-dashoffset: 116 } to { stroke-dashoffset: 0 } }
@keyframes bf-breathe { 0%, 100% { transform: scale(1); opacity: 1 } 50% { transform: scale(1.05); opacity: .82 } }
@keyframes bf-cursor {
  0% { transform: translate(116px, 78px); opacity: 0 }
  10% { opacity: 1 }
  38%, 42% { transform: translate(44px, 8px) scale(1) }
  46% { transform: translate(44px, 8px) scale(.84) }
  52%, 68% { transform: translate(44px, 8px) scale(1); opacity: 1 }
  100% { transform: translate(120px, 72px); opacity: 0 }
}
@keyframes bf-press { 0%, 43% { transform: scale(1) } 47% { transform: scale(.95) } 57%, 100% { transform: scale(1) } }
@keyframes bf-ripple { 0%, 45% { transform: scale(1); opacity: 0 } 47% { opacity: .65 } 72%, 100% { transform: scale(1.28, 1.75); opacity: 0 } }

.bf-root [data-bf-anim] { animation-play-state: paused; }
.bf-root[data-inview="true"] [data-bf-anim] { animation-play-state: running; }
.bf-origin { transform-box: fill-box; transform-origin: center; }

@media (prefers-reduced-motion: reduce) {
  .bf-root [data-bf-anim] { animation: none !important; }
  .bf-root [data-bf-enter] { transition: none !important; opacity: 1 !important; transform: none !important; }
}

@media (max-width: 960px) {
  .bf-grid {
    grid-template-columns: 1fr;
  }
  .bf-card--narrow,
  .bf-card--wide {
    grid-column: span 1 / span 1;
  }
  .bf-frame {
    padding: 32px 16px 18px;
  }
}
`;

function DefaultBlipMark() {
  return (
    <img
      src="/assets/brand/blip-logo-64.webp"
      alt=""
      width={36}
      height={36}
      style={{ width: 38, height: 38, borderRadius: 10, objectFit: 'contain' }}
    />
  );
}

/* ------------------------------- 1 · connected apps ------------------------------- */

const APP_GLYPHS: Array<{ icon: React.ReactNode; color: string }> = [
  { icon: <Code2 size={22} color="#38bdf8" />, color: '#38bdf8' },
  { icon: <Globe size={22} color="#a78bfa" />, color: '#a78bfa' },
  { icon: <Terminal size={22} color="#34d399" />, color: '#34d399' },
  { icon: <FileText size={22} color="#fbbf24" />, color: '#fbbf24' },
  { icon: <Layers size={22} color="#fb923c" />, color: '#fb923c' },
  { icon: <Headphones size={22} color="#f472b6" />, color: '#f472b6' },
];

const TILE = 50;
const STEP = 86;

function ConnectArt({ logo }: { logo: React.ReactNode }) {
  const n = APP_GLYPHS.length;
  const keyframes = React.useMemo(() => {
    let kf = '';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 100;
      const b = ((i + 0.6) / n) * 100;
      kf += `${a.toFixed(3)}%, ${b.toFixed(3)}% { transform: translateX(${-i * STEP}px); } `;
    }
    kf += `100% { transform: translateX(${-n * STEP}px); }`;
    return `@keyframes bf-track { ${kf} }`;
  }, [n]);
  const tiles = [...APP_GLYPHS, ...APP_GLYPHS, ...APP_GLYPHS, ...APP_GLYPHS];

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <style>{keyframes}</style>
      <div className="bf-connect-track-wrap">
        <div
          className="bf-connect-rail"
          style={{ marginLeft: -(n * STEP + TILE / 2), marginTop: -TILE / 2 }}
        >
          <div
            data-bf-anim
            className="bf-connect-row"
            style={{
              gap: STEP - TILE,
              animation: `bf-track ${n * 1.9}s cubic-bezier(.7,0,.25,1) infinite`,
            }}
          >
            {tiles.map((item, i) => (
              <div key={i} className="bf-app-chip">
                {item.icon}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bf-halo-center">
        <span
          data-bf-anim
          className="bf-halo-ring"
          style={{
            marginLeft: -60,
            marginTop: -60,
            width: 120,
            height: 120,
            borderRadius: 32,
            animation: 'bf-halo 3.2s ease-in-out infinite',
          }}
        />
        <span
          data-bf-anim
          className="bf-halo-ring"
          style={{
            marginLeft: -48,
            marginTop: -48,
            width: 96,
            height: 96,
            borderRadius: 26,
            animation: 'bf-halo 3.2s ease-in-out .35s infinite',
          }}
        />
        <div
          className="bf-accent-tile"
          style={{ width: 76, height: 76, borderRadius: 22 }}
        >
          {logo}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------- 2 · live focus gauge ----------------------------------- */

const GAUGE = { cx: 130, cy: 132, r: 90, segments: 5 };

function gaugePoint(deg: number, r: number) {
  const a = (deg * Math.PI) / 180;
  return [GAUGE.cx + r * Math.cos(a), GAUGE.cy + r * Math.sin(a)] as const;
}

function useTween(target: number, ms = 900) {
  const [value, setValue] = React.useState(target);
  const current = React.useRef(target);
  React.useEffect(() => {
    const from = current.current;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min((now - start) / ms, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      current.current = from + (target - from) * eased;
      setValue(current.current);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

function GaugeArt({ value, liveLabel }: { value: number; liveLabel: string }) {
  const shown = useTween(value);
  const span = 180 / GAUGE.segments;
  const shades = ['#1e3a5f', '#0284c7', '#0099ff', '#38bdf8', '#93c5fd'];

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div className="bf-gauge-top">
        <span className="bf-live-badge">
          <span className="bf-dot-wrap">
            <span
              data-bf-anim
              className="bf-dot-ping"
              style={{ animation: 'bf-ping 1.8s cubic-bezier(0,0,.2,1) infinite' }}
            />
            <span className="bf-dot-solid" />
          </span>
          {liveLabel}
        </span>
        <span className="bf-score-pill">{Math.round(shown * 100)} / 100</span>
      </div>

      <div className="bf-gauge-svg-wrap">
        <svg viewBox="0 0 260 150" style={{ width: 274, maxWidth: '94%' }} aria-hidden>
          {shades.map((color, i) => {
            const a0 = 180 + i * span + 1.4;
            const a1 = 180 + (i + 1) * span - 1.4;
            const [x0, y0] = gaugePoint(a0, GAUGE.r);
            const [x1, y1] = gaugePoint(a1, GAUGE.r);
            const lit = value * GAUGE.segments > i + 0.15;
            return (
              <path
                key={i}
                d={`M${x0} ${y0} A${GAUGE.r} ${GAUGE.r} 0 0 1 ${x1} ${y1}`}
                fill="none"
                strokeWidth="28"
                style={{
                  stroke: color,
                  opacity: lit ? 1 : 0.22,
                  transition: 'opacity .7s ease',
                }}
              />
            );
          })}

          <path
            d={`M${GAUGE.cx - 68} ${GAUGE.cy} A68 68 0 0 1 ${GAUGE.cx + 68} ${GAUGE.cy} Z`}
            fill="#15151a"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
          />
          {Array.from({ length: 13 }, (_, i) => {
            const [x0, y0] = gaugePoint(180 + i * 15, 60);
            const [x1, y1] = gaugePoint(180 + i * 15, i % 3 === 0 ? 52 : 56);
            return (
              <line
                key={i}
                x1={x0}
                y1={y0}
                x2={x1}
                y2={y1}
                stroke="#ffffff"
                strokeOpacity={i % 3 === 0 ? 0.38 : 0.16}
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            );
          })}
          <path
            d={`M${GAUGE.cx - 34} ${GAUGE.cy} A34 34 0 0 1 ${GAUGE.cx + 34} ${GAUGE.cy} Z`}
            fill="#111114"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="1"
          />

          <g transform={`translate(${GAUGE.cx} ${GAUGE.cy})`}>
            <g
              style={{
                transform: `rotate(${-90 + value * 180}deg)`,
                transition: 'transform 1.2s cubic-bezier(.3,1.5,.5,1)',
              }}
            >
              <path d="M-4.2 0 L-1 -80 Q0 -83 1 -80 L4.2 0 Z" fill="#ffffff" fillOpacity=".92" />
            </g>
            <circle r="8.5" fill="#111114" stroke="#ffffff" strokeOpacity=".85" strokeWidth="2.8" />
          </g>
        </svg>
      </div>
    </div>
  );
}

/* ---------------------------------- 3 · one-click sprint ---------------------------------- */

function ActionArt({ label }: { label: string }) {
  const loop = '4.4s';
  return (
    <div className="bf-action-stage">
      <div style={{ position: 'relative' }}>
        <span
          data-bf-anim
          className="bf-action-ripple"
          style={{ animation: `bf-ripple ${loop} ease-out infinite` }}
        />
        <div
          data-bf-anim
          className="bf-action-pill"
          style={{ animation: `bf-press ${loop} ease-in-out infinite` }}
        >
          <svg
            viewBox="0 0 20 20"
            style={{ width: 17, height: 17 }}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            aria-hidden
          >
            <circle cx="10" cy="10" r="7.5" />
            <path d="M10 6v4l2.8 1.8" strokeLinecap="round" />
          </svg>
          {label}
        </div>
        <svg
          data-bf-anim
          viewBox="0 0 24 24"
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: 24,
            height: 24,
            animation: `bf-cursor ${loop} cubic-bezier(.5,0,.2,1) infinite`,
            transformOrigin: '2px 2px',
          }}
          aria-hidden
        >
          <path
            d="M4 2.5 19.5 11l-6.8 1.9L10 19.8z"
            fill="#ffffff"
            stroke="#050507"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

/* ------------------------------------ 4 · companion box ------------------------------------ */

const PET_TOKENS: Array<{ x: number; y: number; size: number; id: string; accent: string; r: number; d: number }> = [
  { x: -132, y: -96, size: 42, id: 'cat', accent: '#f472b6', r: -10, d: 4.6 },
  { x: -82, y: -142, size: 38, id: 'capybara', accent: '#fb923c', r: 8, d: 5.4 },
  { x: -24, y: -124, size: 48, id: 'axolotl', accent: '#ff70a6', r: -4, d: 5.0 },
  { x: 38, y: -152, size: 40, id: 'dragon', accent: '#34d399', r: 10, d: 4.3 },
  { x: 88, y: -128, size: 44, id: 'boba', accent: '#fbbf24', r: -8, d: 5.7 },
  { x: 134, y: -106, size: 40, id: 'mushroom', accent: '#60a5fa', r: 12, d: 4.9 },
];

function AssetsArt({ seen }: { seen: boolean }) {
  return (
    <div className="bf-assets-stage">
      <div
        data-bf-anim
        style={{
          position: 'absolute',
          inset: 0,
          animation: 'bf-breathe 6s ease-in-out infinite',
          transformOrigin: '50% 100%',
        }}
      >
        <span className="bf-token-ring-backdrop" style={{ width: 390, height: 390 }} />
        <span className="bf-token-ring-backdrop" style={{ width: 300, height: 300, background: '#16161c' }} />
        <span className="bf-token-ring-backdrop" style={{ width: 210, height: 210, background: '#111114' }} />
      </div>

      <div style={{ position: 'absolute', bottom: 0, left: '50%', zIndex: 10 }}>
        {PET_TOKENS.map((pet, i) => (
          <div
            key={pet.id}
            data-bf-enter
            style={{
              position: 'absolute',
              left: pet.x - pet.size / 2,
              top: pet.y - pet.size / 2,
              width: pet.size,
              height: pet.size,
              opacity: seen ? 1 : 0,
              transform: seen
                ? 'translate(0, 0) scale(1)'
                : `translate(${-pet.x * 0.75}px, ${-pet.y - 8}px) scale(.25)`,
              transition: `transform .9s cubic-bezier(.3,1.45,.5,1) ${0.3 + i * 0.08}s, opacity .4s ease ${0.3 + i * 0.08}s`,
            }}
          >
            <div
              data-bf-anim
              className="bf-token-bubble"
              style={{
                ['--bf-r' as string]: `${pet.r}deg`,
                borderColor: pet.accent,
                animation: `bf-float ${pet.d}s ease-in-out ${-i * 0.7}s infinite`,
              }}
            >
              <img
                src={`/assets/pets/${pet.id}/idle.webp`}
                alt=""
                width={pet.size - 8}
                height={pet.size - 8}
                style={{ width: pet.size - 8, height: pet.size - 8, objectFit: 'contain' }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Flat architectural tray box */}
      <svg
        viewBox="0 0 240 132"
        style={{
          position: 'absolute',
          bottom: -22,
          left: '50%',
          width: 230,
          transform: 'translateX(-50%)',
          zIndex: 20,
        }}
        stroke="rgba(255,255,255,0.14)"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M52 30h136l10 18H42z" fill="#0b0b0e" />
        <path d="M42 48 16 40l12-20 24 10z" fill="#18181e" />
        <path d="M198 48l28-14-14-20-24 16z" fill="#18181e" />
        <rect x="42" y="48" width="156" height="86" fill="#14141a" />
      </svg>
    </div>
  );
}

/* ------------------------------------ 5 · local data flow ------------------------------------ */

const FLOW: Array<{ chip?: { x: number; y: number; w: number; color: string }; d: string; dot: [number, number] }> = [
  { chip: { x: 24, y: 50, w: 102, color: '#38bdf8' }, d: 'M126 62H150Q160 62 160 72V84Q160 94 170 94H196', dot: [126, 62] },
  { chip: { x: 316, y: 26, w: 104, color: '#a78bfa' }, d: 'M316 38H300Q290 38 290 48V78Q290 88 280 88H264', dot: [316, 38] },
  { chip: { x: 344, y: 96, w: 94, color: '#0099ff' }, d: 'M344 108H264', dot: [344, 108] },
  { chip: { x: 318, y: 160, w: 102, color: '#34d399' }, d: 'M318 172H300Q290 172 290 162V138Q290 128 280 128H264', dot: [318, 172] },
  { chip: { x: 26, y: 150, w: 100, color: '#fb923c' }, d: 'M126 162H150Q160 162 160 152V132Q160 122 170 122H196', dot: [126, 162] },
  { d: 'M150 20H220Q230 20 230 30V74', dot: [150, 20] },
  { d: 'M84 108H196', dot: [84, 108] },
];

function FlowArt({ labels, logo }: { labels: string[]; logo: React.ReactNode }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 12px' }}>
      <svg viewBox="0 0 460 210" style={{ width: '100%', maxWidth: 460 }} aria-hidden>
        {FLOW.map((item, i) => (
          <g key={i}>
            <path d={item.d} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" strokeLinecap="round" />
            <path
              data-bf-anim
              d={item.d}
              fill="none"
              pathLength={100}
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="11 100"
              style={{
                stroke: 'var(--bf-accent, #0099ff)',
                animation: `bf-dash ${2.6 + (i % 3) * 0.5}s linear ${-i * 0.55}s infinite`,
              }}
            />
            <circle cx={item.dot[0]} cy={item.dot[1]} r="3" fill="#111114" stroke="rgba(255,255,255,0.32)" strokeWidth="1.5" />
          </g>
        ))}

        {FLOW.map((item, i) =>
          item.chip ? (
            <g key={`chip-${i}`}>
              <rect
                x={item.chip.x}
                y={item.chip.y}
                width={item.chip.w}
                height="24"
                rx="12"
                fill="#17171c"
                stroke="rgba(255,255,255,0.1)"
              />
              <text
                x={item.chip.x + item.chip.w / 2}
                y={item.chip.y + 12.5}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="11"
                fontWeight="500"
                fill={item.chip.color}
              >
                {labels[i]}
              </text>
            </g>
          ) : null
        )}

        <rect
          data-bf-anim
          x="184"
          y="62"
          width="92"
          height="92"
          rx="26"
          className="bf-origin"
          style={{ fill: 'rgba(0, 153, 255, 0.14)', animation: 'bf-halo 3.2s ease-in-out infinite' }}
        />
        <rect x="196" y="74" width="68" height="68" rx="19" fill="var(--bf-accent, #0099ff)" />
        <rect x="196.5" y="74.5" width="67" height="67" rx="18.5" fill="none" stroke="rgba(255,255,255,0.35)" />
        <foreignObject x="196" y="74" width="68" height="68">
          <div style={{ display: 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
            {logo}
          </div>
        </foreignObject>
      </svg>
    </div>
  );
}

/* -------------------------------------- component -------------------------------------- */

const GAUGE_SEQUENCE = [0.84, 0.72, 0.94, 0.88];

export function BentoFeatures({
  heading = (
    <>
      One taskbar buddy for deep,
      <br />
      private focus
    </>
  ),
  features,
  accent = '#0099ff',
  logo,
  liveLabel = 'Live focus',
  actionLabel = 'Start 25m sprint',
  flowLabels = ['Win32 Title', 'Window OCR', 'Consent Call', 'Day Replay', 'OpenUI Recap'],
  fontFamily = 'var(--font-sans, "Inter", system-ui, sans-serif)',
  className,
  style,
  ...props
}: BentoFeaturesProps) {
  const ref = React.useRef<HTMLElement>(null);
  const [inView, setInView] = React.useState(false);
  const [seen, setSeen] = React.useState(false);
  const [gauge, setGauge] = React.useState(0.84);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
        if (entry.isIntersecting) setSeen(true);
      },
      { threshold: 0.12 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  React.useEffect(() => {
    if (!inView) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let i = 0;
    const first = window.setTimeout(() => setGauge(GAUGE_SEQUENCE[0]), 350);
    if (still) return () => window.clearTimeout(first);
    const id = window.setInterval(() => {
      i = (i + 1) % GAUGE_SEQUENCE.length;
      setGauge(GAUGE_SEQUENCE[i]);
    }, 2700);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [inView]);

  const copy = { ...DEFAULT_COPY, ...features };
  const mark = logo ?? <DefaultBlipMark />;

  const enter = (index: number): React.HTMLAttributes<HTMLElement> & { 'data-bf-enter': true } => ({
    'data-bf-enter': true,
    style: {
      opacity: seen ? 1 : 0,
      transform: seen ? 'none' : 'translateY(16px)',
      transition: `opacity .6s ease ${index * 0.07}s, transform .7s cubic-bezier(.16,1,.3,1) ${index * 0.07}s`,
    },
  });

  const cards: Array<{ key: BentoFeatureKey; wide: boolean; art: React.ReactNode }> = [
    { key: 'connect', wide: false, art: <ConnectArt logo={mark} /> },
    { key: 'performance', wide: false, art: <GaugeArt value={gauge} liveLabel={liveLabel} /> },
    { key: 'action', wide: false, art: <ActionArt label={actionLabel} /> },
    { key: 'assets', wide: true, art: <AssetsArt seen={seen} /> },
    { key: 'flow', wide: true, art: <FlowArt labels={flowLabels} logo={mark} /> },
  ];

  return (
    <section
      ref={ref}
      data-inview={inView}
      className={cn('bf-root', className)}
      style={{ ['--bf-accent' as string]: accent, ...style }}
      {...props}
    >
      <style>{STYLES}</style>
      <div className="web-container">
        <div className="bf-frame">
          <h2
            {...enter(0)}
            className="bf-heading"
            style={{ ...enter(0).style, fontFamily }}
          >
            {heading}
          </h2>

          <div className="bf-grid">
            {cards.map((card, i) => (
              <article
                key={card.key}
                {...enter(i + 1)}
                className={cn('bf-card', card.wide ? 'bf-card--wide' : 'bf-card--narrow')}
              >
                <div className={cn('bf-art', card.wide ? 'bf-art--wide' : 'bf-art--narrow')}>
                  {card.art}
                </div>
                <div className="bf-copy">
                  <h3 className="bf-card-title" style={{ fontFamily }}>
                    {copy[card.key].title}
                  </h3>
                  <p className="bf-card-desc">{copy[card.key].description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default BentoFeatures;
