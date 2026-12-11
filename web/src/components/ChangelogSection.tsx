import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  Lock,
  ShieldAlert,
  Sparkles,
  Wrench,
  CheckCircle2,
  Zap
} from 'lucide-react';
import {
  ChangeKind,
  LOCKED_FUTURE_TRACKS,
  ReleaseTrackItem,
  SHIPPED_RELEASES
} from '../data/changelog';
import { APP_VERSION, RELEASES_LATEST_URL } from '../data/companions';
import { WebRoute } from './Navbar';
import { ScrollReveal } from './Motion';

interface ChangelogSectionProps {
  mode: 'preview' | 'full';
  onNavigate: (route: WebRoute) => void;
}

const KIND_LABELS: Record<'all' | ChangeKind, string> = {
  all: 'All updates',
  added: 'Added',
  improved: 'Improved',
  fixed: 'Fixed',
  verified: 'Verified'
};

function renderKindIcon(kind: ChangeKind) {
  if (kind === 'added') return <Sparkles size={12} />;
  if (kind === 'improved') return <Zap size={12} />;
  if (kind === 'fixed') return <Wrench size={12} />;
  return <CheckCircle2 size={12} />;
}

export const ChangelogSection: React.FC<ChangelogSectionProps> = ({ mode, onNavigate }) => {
  const [filterKind, setFilterKind] = useState<'all' | ChangeKind>('all');
  const [showAllInPreview, setShowAllInPreview] = useState(false);
  const [activeVersion, setActiveVersion] = useState<string>(SHIPPED_RELEASES[0].version);
  const [rattleMap, setRattleMap] = useState<Record<string, number>>({});
  const [probedTrackId, setProbedTrackId] = useState<string | null>(null);

  const timelineRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const vaultRef = useRef<HTMLDivElement>(null);

  const visibleReleases: ReleaseTrackItem[] =
    mode === 'full' || showAllInPreview ? SHIPPED_RELEASES : SHIPPED_RELEASES.slice(0, 3);

  const filteredReleases = visibleReleases
    .map((rel) => ({
      ...rel,
      items: filterKind === 'all' ? rel.items : rel.items.filter((i) => i.kind === filterKind)
    }))
    .filter((rel) => rel.items.length > 0);

  // Scroll-scrubbed progress rail + vault drift (transform-only 60fps rAF sync)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let rafId: number | null = null;

    const syncTimeline = () => {
      rafId = null;
      const timelineEl = timelineRef.current;
      const railEl = railRef.current;
      if (!timelineEl || !railEl) return;

      const rect = timelineEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const focusY = vh * 0.48;
      const total = Math.max(1, rect.height);
      const raw = Math.min(1, Math.max(0, (focusY - rect.top) / total));
      const beaconY = Math.round(raw * Math.max(0, railEl.clientHeight - 12));

      timelineEl.style.setProperty('--track-progress', raw.toFixed(4));
      railEl.style.setProperty('--beacon-y', `${beaconY}px`);

      if (vaultRef.current) {
        const vRect = vaultRef.current.getBoundingClientRect();
        const vProg = Math.min(1, Math.max(0, (vh - vRect.top) / (vh * 0.65)));
        const shiftPx = ((1 - vProg) * 14).toFixed(2);
        vaultRef.current.style.setProperty('--vault-shift', `${shiftPx}px`);
      }
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(syncTimeline);
      }
    };

    syncTimeline();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [filterKind, showAllInPreview, mode]);

  // Highlight whichever release card currently occupies the central viewport band
  useEffect(() => {
    if (typeof window === 'undefined' || !timelineRef.current) return;
    const nodes = timelineRef.current.querySelectorAll<HTMLElement>('[data-release-version]');
    if (!nodes.length) return;

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const ver = entry.target.getAttribute('data-release-version');
            if (ver) setActiveVersion(ver);
          }
        }
      },
      { rootMargin: '-28% 0px -48% 0px', threshold: 0.05 }
    );

    nodes.forEach((n) => obs.observe(n));
    return () => obs.disconnect();
  }, [filteredReleases.length, filterKind, showAllInPreview]);

  const jumpToTarget = (elementId: string) => {
    const el = document.getElementById(elementId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLockedClick = (trackId: string) => {
    setProbedTrackId(trackId);
    setRattleMap((prev) => ({ ...prev, [trackId]: (prev[trackId] || 0) + 1 }));
  };

  return (
    <section
      id="changelog-section"
      aria-labelledby="changelog-heading"
      style={{ padding: mode === 'preview' ? '36px 0 56px' : '0 0 36px' }}
    >
      <div className="web-container" style={{ maxWidth: mode === 'full' ? 1040 : 1120 }}>
        <ScrollReveal>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: 18,
              marginBottom: 24
            }}
          >
            <div>
              <div
                className="caption-text tnum"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  color: 'var(--accent-blue)',
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: '0.04em',
                  marginBottom: 8
                }}
              >
                <History size={13} /> RELEASE TIMELINE · v1.0.0 – v{APP_VERSION}
              </div>
              {mode === 'preview' ? (
                <h2 id="changelog-heading" className="display-xl" style={{ marginBottom: 8 }}>
                  Every release, tracked cleanly.
                </h2>
              ) : (
                <h2 id="changelog-heading" className="display-md" style={{ marginBottom: 6 }}>
                  Shipped Builds &amp; Sealed Future Tracks
                </h2>
              )}
              <p className="caption-text" style={{ fontSize: 14, maxWidth: 640 }}>
                Follow each shipped Windows 11 milestone, performance upgrade, and privacy shield improvement — plus locked
                slots reserved for upcoming research builds.
              </p>
            </div>

            {mode === 'preview' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => onNavigate('/changelog')}
                  className="btn-secondary"
                >
                  Open Full Changelog <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>
        </ScrollReveal>

        {/* Filter Bar */}
        <ScrollReveal delayMs={40}>
          <div
            role="tablist"
            aria-label="Filter release updates by category"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              marginBottom: 28,
              padding: '10px 14px',
              background: 'var(--surface-1)',
              borderRadius: 'var(--rounded-xl)',
              border: '1px solid var(--hairline-soft)'
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {(['all', 'added', 'improved', 'fixed', 'verified'] as const).map((k) => {
                const selected = filterKind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setFilterKind(k)}
                    className="pose-pill tnum"
                    style={{
                      padding: '7px 14px',
                      borderRadius: 'var(--rounded-pill)',
                      border: selected ? '1px solid var(--ink)' : '1px solid var(--hairline-soft)',
                      background: selected ? 'var(--ink)' : 'var(--canvas)',
                      color: selected ? 'var(--canvas)' : 'var(--ink-muted)',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {KIND_LABELS[k]}
                  </button>
                );
              })}
            </div>
            <span className="caption-text tnum" style={{ fontSize: 12 }}>
              Showing {filteredReleases.length} of {SHIPPED_RELEASES.length} releases · Active:{' '}
              <strong style={{ color: 'var(--ink)' }}>v{activeVersion}</strong>
            </span>
          </div>
        </ScrollReveal>

        {/* Main Scroll Timeline Layout */}
        <div className={mode === 'full' ? 'changelog-shell changelog-shell--with-nav' : 'changelog-shell'}>
          {mode === 'full' && (
            <aside aria-label="Release version jump list" className="changelog-sticky-rail">
              <div
                style={{
                  background: 'var(--surface-1)',
                  border: '1px solid var(--hairline-soft)',
                  borderRadius: 'var(--rounded-xl)',
                  padding: 16
                }}
              >
                <div className="caption-text" style={{ fontSize: 11, letterSpacing: '0.06em', marginBottom: 12 }}>
                  RELEASE INDEX
                </div>
                <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {SHIPPED_RELEASES.map((rel) => {
                    const isActive = activeVersion === rel.version;
                    return (
                      <button
                        key={rel.version}
                        type="button"
                        onClick={() => jumpToTarget(`release-v${rel.version}`)}
                        className={`changelog-index-btn tnum${isActive ? ' is-active' : ''}`}
                      >
                        <span
                          className="changelog-index-dot"
                          style={{ background: isActive ? rel.accentHex : 'rgba(255,255,255,0.2)' }}
                        />
                        <span style={{ fontWeight: 600 }}>v{rel.version}</span>
                        <span style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 'auto' }}>
                          {rel.date.slice(5)}
                        </span>
                      </button>
                    );
                  })}
                  <div style={{ height: 1, background: 'var(--hairline-soft)', margin: '8px 0' }} />
                  <button
                    type="button"
                    onClick={() => jumpToTarget('future-tracks-vault')}
                    className="changelog-index-btn tnum"
                  >
                    <Lock size={12} color="var(--ink-muted)" />
                    <span>Future Tracks</span>
                    <span style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 'auto' }}>Locked</span>
                  </button>
                </nav>
              </div>
            </aside>
          )}

          {/* Left Scroll Spine + Cards */}
          <div ref={timelineRef} className="changelog-timeline">
            {/* Continuous 60fps Transform-Only Vertical Progress Track */}
            <div ref={railRef} className="changelog-rail" aria-hidden="true">
              <div className="changelog-rail-fill" />
              <div className="changelog-rail-beacon" />
            </div>

            <div className="changelog-entries">
              {filteredReleases.map((rel, relIdx) => {
                const isActive = activeVersion === rel.version;
                return (
                  <ScrollReveal
                    key={rel.version}
                    delayMs={Math.min(180, relIdx * 55)}
                    variant={relIdx % 2 === 0 ? 'slide-right' : 'up'}
                  >
                    <article
                      id={`release-v${rel.version}`}
                      data-release-version={rel.version}
                      className={`changelog-card${isActive ? ' is-active' : ''}`}
                    >
                      <span
                        className={`changelog-node${isActive ? ' is-active' : ''}`}
                        aria-hidden="true"
                        style={{
                          borderColor: isActive ? rel.accentHex : 'rgba(255,255,255,0.28)',
                          background: isActive ? rel.accentHex : 'var(--canvas)'
                        }}
                      />

                      <header className="changelog-card-head">
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                          <span
                            className="tnum"
                            style={{
                              fontSize: 15,
                              fontWeight: 700,
                              padding: '4px 12px',
                              borderRadius: 'var(--rounded-pill)',
                              background: 'var(--surface-2)',
                              border: `1px solid ${isActive ? rel.accentHex : 'var(--hairline)'}`,
                              color: 'var(--ink)'
                            }}
                          >
                            v{rel.version}
                          </span>
                          <span
                            className="caption-text"
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: '3px 9px',
                              borderRadius: 'var(--rounded-pill)',
                              background: 'var(--canvas)',
                              border: '1px solid var(--hairline-soft)',
                              color: rel.accentHex
                            }}
                          >
                            {rel.badge}
                          </span>
                          <h3 className="headline-sm" style={{ fontSize: 17 }}>
                            {rel.codename}
                          </h3>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                          <span className="caption-text tnum" style={{ fontSize: 12 }}>
                            {rel.highlightMetric}
                          </span>
                          <time dateTime={rel.date} className="caption-text tnum" style={{ fontSize: 12 }}>
                            {rel.date}
                          </time>
                        </div>
                      </header>

                      <ul className="changelog-item-list">
                        {rel.items.map((item, idx) => (
                          <li
                            key={`${rel.version}-${item.title}`}
                            className="changelog-item-row"
                            style={{ '--item-delay': `${idx * 45}ms` } as React.CSSProperties}
                          >
                            <span className={`changelog-kind-pill changelog-kind-${item.kind}`}>
                              {renderKindIcon(item.kind)}
                              {KIND_LABELS[item.kind]}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--ink)', marginBottom: 3 }}>
                                {item.title}
                              </div>
                              <p className="body-text" style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                                {item.detail}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </article>
                  </ScrollReveal>
                );
              })}

              {mode === 'preview' && SHIPPED_RELEASES.length > 3 && (
                <ScrollReveal>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingTop: 4 }}>
                    <button
                      type="button"
                      onClick={() => setShowAllInPreview((s) => !s)}
                      className="btn-secondary"
                    >
                      {showAllInPreview ? (
                        <>
                          Collapse Earlier Versions <ChevronUp size={15} />
                        </>
                      ) : (
                        <>
                          Reveal Earlier Shipped Releases (v1.0.3 – v1.0.0) <ChevronDown size={15} />
                        </>
                      )}
                    </button>
                    <a
                      href={RELEASES_LATEST_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="framer-link"
                      style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      Verify Checksums &amp; Tags on GitHub <ExternalLink size={13} />
                    </a>
                  </div>
                </ScrollReveal>
              )}

              {/* SEALED / LOCKED FUTURE TRACKS VAULT (zero unshipped data in DOM, strict flat styling) */}
              <div id="future-tracks-vault" ref={vaultRef} className="changelog-vault-wrap">
                <ScrollReveal variant="scale">
                  <div className="changelog-vault-panel">
                    <span className="changelog-node changelog-node--locked" aria-hidden="true">
                      <Lock size={10} />
                    </span>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 14,
                        marginBottom: 18
                      }}
                    >
                      <div>
                        <div
                          className="tnum"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 7,
                            fontSize: 11,
                            fontWeight: 600,
                            letterSpacing: '0.07em',
                            color: 'var(--ink-muted)',
                            marginBottom: 6
                          }}
                        >
                          <Lock size={12} color="var(--accent-blue)" /> ENCRYPTED ROADMAP VAULT
                        </div>
                        <h3 className="display-md" style={{ fontSize: 22 }}>
                          Future Tracks — Locked Until Release
                        </h3>
                      </div>

                      <span
                        className="tnum"
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: '6px 12px',
                          borderRadius: 'var(--rounded-pill)',
                          background: 'var(--canvas)',
                          border: '1px dashed rgba(255, 255, 255, 0.22)',
                          color: 'var(--ink-muted)'
                        }}
                      >
                        {LOCKED_FUTURE_TRACKS.length} Sealed Tracks · Private Staging
                      </span>
                    </div>

                    <div className="vault-grid">
                      {LOCKED_FUTURE_TRACKS.map((track, idx) => {
                        const rattleKey = rattleMap[track.id] || 0;
                        const isProbed = probedTrackId === track.id;
                        return (
                          <button
                            key={track.id}
                            type="button"
                            onClick={() => handleLockedClick(track.id)}
                            aria-label={`${track.code} (${track.statusLabel})`}
                            className={`vault-card${isProbed ? ' is-probed' : ''}`}
                            style={{ '--vault-idx': idx } as React.CSSProperties}
                          >
                            <div
                              key={rattleKey}
                              className={rattleKey > 0 ? 'vault-lock-rattle' : ''}
                              style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', height: '100%' }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                <span className="tnum" style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-muted)' }}>
                                  {track.code}
                                </span>
                                <span
                                  style={{
                                    width: 28,
                                    height: 28,
                                    borderRadius: 8,
                                    background: 'var(--surface-2)',
                                    border: '1px solid var(--hairline)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: isProbed ? 'var(--accent-blue)' : 'var(--ink)'
                                  }}
                                >
                                  <Lock size={13} />
                                </span>
                              </div>

                              {/* Pure flat non-gradient ciphertext blocks; nothing sensitive exists in DOM */}
                              <div className="vault-redacted-stack" aria-hidden="true">
                                {track.maskWidths.map((w, mIdx) => (
                                  <span
                                    key={mIdx}
                                    className="vault-redacted-bar"
                                    style={{ width: `${w}%` }}
                                  />
                                ))}
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  fontSize: 11.5,
                                  color: isProbed ? 'var(--accent-blue)' : 'var(--ink-muted)',
                                  textAlign: 'left',
                                  paddingTop: 10,
                                  marginTop: 'auto',
                                  borderTop: '1px solid var(--hairline-soft)'
                                }}
                              >
                                <ShieldAlert size={13} style={{ flexShrink: 0 }} />
                                <span>{isProbed ? 'Access locked — ships on release day.' : track.sealTag}</span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </ScrollReveal>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
