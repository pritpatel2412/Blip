import React, { useEffect, useState } from 'react';
import { PetState, PetProfile } from '../shared/types';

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
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [imgError, setImgError] = useState<boolean>(false);
  const [squash, setSquash] = useState<boolean>(false);
  const [isBlinking, setIsBlinking] = useState<boolean>(false);

  useEffect(() => {
    // Enable click-through on transparent margins immediately
    window.electronAPI.setIgnoreMouseEvents(true, true);

    window.electronAPI.getPetState().then((res) => {
      if (res) {
        setPetState(res.state);
        setProfile(res.profile);
        if (res.speechBubble) setSpeechBubble(res.speechBubble);
      }
    });

    window.electronAPI.getCaptureStatus().then((res) => {
      if (res) setIsPaused(res.isPaused);
    });

    const unsubPet = window.electronAPI.onPetStateChange((payload) => {
      setPetState(payload.state);
      setProfile(payload.profile);
      setSpeechBubble(payload.speechBubble || null);
      setImgError(false);
      setSquash(true);
      setTimeout(() => setSquash(false), 550);
    });

    // Periodic subtle eye-blink animation
    const blinkInterval = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 140);
    }, 4200);

    return () => {
      unsubPet();
      clearInterval(blinkInterval);
    };
  }, []);

  const handleMouseEnter = () => {
    window.electronAPI.setIgnoreMouseEvents(false);
  };

  const handleMouseLeave = () => {
    window.electronAPI.setIgnoreMouseEvents(true, true);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    window.electronAPI.showPetContextMenu();
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.electronAPI.openDashboard();
  };

  const petId = profile.petId || 'cat';
  const spriteSrc = `./assets/pets/${petId}/${petState}.png`;
  const levelGlow =
    profile.level >= 3
      ? 'drop-shadow(0 0 10px rgba(250, 204, 21, 0.7))'
      : profile.level === 2
        ? 'drop-shadow(0 0 6px rgba(56, 189, 248, 0.55))'
        : 'drop-shadow(0 6px 12px rgba(0,0,0,0.3))';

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
        paddingBottom: 8,
        overflow: 'hidden',
        pointerEvents: 'none'
      }}
    >
      <style>{`
        @keyframes bob {
          0%, 100% { transform: translateY(0) scale(1, 1); }
          50% { transform: translateY(-6px) scale(0.98, 1.03); }
        }
        @keyframes squashStretch {
          0% { transform: scale(1, 1); }
          30% { transform: scale(1.14, 0.86); }
          65% { transform: scale(0.93, 1.08); }
          100% { transform: scale(1, 1); }
        }
        @keyframes floatHeart {
          0% { transform: translateY(0) scale(0.8); opacity: 1; }
          100% { transform: translateY(-24px) scale(1.2); opacity: 0; }
        }
        @keyframes floatZzz {
          0% { transform: translate(0, 0) scale(0.8); opacity: 0.85; }
          100% { transform: translate(12px, -20px) scale(1.3); opacity: 0; }
        }
        @keyframes popIn {
          0% { transform: scale(0.6); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
        .pet-squash {
          animation: squashStretch 0.5s ease-out;
        }
        .pet-bob {
          animation: bob 2.8s ease-in-out infinite;
        }
      `}</style>

      {/* Speech Bubble */}
      {speechBubble && (
        <div
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          style={{
            maxWidth: 185,
            background: 'white',
            color: '#1e293b',
            borderRadius: 12,
            padding: '7px 10px',
            fontSize: 11,
            fontWeight: 600,
            lineHeight: 1.35,
            boxShadow: '0 8px 20px rgba(0,0,0,0.25)',
            marginBottom: 4,
            textAlign: 'center',
            position: 'relative',
            animation: 'popIn 0.25s ease-out',
            border: '1px solid #e2e8f0',
            zIndex: 10,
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
              borderTop: '6px solid white'
            }}
          />
        </div>
      )}

      {/* Floating Particles */}
      {petState === 'celebrate' && (
        <div
          style={{
            position: 'absolute',
            top: 22,
            fontSize: 16,
            animation: 'floatHeart 1.5s infinite ease-out',
            pointerEvents: 'none'
          }}
        >
          ❤️
        </div>
      )}

      {(petState === 'sleeping' || petState === 'sleepy') && (
        <div
          style={{
            position: 'absolute',
            top: 25,
            right: 40,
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
            top: 26,
            right: 38,
            fontSize: 12,
            fontWeight: 800,
            color: '#a78bfa',
            animation: 'popIn 0.8s infinite alternate',
            pointerEvents: 'none'
          }}
        >
          💭
        </div>
      )}

      {/* Main Pet Interactive Hitbox (128x128) */}
      <div
        className={`pet-bob ${squash ? 'pet-squash' : ''}`}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onContextMenu={handleContextMenu}
        onDoubleClick={handleDoubleClick}
        title={`${profile.name} (Lv.${profile.level} • ${petState}) — Right-click for menu, Double-click for Dashboard`}
        style={{
          width: 128,
          height: 128,
          cursor: 'grab',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'auto',
          WebkitAppRegion: 'drag' as any
        }}
      >
        {/* Level 3 Crown / Level 2 Sparkle */}
        {profile.level >= 3 && (
          <div style={{ position: 'absolute', top: 6, fontSize: 14, pointerEvents: 'none', zIndex: 5 }}>👑</div>
        )}
        {profile.level === 2 && (
          <div style={{ position: 'absolute', top: 10, right: 18, fontSize: 12, pointerEvents: 'none', zIndex: 5 }}>✨</div>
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
              transform: isBlinking && petState === 'idle' ? 'scaleY(0.95)' : 'scaleY(1)',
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
              background: isPaused ? '#94a3b8' : petId === 'dog' ? '#eab308' : '#f97316',
              boxShadow: '0 6px 16px rgba(0,0,0,0.3)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              fontSize: 10,
              fontWeight: 800
            }}
          >
            <div style={{ display: 'flex', gap: 14, marginBottom: 4 }}>
              <div style={{ width: 8, height: isBlinking ? 2 : 8, background: '#1e293b', borderRadius: '50%' }} />
              <div style={{ width: 8, height: isBlinking ? 2 : 8, background: '#1e293b', borderRadius: '50%' }} />
            </div>
            <span>{profile.name}</span>
          </div>
        )}

        {isPaused && (
          <div
            style={{
              position: 'absolute',
              bottom: 8,
              right: 14,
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
        )}
      </div>
    </div>
  );
};
