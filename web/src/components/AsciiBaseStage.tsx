import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { CompanionInfo, POSE_LABELS } from '../data/companions';
import {
  AsciiAnimStyle,
  AsciiConfig,
  AsciiRenderMode,
  DEFAULT_BASE_ASCII_CONFIG,
  createAsciiScratch,
  paintSourceIntoCanvas,
  renderAsciiFrame,
} from '../lib/asciiRenderer';

interface AsciiBaseStageProps {
  companion: CompanionInfo;
  pose: string;
  onSelectPose: (pose: string) => void;
}

interface ModePreset {
  id: string;
  label: string;
  mode: AsciiRenderMode | 'raw';
  patch?: Partial<AsciiConfig>;
}

const MODE_PRESETS: ModePreset[] = [
  { id: 'base', label: 'Base Dither', mode: 'dither' },
  {
    id: 'characters',
    label: 'ASCII',
    mode: 'characters',
    patch: { renderMode: 'characters', cellSize: 10, contrast: 145, density: 28 },
  },
  {
    id: 'matrix',
    label: 'Matrix',
    mode: 'matrix',
    patch: { renderMode: 'matrix', cellSize: 10, contrast: 150, animStyle: 'wave' },
  },
  {
    id: 'halfblocks',
    label: 'Halfblocks',
    mode: 'halfblocks',
    patch: { renderMode: 'halfblocks', cellSize: 8, contrast: 132 },
  },
  {
    id: 'dots',
    label: 'Dots',
    mode: 'dots',
    patch: { renderMode: 'dots', cellSize: 9, contrast: 155 },
  },
  { id: 'raw', label: 'Sprite', mode: 'raw' },
];

const ANIM_STYLES: AsciiAnimStyle[] = ['pulse', 'wave', 'shimmer', 'ripple', 'flicker'];

const STAGE_W = 460;
const STAGE_H = 264;

export function AsciiBaseStage({
  companion,
  pose,
  onSelectPose,
}: AsciiBaseStageProps): React.ReactElement {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const srcCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchRef = useRef<ReturnType<typeof createAsciiScratch> | null>(null);
  const spriteImgRef = useRef<HTMLImageElement | null>(null);
  const uploadUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [presetId, setPresetId] = useState<string>('base');
  const [config, setConfig] = useState<AsciiConfig>(() => ({ ...DEFAULT_BASE_ASCII_CONFIG }));
  const [rawPassthrough, setRawPassthrough] = useState<boolean>(false);
  const [tuneOpen, setTuneOpen] = useState<boolean>(false);
  const [customPhotoName, setCustomPhotoName] = useState<string | null>(null);

  const [hopOffset, setHopOffset] = useState<number>(0);
  const [tapCount, setTapCount] = useState<number>(0);
  const [xpBurst, setXpBurst] = useState<boolean>(false);
  const [inView, setInView] = useState<boolean>(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0.5,
    y: 0.5,
    active: false,
  });
  const hopRef = useRef<number>(0);
  hopRef.current = hopOffset;

  const activePoseInfo = POSE_LABELS.find((p) => p.id === pose) || POSE_LABELS[0];

  const activeSrc = useMemo(() => {
    if (customPhotoName && uploadUrlRef.current) {
      return uploadUrlRef.current;
    }
    return `/assets/pets/${companion.id}/${pose}.png`;
  }, [companion.id, pose, customPhotoName]);

  // Respect prefers-reduced-motion & pause rAF when offscreen
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onMq);

    const el = hostRef.current;
    let observer: IntersectionObserver | null = null;
    if (el && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) setInView(entry.isIntersecting);
        },
        { threshold: 0.05 }
      );
      observer.observe(el);
    }

    return () => {
      mq.removeEventListener?.('change', onMq);
      observer?.disconnect();
    };
  }, []);

  // Cleanup any uploaded blob URL on unmount
  useEffect(() => {
    return () => {
      if (uploadUrlRef.current) {
        URL.revokeObjectURL(uploadUrlRef.current);
        uploadUrlRef.current = null;
      }
    };
  }, []);

  // Load current sprite / uploaded photo cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) {
        spriteImgRef.current = img;
      }
    };
    img.src = activeSrc;
    return () => {
      cancelled = true;
    };
  }, [activeSrc]);

  // Canvas2D render loop implementing the 8-step Base ASCII / Dither pipeline
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!srcCanvasRef.current) {
      const sc = document.createElement('canvas');
      sc.width = STAGE_W;
      sc.height = STAGE_H;
      srcCanvasRef.current = sc;
    }
    const srcCanvas = srcCanvasRef.current;
    const sctx = srcCanvas.getContext('2d');
    if (!sctx) return;

    if (!scratchRef.current) {
      scratchRef.current = createAsciiScratch();
    }
    const scratch = scratchRef.current;

    let rafId = 0;
    const t0 = performance.now();

    const drawFrame = (nowMs: number) => {
      const timeSec = reducedMotion ? 0 : (nowMs - t0) / 1000;
      paintSourceIntoCanvas(
        sctx,
        STAGE_W,
        STAGE_H,
        spriteImgRef.current,
        companion.accent,
        Boolean(customPhotoName),
        timeSec,
        hopRef.current
      );

      if (rawPassthrough) {
        ctx.clearRect(0, 0, STAGE_W, STAGE_H);
        ctx.drawImage(srcCanvas, 0, 0);
      } else {
        const effectiveCfg: AsciiConfig = reducedMotion
          ? { ...config, animated: false }
          : config;
        renderAsciiFrame(
          ctx,
          srcCanvas,
          STAGE_W,
          STAGE_H,
          effectiveCfg,
          scratch,
          timeSec,
          pointerRef.current
        );
      }
    };

    // Always paint immediately so first frame matches without flicker
    drawFrame(t0);

    const shouldLoop = config.animated && !reducedMotion && inView && !rawPassthrough;
    if (!shouldLoop) return;

    const tick = (now: number) => {
      if (!document.hidden) {
        drawFrame(now);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [config, companion.accent, customPhotoName, inView, rawPassthrough, reducedMotion, pose]);

  const applyPreset = (preset: ModePreset) => {
    setPresetId(preset.id);
    if (preset.mode === 'raw') {
      setRawPassthrough(true);
      return;
    }
    const nextMode: AsciiRenderMode = preset.mode;
    setRawPassthrough(false);
    setConfig((prev) => ({
      ...DEFAULT_BASE_ASCII_CONFIG,
      pfx: prev.pfx,
      tint: companion.accent,
      tintOpacity: prev.tintOpacity,
      ...preset.patch,
      renderMode: nextMode,
    }));
  };

  const resetToBasePreset = () => {
    if (uploadUrlRef.current) {
      URL.revokeObjectURL(uploadUrlRef.current);
      uploadUrlRef.current = null;
    }
    setCustomPhotoName(null);
    setPresetId('base');
    setRawPassthrough(false);
    setConfig({ ...DEFAULT_BASE_ASCII_CONFIG });
  };

  const handleStageClick = () => {
    setTapCount((c) => c + 1);
    setHopOffset(-14);
    setXpBurst(true);
    window.setTimeout(() => setHopOffset(0), 220);
    window.setTimeout(() => setXpBurst(false), 780);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadUrlRef.current) {
      URL.revokeObjectURL(uploadUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    uploadUrlRef.current = url;
    setCustomPhotoName(file.name);
    setRawPassthrough(false);
  };

  const togglePfx = (key: 'scanLines' | 'bloom' | 'chromatic' | 'vignette') => {
    setConfig((prev) => ({
      ...prev,
      pfx: {
        ...prev.pfx,
        [key]: { ...prev.pfx[key], enabled: !prev.pfx[key].enabled },
      },
    }));
  };

  return (
    <div ref={hostRef} className="framer-card ascii-stage-shell">
      {/* Header strip */}
      <div className="ascii-stage-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            className="status-dot"
            style={{ background: companion.accent }}
            aria-hidden="true"
          />
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#fff', lineHeight: 1.2 }}>
              {companion.name}{' '}
              <span style={{ color: 'var(--ink-muted)', fontWeight: 500, fontSize: 13 }}>
                · {activePoseInfo.label}
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-subtle)' }}>
              {customPhotoName
                ? `Canvas2D Base Dither · ${customPhotoName}`
                : activePoseInfo.caption || companion.title}
            </div>
          </div>
        </div>

        <button
          type="button"
          className={`ascii-tune-btn ${tuneOpen ? 'is-active' : ''}`}
          onClick={() => setTuneOpen((v) => !v)}
          aria-expanded={tuneOpen}
        >
          <SlidersHorizontal size={13} aria-hidden="true" />
          <span>Tune Shader</span>
        </button>
      </div>

      {/* Mode preset pills */}
      <div className="ascii-preset-row" role="tablist" aria-label="Canvas render mode">
        {MODE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={presetId === p.id}
            className={`pose-pill ${presetId === p.id ? 'active' : ''}`}
            onClick={() => applyPreset(p)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Interactive Canvas2D Stage (strictly flat dark canvas, zero gradients) */}
      <div
        className="ascii-canvas-viewport"
        role="button"
        tabIndex={0}
        aria-label={`Interactive Base ASCII canvas showing ${companion.name}. Click to interact.`}
        onClick={handleStageClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleStageClick();
          }
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          pointerRef.current = {
            x: (e.clientX - rect.left) / rect.width,
            y: (e.clientY - rect.top) / rect.height,
            active: true,
          };
        }}
        onPointerLeave={() => {
          pointerRef.current.active = false;
        }}
      >
        <canvas
          ref={displayCanvasRef}
          width={STAGE_W}
          height={STAGE_H}
          className="ascii-canvas-el"
        />

        {xpBurst && (
          <div className="ascii-xp-burst" role="status">
            +5 XP · ♥
          </div>
        )}

        <div className="ascii-hud-pill" aria-hidden="true">
          <Sparkles size={11} />
          <span>
            {rawPassthrough
              ? 'PIXEL RAW'
              : `${config.renderMode.toUpperCase()} · ${config.cellSize}px · ${config.animStyle}`}
          </span>
        </div>

        {/* Simulated Windows 11 Taskbar Footer */}
        <div className="ascii-taskbar-strip" aria-hidden="true">
          <div className="ascii-taskbar-brand">
            <img
              src="/assets/brand/blip-logo-64.webp"
              alt=""
              width={14}
              height={14}
              style={{ borderRadius: 4 }}
            />
            <span>Win11 Taskbar · Focus Score 92</span>
          </div>
          <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 500 }}>
            {tapCount > 0 ? `${tapCount} ${tapCount === 1 ? 'hop' : 'hops'}` : 'Hover or click pet'}
          </span>
        </div>
      </div>

      {/* Companion pose switcher */}
      <div className="ascii-pose-footer">
        <div className="pose-pills" style={{ gap: 6 }}>
          {POSE_LABELS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPose(item.id)}
              className={`pose-pill ${pose === item.id ? 'active' : ''}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Collapsible compact shader controls */}
      {tuneOpen && (
        <div className="ascii-tune-drawer">
          <div className="ascii-slider-grid">
            <label className="ascii-control-item">
              <div className="ascii-control-label">
                <span>Cell Size</span>
                <span>{config.cellSize}px</span>
              </div>
              <input
                type="range"
                min={5}
                max={16}
                step={1}
                value={config.cellSize}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, cellSize: Number(e.target.value) }))
                }
              />
            </label>

            <label className="ascii-control-item">
              <div className="ascii-control-label">
                <span>Contrast</span>
                <span>{config.contrast}</span>
              </div>
              <input
                type="range"
                min={80}
                max={200}
                step={2}
                value={config.contrast}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, contrast: Number(e.target.value) }))
                }
              />
            </label>

            <label className="ascii-control-item">
              <div className="ascii-control-label">
                <span>Tint Mix</span>
                <span>{config.tintOpacity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={75}
                step={5}
                value={config.tintOpacity}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    tint: companion.accent,
                    tintOpacity: Number(e.target.value),
                  }))
                }
              />
            </label>

            <label className="ascii-control-item">
              <div className="ascii-control-label">
                <span>Motion</span>
                <span>{config.animStyle}</span>
              </div>
              <select
                className="ascii-select"
                value={config.animStyle}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    animStyle: e.target.value as AsciiAnimStyle,
                  }))
                }
              >
                {ANIM_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="ascii-pfx-row">
            <button
              type="button"
              className={`pose-pill ${config.pfx.scanLines.enabled ? 'active' : ''}`}
              onClick={() => togglePfx('scanLines')}
            >
              Scanlines
            </button>
            <button
              type="button"
              className={`pose-pill ${config.pfx.bloom.enabled ? 'active' : ''}`}
              onClick={() => togglePfx('bloom')}
            >
              Bloom
            </button>
            <button
              type="button"
              className={`pose-pill ${config.pfx.chromatic.enabled ? 'active' : ''}`}
              onClick={() => togglePfx('chromatic')}
            >
              RGB Shift
            </button>
            <button
              type="button"
              className="pose-pill"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              Custom Image
            </button>
            <button type="button" className="pose-pill" onClick={resetToBasePreset}>
              <RotateCcw size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              Reset Base
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>
        </div>
      )}
    </div>
  );
}
