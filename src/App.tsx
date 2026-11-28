import { useCallback, useEffect, useRef, useState } from 'react';
import { HudSnapshot, OpenWorldEngine } from './engine/OpenWorldEngine';
import {
  applyBiomeDiscovery,
  applyChestOpened,
  applyNpcMet,
  createInitialProgress,
  GameProgressState,
  getBiomeDisplayName,
} from './game/gameState';
import { CHEST_SPECS, PLAYER_SPAWN } from './game/worldData';
import { TitleScreen } from './components/TitleScreen';
import { GameHud } from './components/GameHud';
import { PauseModal } from './components/StatusModals';

type GamePhase = 'title' | 'playing' | 'paused';

const INITIAL_HUD: HudSnapshot = {
  mount: 'foot',
  cameraMode: '3pp',
  biome: 'haven',
  speed: 0,
  altitude: 3,
  inLake: false,
  barrelRollActive: false,
  missileCooldown: 0,
  lockedChestName: null,
  nearbyPrompt: null,
  playerX: PLAYER_SPAWN.x,
  playerZ: PLAYER_SPAWN.z,
  playerYaw: PLAYER_SPAWN.yaw,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OpenWorldEngine | null>(null);

  const initialAutoStart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [phase, setPhase] = useState<GamePhase>(initialAutoStart ? 'playing' : 'title');
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;

  const [progress, setProgress] = useState<GameProgressState>(() => createInitialProgress());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [activeNpcId, setActiveNpcId] = useState<string | null>(null);
  const [npcReplyText, setNpcReplyText] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [ecoMode, setEcoMode] = useState(false);
  const [bannerText, setBannerText] = useState<string | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const showBanner = useCallback((msg: string) => {
    setBannerText(msg);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setBannerText(null);
    }, 2800);
  }, []);

  useEffect(() => {
    document.body.dataset.state = phase;
    engineRef.current?.setPhase(phase);
  }, [phase]);

  useEffect(() => {
    engineRef.current?.setDialogueOpen(activeNpcId !== null);
  }, [activeNpcId]);

  const startGame = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setPhase('playing');
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new OpenWorldEngine(container, {
      onHudUpdate: (snap) => {
        setHud(snap);
      },
      onTalkNpc: (npcId) => {
        if (!npcId) {
          setActiveNpcId(null);
          setNpcReplyText(null);
          return;
        }
        setActiveNpcId(npcId);
        setNpcReplyText(null);
        setProgress((prev) => applyNpcMet(prev, npcId));
      },
      onChestOpened: (chestId) => {
        const spec = CHEST_SPECS.find((c) => c.id === chestId);
        setProgress((prev) => {
          const { next, alreadyOpened } = applyChestOpened(prev, chestId);
          if (!alreadyOpened && spec) {
            showBanner(`Opened ${spec.name}: +${spec.crystals} Crystals (${spec.rewardLabel})`);
          }
          return next;
        });
      },
      onBiomeVisited: (biome) => {
        setProgress((prev) => {
          const next = applyBiomeDiscovery(prev, biome);
          if (next !== prev) {
            showBanner(`Entered ${getBiomeDisplayName(biome)}`);
          }
          return next;
        });
      },
      onBarrelRoll: () => {
        setProgress((prev) => ({
          ...prev,
          barrelRollsPerformed: prev.barrelRollsPerformed + 1,
        }));
        showBanner('Barrel Roll!');
      },
      onMissileFired: () => {
        setProgress((prev) => ({
          ...prev,
          missilesFired: prev.missilesFired + 1,
        }));
      },
      onMountChanged: (mount, cameraMode) => {
        setProgress((prev) => ({ ...prev, mount, cameraMode }));
      },
      onTogglePause: () => {
        setPhase((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
      },
    });

    engineRef.current = engine;
    engine.setPhase(phaseRef.current);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [showBanner]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startGame();
      } else if (phaseRef.current === 'playing' && e.code === 'KeyM') {
        setMuted((prev) => {
          const next = !prev;
          engineRef.current?.sound.setMuted(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startGame]);

  const handleToggleEco = () => {
    setEcoMode((prev) => {
      const next = !prev;
      engineRef.current?.setEcoMode(next);
      return next;
    });
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.sound.setMuted(next);
      return next;
    });
  };

  const handleRestart = () => {
    setActiveNpcId(null);
    setNpcReplyText(null);
    setProgress(createInitialProgress());
    engineRef.current?.resetWorld();
    setPhase('playing');
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      <div
        ref={mountRef}
        data-testid="world-canvas-mount"
        className="absolute inset-0 w-full h-full"
      />

      {phase === 'title' && (
        <TitleScreen onStart={startGame} ecoMode={ecoMode} onToggleEco={handleToggleEco} />
      )}

      {phase === 'playing' && (
        <GameHud
          hud={hud}
          progress={progress}
          activeNpcId={activeNpcId}
          npcReplyText={npcReplyText}
          muted={muted}
          bannerText={bannerText}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onInteract={() => engineRef.current?.interactOrMount()}
          onFireMissile={() => engineRef.current?.fireMissile()}
          onBarrelRoll={(dir) => engineRef.current?.triggerManualBarrelRoll(dir)}
          onSelectNpcTopic={(reply) => setNpcReplyText(reply)}
          onCloseNpc={() => {
            setActiveNpcId(null);
            setNpcReplyText(null);
          }}
          onToggleMute={handleToggleMute}
          onPause={() => setPhase('paused')}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          progress={progress}
          ecoMode={ecoMode}
          onResume={() => setPhase('playing')}
          onToggleEco={handleToggleEco}
          onRestart={handleRestart}
          onReturnTitle={() => {
            handleRestart();
            setPhase('title');
          }}
        />
      )}
    </main>
  );
}
