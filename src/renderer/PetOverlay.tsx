import React, { useEffect, useState, useRef } from 'react';
import { PetState, PetProfile } from '../shared/types';

interface ActivitySummary {
  app: string;
  category: string;
  label: string;
}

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
  const [speechBubble, setSpeechBubble] = useState<{ text: string; durationMs: number } | null>(null);
  const [currentActivity, setCurrentActivity] = useState<ActivitySummary | null>(null);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [imgError, setImgError] = useState<boolean>(false);
  const [squash, setSquash] = useState<boolean>(false);
  const [isBlinking, setIsBlinking] = useState<boolean>(false);
  const [tapHearts, setTapHearts] = useState<number[]>([]);

  // Drag & multi-tap tracking
  const dragRef = useRef<{ active: boolean; moved: boolean; lastX: number; lastY: number }>({
    active: false,
    moved: false,
    lastX: 0,
    lastY: 0
  });
  const tapRef = useRef<{ count: number; timer: NodeJS.Timeout | null }>({
    count: 0,
    timer: null
  });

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

    const unsubPet = window.electronAPI?.onPetStateChange((payload) => {
      setPetState(payload.state);
      setProfile(payload.profile);
      setSpeechBubble(payload.speechBubble || null);
      if (payload.currentActivity) setCurrentActivity(payload.currentActivity);
      setImgError(false);
      setSquash(true);
      setTimeout(() => setSquash(false), 450);
    });

    const unsubSeg = window.electronAPI?.onSegmentUpdate((seg) => {
      if (seg) {
        setCurrentActivity({ app: seg.app, category: seg.category, label: seg.label });
      }
    });

    const blinkInterval = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 140);
    }, 4200);

    return () => {
      if (unsubPet) unsubPet();
      if (unsubSeg) unsubSeg();
      clearInterval(blinkInterval);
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
    if (e.button !== 0) return; // left button only
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      lastX: e.screenX,
      lastY: e.screenY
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
    if (dx !== 0 || dy !== 0) {
      window.electronAPI?.moveOverlayBy(dx, dy);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    const wasDragged = dragRef.current.moved;
    dragRef.current.active = false;

    if (wasDragged) {
      window.electronAPI?.endOverlayDrag();
      return;
    }

    // Handle multi-tap / single tap / double-click interactions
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
        // Double-click -> smoothly hop to another spot along the Windows taskbar line!
        window.electronAPI?.hopOverlayNext();
      } else {
        // 1 tap = friendly chat/status, 3-4 taps = headpat celebrate + XP, 5+ taps = ticklish alert!
        await window.electronAPI?.interactWithPet(taps);
      }
    }, 260);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    window.electronAPI?.showPetContextMenu();
  };

  const petId = profile.petId || 'cat';
  const spriteSrc = `./assets/pets/${petId}/${petState}.png`;
  const levelGlow =
    profile.level >= 3
      ? 'drop-shadow(0 0 8px rgba(250, 204, 21, 0.65))'
      : profile.level === 2
      ? 'drop-shadow(0 0 5px rgba(56, 189, 248, 0.5))'
      : 'drop-shadow(0 3px 6px rgba(0,0,0,0.35))';

  const actEmoji = currentActivity ? CATEGORY_EMOJI[currentActivity.category] || '👀' : '👀';
  const actText = currentActivity
    ? `${currentActivity.category} · ${currentActivity.app}`
    : 'Observing...';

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
        }
      `}</style>

      {/* Speech Bubble */}
      {speechBubble && (
        <div
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          style={{
            maxWidth: 204,
            background: 'rgba(255, 255, 255, 0.97)',
            color: '#0f172a',
            borderRadius: 12,
            padding: '7px 10px',
            fontSize: 11,
            fontWeight: 600,
            lineHeight: 1.35,
            boxShadow: '0 8px 22px rgba(0,0,0,0.28)',
            marginBottom: 4,
            textAlign: 'center',
            position: 'relative',
            animation: 'popIn 0.22s ease-out',
            border: '1px solid #cbd5e1',
            zIndex: 15,
            pointerEvents: 'auto'
          }}
        >
          {speechBubble.text}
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
              borderTop: '6px solid rgba(255, 255, 255, 0.97)'
            }}
          />
        </div>
      )}

      {/* Hover Live Activity & Quick Action Bar */}
      {isHovered && !speechBubble && (
        <div
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            background: 'rgba(15, 23, 42, 0.92)',
            border: '1px solid #334155',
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
              color: '#e2e8f0',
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
          pointerEvents: 'auto'
        }}
      >
        {/* Subtle contact shadow right on the Windows taskbar line */}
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
            onError={() => setImgError(true)}
            style={{
              width: 128,
              height: 128,
              imageRendering: 'auto',
              filter: isPaused ? 'grayscale(80%) opacity(75%)' : levelGlow,
              transform: isBlinking && petState === 'idle' ? 'scaleY(0.96)' : 'scaleY(1)',
              transformOrigin: 'bottom center',
              transition: 'filter 0.3s ease, transform 0.08s ease'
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

        {/* Small Live Category / Pause Pill at bottom-right corner */}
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
              background: 'rgba(15, 23, 42, 0.85)',
              color: '#f8fafc',
              borderRadius: 10,
              padding: '1px 5px',
              fontSize: 10,
              border: '1px solid rgba(148, 163, 184, 0.35)',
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
  background: '#1e293b',
  border: '1px solid #334155',
  color: '#f8fafc',
  borderRadius: 6,
  padding: '1px 5px',
  fontSize: 10,
  cursor: 'pointer'
};
