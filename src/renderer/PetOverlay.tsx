import React, { useEffect, useState, useRef } from 'react';
import { PetState, PetProfile, ActivitySummarySnapshot, SpeechBubblePayload } from '../shared/types';
import type { LearnSettingsState, UserRuleScope, UserRuleVerdict } from '../shared/learn/types';

const CATEGORY_EMOJI: Record<string, string> = {
  coding: '💻',
  learning: '📚',
  writing: '✍️',
  communication: '💬',
  entertainment: '🎬',
  social: '📱',
  admin: '⚙️',
  idle: '💤',
  'browsing-unknown': '🌐',
  unknown: '❓'
};

const ALL_PET_STATES: PetState[] = [
  'idle',
  'alert',
  'celebrate',
  'distracted',
  'focused',
  'sleeping',
  'sleepy',
  'thinking'
];

export const PetOverlay: React.FC = () => {
  const [petState, setPetState] = useState<PetState>('idle');
  const [profile, setProfile] = useState<PetProfile>({
    id: 'pet_default',
    petId: 'cat',
    name: 'Mochi',
    level: 1,
    mood: 80,
    xp: 0
  });
  const [speechBubble, setSpeechBubble] = useState<SpeechBubblePayload | null>(null);
  const [learnSettings, setLearnSettings] = useState<LearnSettingsState | null>(null);
  const [nudgeScope, setNudgeScope] = useState<UserRuleScope>('app');
  const [overlayUndo, setOverlayUndo] = useState<{ token: string; label: string } | null>(null);
  const overlayUndoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [currentActivity, setCurrentActivity] = useState<ActivitySummarySnapshot | null>(null);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [imgError, setImgError] = useState<boolean>(false);
  const [squash, setSquash] = useState<boolean>(false);
  const [isBlinking, setIsBlinking] = useState<boolean>(false);
  const [tapHearts, setTapHearts] = useState<number[]>([]);
  const prevPetStateRef = useRef<PetState>('idle');
  const squashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    lastX: number;
    lastY: number;
    pendingDx: number;
    pendingDy: number;
    rafId: number | null;
  }>({
    active: false,
    moved: false,
    lastX: 0,
    lastY: 0,
    pendingDx: 0,
    pendingDy: 0,
    rafId: null
  });
  const tapRef = useRef<{ count: number; timer: NodeJS.Timeout | null }>({
    count: 0,
    timer: null
  });

  const petId = profile.petId || 'cat';

  // Preload all 8 sprite poses for the active pet so state transitions have zero fetch latency
  useEffect(() => {
    for (const s of ALL_PET_STATES) {
      const img = new Image();
      img.src = `./assets/pets/${petId}/${s}.png`;
    }
  }, [petId]);

  useEffect(() => {
    window.electronAPI?.setIgnoreMouseEvents(true, true);

    window.electronAPI?.getPetState().then((res) => {
      if (res) {
        setPetState(res.state);
        setProfile(res.profile);
        if (res.speechBubble) setSpeechBubble(res.speechBubble);
        if (res.currentActivity) setCurrentActivity(res.currentActivity);
      }
    });

    window.electronAPI?.getCaptureStatus().then((res) => {
      if (res) setIsPaused(res.isPaused);
    });

    window.electronAPI?.getLearnSettings?.().then((ls) => {
      if (ls) setLearnSettings(ls);
    });
    const unsubLearn = window.electronAPI?.onLearnSettingsChange?.((ls) => {
      setLearnSettings(ls);
    });

    const unsubPet = window.electronAPI?.onPetStateChange((payload) => {
      const transitioned = prevPetStateRef.current !== payload.state || Boolean(payload.speechBubble);
      prevPetStateRef.current = payload.state;
      setPetState((prev) => (prev === payload.state ? prev : payload.state));
      setProfile((prev) =>
        prev.petId === payload.profile.petId &&
        prev.name === payload.profile.name &&
        prev.level === payload.profile.level &&
        prev.mood === payload.profile.mood &&
        prev.xp === payload.profile.xp
          ? prev
          : payload.profile
      );
      setSpeechBubble(payload.speechBubble || null);
      if (payload.speechBubble?.kind === 'nudge' && payload.speechBubble.context) {
        setNudgeScope(payload.speechBubble.context.suggestedDomain ? 'domain' : 'app');
      }
      if (payload.currentActivity) {
        const act = payload.currentActivity;
        setCurrentActivity((prev) =>
          prev && prev.app === act.app && prev.category === act.category && prev.label === act.label ? prev : act
        );
      }
      setImgError(false);
      if (transitioned) {
        setSquash(true);
        if (squashTimerRef.current) clearTimeout(squashTimerRef.current);
        squashTimerRef.current = setTimeout(() => {
          squashTimerRef.current = null;
          setSquash(false);
        }, 450);
      }
    });

    const unsubSeg = window.electronAPI?.onSegmentUpdate((seg) => {
      if (seg) {
        setCurrentActivity((prev) =>
          prev && prev.app === seg.app && prev.category === seg.category && prev.label === seg.label
            ? prev
            : { app: seg.app, category: seg.category, label: seg.label }
        );
      }
    });

    // Perf instrumentation: report long tasks (animation jank detector)
    let longTaskObs: PerformanceObserver | null = null;
    try {
      longTaskObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.electronAPI?.perfLog?.('longtask', Math.round(entry.duration), 'overlay');
        }
      });
      longTaskObs.observe({ type: 'longtask', buffered: true });
    } catch {
      longTaskObs = null;
    }

    return () => {
      if (unsubPet) unsubPet();
      if (unsubSeg) unsubSeg();
      if (unsubLearn) unsubLearn();
      if (overlayUndoTimerRef.current) clearTimeout(overlayUndoTimerRef.current);
      if (squashTimerRef.current) clearTimeout(squashTimerRef.current);
      if (tapRef.current.timer) clearTimeout(tapRef.current.timer);
      if (dragRef.current.rafId !== null) cancelAnimationFrame(dragRef.current.rafId);
      if (longTaskObs) longTaskObs.disconnect();
    };
  }, []);

  const handleMouseEnter = () => {
    setIsHovered(true);
    window.electronAPI?.setIgnoreMouseEvents(false);
  };

  const handleMouseLeave = () => {
    if (!dragRef.current.active) {
      setIsHovered(false);
      window.electronAPI?.setIgnoreMouseEvents(true, true);
    }
  };

  const triggerFloatingHeart = () => {
    const id = Date.now() + Math.random();
    setTapHearts((prev) => [...prev.slice(-4), id]);
    setTimeout(() => {
      setTapHearts((prev) => prev.filter((item) => item !== id));
    }, 1100);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      lastX: e.screenX,
      lastY: e.screenY,
      pendingDx: 0,
      pendingDy: 0,
      rafId: null
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.screenX - dragRef.current.lastX;
    const dy = e.screenY - dragRef.current.lastY;
    if (!dragRef.current.moved && Math.abs(dx) + Math.abs(dy) < 5) {
      return;
    }
    dragRef.current.moved = true;
    dragRef.current.lastX = e.screenX;
    dragRef.current.lastY = e.screenY;
    dragRef.current.pendingDx += dx;
    dragRef.current.pendingDy += dy;

    // Coalesce pointermove IPC to one message per animation frame
    if (dragRef.current.rafId === null) {
      dragRef.current.rafId = requestAnimationFrame(() => {
        dragRef.current.rafId = null;
        const moveX = dragRef.current.pendingDx;
        const moveY = dragRef.current.pendingDy;
        dragRef.current.pendingDx = 0;
        dragRef.current.pendingDy = 0;
        if (moveX !== 0 || moveY !== 0) {
          window.electronAPI?.moveOverlayBy(moveX, moveY);
        }
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Pointer capture already released
    }

    if (dragRef.current.rafId !== null) {
      cancelAnimationFrame(dragRef.current.rafId);
      dragRef.current.rafId = null;
    }
    if (dragRef.current.pendingDx !== 0 || dragRef.current.pendingDy !== 0) {
      window.electronAPI?.moveOverlayBy(dragRef.current.pendingDx, dragRef.current.pendingDy);
      dragRef.current.pendingDx = 0;
      dragRef.current.pendingDy = 0;
    }

    const wasDragged = dragRef.current.moved;
    dragRef.current.active = false;

    if (wasDragged) {
      window.electronAPI?.endOverlayDrag();
      return;
    }

    setSquash(true);
    setTimeout(() => setSquash(false), 380);
    triggerFloatingHeart();

    tapRef.current.count += 1;
    if (tapRef.current.timer) {
      clearTimeout(tapRef.current.timer);
    }

    tapRef.current.timer = setTimeout(async () => {
      const taps = tapRef.current.count;
      tapRef.current.count = 0;
      tapRef.current.timer = null;

      if (taps === 2) {
        window.electronAPI?.hopOverlayNext();
      } else {
        await window.electronAPI?.interactWithPet(taps);
      }
    }, 260);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    window.electronAPI?.showPetContextMenu();
  };

  const spriteSrc = `./assets/pets/${petId}/${petState}.png`;
  const breathePaused = isPaused || petState === 'sleeping';

  const actEmoji = currentActivity ? CATEGORY_EMOJI[currentActivity.category] || '👀' : '👀';
  const actText = currentActivity ? `${currentActivity.category} · ${currentActivity.app}` : 'Observing...';

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        background: 'transparent',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-end',
        position: 'relative',
        paddingBottom: 0,
        overflow: 'hidden',
        pointerEvents: 'none'
      }}
    >
      <style>{`
        @keyframes breatheGrounded {
          0%, 100% { transform: scale(1, 1); }
          50% { transform: scale(1.02, 0.97); }
        }
        @keyframes petBlink {
          0%, 96%, 100% { transform: scaleY(1); }
          98% { transform: scaleY(0.96); }
        }
        @keyframes squashStretch {
          0% { transform: scale(1, 1); }
          30% { transform: scale(1.16, 0.84); }
          65% { transform: scale(0.92, 1.1); }
          100% { transform: scale(1, 1); }
        }
        @keyframes floatHeart {
          0% { transform: translateY(0) scale(0.7); opacity: 1; }
          100% { transform: translateY(-32px) scale(1.25); opacity: 0; }
        }
        @keyframes floatZzz {
          0% { transform: translate(0, 0) scale(0.8); opacity: 0.9; }
          100% { transform: translate(12px, -22px) scale(1.3); opacity: 0; }
        }
        @keyframes popIn {
          0% { transform: scale(0.6); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
        .pet-squash {
          animation: squashStretch 0.42s ease-out;
        }
        .pet-breathe {
          transform-origin: bottom center;
          animation: breatheGrounded 3s ease-in-out infinite;
          will-change: transform;
        }
        .pet-blink {
          transform-origin: bottom center;
          animation: petBlink 4.2s ease-in-out infinite;
        }
      `}</style>

      {/* Undo pill for quick overlay rule correction (10s window) */}
      {overlayUndo && (
        <div
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: '#111114',
            color: '#F6F3EE',
            border: '1px solid #FF6B4A',
            borderRadius: 10,
            padding: '4px 8px',
            marginBottom: 4,
            fontSize: 10,
            pointerEvents: 'auto',
            zIndex: 18
          }}
        >
          <span style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {overlayUndo.label}
          </span>
          <button
            type="button"
            onClick={async (e) => {
              e.stopPropagation();
              const tok = overlayUndo.token;
              if (overlayUndoTimerRef.current) clearTimeout(overlayUndoTimerRef.current);
              setOverlayUndo(null);
              await window.electronAPI?.undoCorrection(tok);
            }}
            style={{
              background: '#FF6B4A',
              color: '#1F1A17',
              border: 'none',
              borderRadius: 6,
              padding: '2px 7px',
              fontSize: 10,
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            Undo
          </button>
        </div>
      )}

      {/* Speech Bubble */}
      {speechBubble && (() => {
        const isNudge = speechBubble.kind === 'nudge';
        const isTeach = speechBubble.kind === 'teach';
        const showLearn = isNudge && learnSettings?.masterEnabled !== false;
        const canRules = showLearn && learnSettings?.toggles?.userRules !== false && Boolean(speechBubble.context);
        const canFeedback = showLearn && learnSettings?.toggles?.nudgeFeedback !== false;
        const canTeach =
          isTeach &&
          learnSettings?.masterEnabled !== false &&
          learnSettings?.toggles?.teachMe !== false &&
          Boolean(speechBubble.context);
        const ctx = speechBubble.context;
        const chosenMatcher =
          ctx && nudgeScope === 'domain'
            ? ctx.suggestedDomain || ctx.suggestedApp
            : ctx && nudgeScope === 'keyword'
              ? ctx.suggestedKeyword
              : ctx?.suggestedApp || '';

        const handleOverlayRule = async (verdict: UserRuleVerdict) => {
          if (!chosenMatcher) return;
          const activeScope = nudgeScope === 'domain' && !ctx?.suggestedDomain ? 'app' : nudgeScope;
          const res = await window.electronAPI?.applyCorrection({
            scope: activeScope,
            matcher: chosenMatcher,
            verdict,
            alsoFixToday: false
          });
          if (res?.ok && res.undoToken) {
            if (overlayUndoTimerRef.current) clearTimeout(overlayUndoTimerRef.current);
            setOverlayUndo({ token: res.undoToken, label: `${chosenMatcher} = ${verdict}` });
            overlayUndoTimerRef.current = setTimeout(() => setOverlayUndo(null), 10000);
          }
        };

        const teachScope: 'app' | 'domain' = ctx?.suggestedDomain ? 'domain' : 'app';
        const teachMatcher = ctx?.suggestedDomain || ctx?.suggestedApp || '';

        const handleTeachChoice = async (verdict: UserRuleVerdict) => {
          if (!teachMatcher) return;
          const res = await window.electronAPI?.applyCorrection({
            scope: teachScope,
            matcher: teachMatcher,
            verdict,
            alsoFixToday: true
          });
          if (res?.ok && res.undoToken) {
            if (overlayUndoTimerRef.current) clearTimeout(overlayUndoTimerRef.current);
            setOverlayUndo({ token: res.undoToken, label: `${teachMatcher} = ${verdict}` });
            overlayUndoTimerRef.current = setTimeout(() => setOverlayUndo(null), 10000);
          }
        };

        return (
          <div
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            style={{
              maxWidth: (isNudge && showLearn) || canTeach ? 224 : 204,
              background: '#F6F3EE',
              color: '#1F1A17',
              borderRadius: 12,
              padding: (isNudge && showLearn) || canTeach ? '6px 8px' : '7px 10px',
              fontSize: 11,
              fontWeight: 600,
              lineHeight: 1.3,
              boxShadow: '0 8px 22px rgba(0,0,0,0.28)',
              marginBottom: 4,
              textAlign: 'center',
              position: 'relative',
              animation: 'popIn 0.22s ease-out',
              border: '1px solid #d6d0c7',
              zIndex: 15,
              pointerEvents: 'auto'
            }}
          >
            <div>{speechBubble.text}</div>

            {canRules && ctx && (
              <div style={{ marginTop: 5, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 3 }}>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setNudgeScope('app'); }}
                    style={{
                      fontSize: 10,
                      padding: '2px 7px',
                      borderRadius: 9999,
                      border: nudgeScope === 'app' ? '1px solid #1F1A17' : '1px solid #c7bfb5',
                      background: nudgeScope === 'app' ? '#1F1A17' : '#ECE7E0',
                      color: nudgeScope === 'app' ? '#F6F3EE' : '#1F1A17',
                      cursor: 'pointer'
                    }}
                  >
                    This app
                  </button>
                  {ctx.suggestedDomain && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setNudgeScope('domain'); }}
                      style={{
                        fontSize: 10,
                        padding: '2px 7px',
                        borderRadius: 9999,
                        border: nudgeScope === 'domain' ? '1px solid #1F1A17' : '1px solid #c7bfb5',
                        background: nudgeScope === 'domain' ? '#1F1A17' : '#ECE7E0',
                        color: nudgeScope === 'domain' ? '#F6F3EE' : '#1F1A17',
                        cursor: 'pointer'
                      }}
                    >
                      This site
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setNudgeScope('keyword'); }}
                    style={{
                      fontSize: 10,
                      padding: '2px 7px',
                      borderRadius: 9999,
                      border: nudgeScope === 'keyword' ? '1px solid #1F1A17' : '1px solid #c7bfb5',
                      background: nudgeScope === 'keyword' ? '#1F1A17' : '#ECE7E0',
                      color: nudgeScope === 'keyword' ? '#F6F3EE' : '#1F1A17',
                      cursor: 'pointer'
                    }}
                  >
                    Keyword
                  </button>
                </div>

                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 500,
                    color: '#57504B',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  I'll remember: {chosenMatcher} = on-goal/drift
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', gap: 4 }}>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); void handleOverlayRule('on-goal'); }}
                    style={{
                      background: '#22c55e',
                      color: '#050507',
                      border: 'none',
                      borderRadius: 9999,
                      padding: '3px 9px',
                      fontSize: 10,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    On-goal
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); void handleOverlayRule('drift'); }}
                    style={{
                      background: '#1F1A17',
                      color: '#F6F3EE',
                      border: 'none',
                      borderRadius: 9999,
                      padding: '3px 9px',
                      fontSize: 10,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Drift
                  </button>
                </div>
              </div>
            )}

            {canFeedback && (
              <div style={{ marginTop: 4, display: 'flex', justifyContent: 'center', gap: 4 }}>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); void window.electronAPI?.recordNudgeFeedback({ verdict: 'fair' }); }}
                  style={{
                    background: '#ECE7E0',
                    color: '#1F1A17',
                    border: '1px solid #c7bfb5',
                    borderRadius: 9999,
                    padding: '2px 8px',
                    fontSize: 10,
                    cursor: 'pointer'
                  }}
                >
                  Fair
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); void window.electronAPI?.recordNudgeFeedback({ verdict: 'not-fair' }); }}
                  style={{
                    background: '#ECE7E0',
                    color: '#1F1A17',
                    border: '1px solid #c7bfb5',
                    borderRadius: 9999,
                    padding: '2px 8px',
                    fontSize: 10,
                    cursor: 'pointer'
                  }}
                >
                  Not fair
                </button>
              </div>
            )}

            {canTeach && (
              <div style={{ marginTop: 6, display: 'flex', justifyContent: 'center', gap: 4 }}>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); void handleTeachChoice('on-goal'); }}
                  style={{
                    background: '#22c55e',
                    color: '#050507',
                    border: 'none',
                    borderRadius: 9999,
                    padding: '3px 9px',
                    fontSize: 10,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  On-goal
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); void handleTeachChoice('drift'); }}
                  style={{
                    background: '#1F1A17',
                    color: '#F6F3EE',
                    border: 'none',
                    borderRadius: 9999,
                    padding: '3px 9px',
                    fontSize: 10,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Drift
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (teachMatcher) {
                      void window.electronAPI?.snoozeTeachMe({ scope: teachScope, matcher: teachMatcher });
                    }
                  }}
                  style={{
                    background: '#ECE7E0',
                    color: '#1F1A17',
                    border: '1px solid #c7bfb5',
                    borderRadius: 9999,
                    padding: '3px 8px',
                    fontSize: 10,
                    cursor: 'pointer'
                  }}
                >
                  Skip
                </button>
              </div>
            )}

            <div
              style={{
                position: 'absolute',
                bottom: -6,
                left: '50%',
                transform: 'translateX(-50%)',
                width: 0,
                height: 0,
                borderLeft: '6px solid transparent',
                borderRight: '6px solid transparent',
                borderTop: '6px solid #F6F3EE'
              }}
            />
          </div>
        );
      })()}

      {/* Hover Live Activity & Quick Action Bar */}
      {isHovered && !speechBubble && (
        <div
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            background: 'rgba(17, 17, 20, 0.94)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            borderRadius: 14,
            padding: '4px 8px',
            marginBottom: 4,
            boxShadow: '0 6px 16px rgba(0,0,0,0.45)',
            pointerEvents: 'auto',
            zIndex: 20,
            maxWidth: 210
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: '#ffffff',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: 118
            }}
            title={`${actText} (${petState})`}
          >
            {actEmoji} {actText}
          </span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              window.electronAPI?.hopOverlayNext();
            }}
            title="Hop to another spot along taskbar (or double-click pet)"
            style={miniBtnStyle}
          >
            ↔
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              window.electronAPI?.openDashboard();
            }}
            title="Open Dashboard"
            style={miniBtnStyle}
          >
            📊
          </button>
          <button
            onClick={async (e) => {
              e.stopPropagation();
              const res = await window.electronAPI?.setCapturePaused(!isPaused);
              if (res) setIsPaused(res.isPaused);
            }}
            title={isPaused ? 'Resume tracking' : 'Pause tracking'}
            style={miniBtnStyle}
          >
            {isPaused ? '▶' : '⏸'}
          </button>
        </div>
      )}

      {/* Tap Hearts */}
      {tapHearts.map((id) => (
        <div
          key={id}
          style={{
            position: 'absolute',
            bottom: 112,
            fontSize: 15,
            animation: 'floatHeart 1.05s ease-out forwards',
            pointerEvents: 'none',
            zIndex: 25
          }}
        >
          💖
        </div>
      ))}

      {/* State Particles */}
      {petState === 'celebrate' && (
        <div
          style={{
            position: 'absolute',
            bottom: 118,
            right: 48,
            fontSize: 15,
            animation: 'floatHeart 1.4s infinite ease-out',
            pointerEvents: 'none'
          }}
        >
          ✨
        </div>
      )}

      {(petState === 'sleeping' || petState === 'sleepy') && (
        <div
          style={{
            position: 'absolute',
            bottom: 110,
            right: 42,
            fontSize: 13,
            fontWeight: 800,
            color: '#60a5fa',
            animation: 'floatZzz 2s infinite ease-out',
            pointerEvents: 'none'
          }}
        >
          Zzz
        </div>
      )}

      {petState === 'thinking' && (
        <div
          style={{
            position: 'absolute',
            bottom: 116,
            right: 40,
            fontSize: 12,
            fontWeight: 800,
            color: '#a78bfa',
            animation: 'popIn 0.6s infinite alternate',
            pointerEvents: 'none'
          }}
        >
          💭
        </div>
      )}

      {/* Main Pet Interactive Hitbox (anchored flush on bottom edge = Windows taskbar line) */}
      <div
        className={`pet-breathe ${squash ? 'pet-squash' : ''}`}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onContextMenu={handleContextMenu}
        style={{
          width: 128,
          height: 128,
          cursor: dragRef.current.active ? 'grabbing' : 'pointer',
          position: 'relative',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          pointerEvents: 'auto',
          animationPlayState: breathePaused ? 'paused' : 'running'
        }}
      >
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            width: 82,
            height: 6,
            borderRadius: '50%',
            background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0) 75%)',
            pointerEvents: 'none'
          }}
        />

        {profile.level >= 3 && (
          <div style={{ position: 'absolute', top: 2, fontSize: 14, pointerEvents: 'none', zIndex: 5 }}>👑</div>
        )}
        {profile.level === 2 && (
          <div style={{ position: 'absolute', top: 6, right: 16, fontSize: 12, pointerEvents: 'none', zIndex: 5 }}>✨</div>
        )}

        {!imgError ? (
          <img
            src={spriteSrc}
            alt={petState}
            className={petState === 'idle' && !isPaused ? 'pet-blink' : undefined}
            onError={() => setImgError(true)}
            style={{
              width: 128,
              height: 128,
              imageRendering: 'auto',
              filter: isPaused ? 'grayscale(80%) opacity(75%)' : undefined,
              transformOrigin: 'bottom center'
            }}
            draggable={false}
          />
        ) : (
          <div
            style={{
              width: 90,
              height: 90,
              borderRadius: '50% 50% 45% 45%',
              background: isPaused ? '#94a3b8' : '#f97316',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              fontSize: 10,
              fontWeight: 800
            }}
          >
            <span>{profile.name}</span>
          </div>
        )}

        {isPaused ? (
          <div
            style={{
              position: 'absolute',
              bottom: 4,
              right: 8,
              background: '#ef4444',
              color: 'white',
              borderRadius: '50%',
              width: 20,
              height: 20,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 10,
              fontWeight: 900,
              boxShadow: '0 2px 6px rgba(0,0,0,0.4)'
            }}
          >
            ⏸
          </div>
        ) : (
          <div
            style={{
              position: 'absolute',
              bottom: 2,
              right: 8,
              background: 'rgba(17, 17, 20, 0.88)',
              color: '#ffffff',
              borderRadius: 10,
              padding: '1px 5px',
              fontSize: 10,
              border: '1px solid rgba(255, 255, 255, 0.16)',
              boxShadow: '0 2px 6px rgba(0,0,0,0.35)'
            }}
            title={`State: ${petState} | ${actText}`}
          >
            {actEmoji}
          </div>
        )}
      </div>
    </div>
  );
};

const miniBtnStyle: React.CSSProperties = {
  background: '#1a1a1f',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  color: '#ffffff',
  borderRadius: 6,
  padding: '1px 5px',
  fontSize: 10,
  cursor: 'pointer'
};
