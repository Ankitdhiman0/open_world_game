import React from 'react';
import { HudSnapshot } from '../engine/OpenWorldEngine';
import { CHEST_SPECS, NPC_SPECS } from '../game/worldData';
import { GameProgressState, getBiomeDisplayName } from '../game/gameState';
import { RadarMinimap } from './RadarMinimap';

interface GameHudProps {
  hud: HudSnapshot;
  progress: GameProgressState;
  activeNpcId: string | null;
  npcReplyText: string | null;
  muted: boolean;
  bannerText: string | null;
  onToggleCamera: () => void;
  onInteract: () => void;
  onFireMissile: () => void;
  onBarrelRoll: (dir: -1 | 1) => void;
  onSelectNpcTopic: (reply: string) => void;
  onCloseNpc: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  progress,
  activeNpcId,
  npcReplyText,
  muted,
  bannerText,
  onToggleCamera,
  onInteract,
  onFireMissile,
  onBarrelRoll,
  onSelectNpcTopic,
  onCloseNpc,
  onToggleMute,
  onPause,
}) => {
  const activeNpc = activeNpcId ? NPC_SPECS.find((n) => n.id === activeNpcId) : null;

  const mountLabel =
    hud.mount === 'jet'
      ? 'Skyhawk VX-9 Jet'
      : hud.mount === 'buggy'
        ? 'Trail Buggy (Player)'
        : hud.mount === 'rover'
          ? 'Utility Rover (Player)'
          : hud.inLake
            ? 'Wading in Lake'
            : 'On Foot';

  const viewLabel =
    hud.cameraMode === 'cockpit' ? 'Cockpit' : hud.cameraMode === 'fpp' ? 'FPP' : '3PP';

  const showCrosshair =
    hud.cameraMode === 'fpp' || hud.cameraMode === 'cockpit' || hud.mount === 'jet';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Cockpit View Peripheral Framing */}
      {hud.mount === 'jet' && hud.cameraMode === 'cockpit' && (
        <div className="fixed inset-0 pointer-events-none border-[5px] border-slate-900/50">
          <div className="absolute top-28 left-4 px-2.5 py-1.5 rounded bg-slate-950/75 border border-emerald-400/35 text-xs font-mono-tabular text-emerald-300">
            <div>SPD {hud.speed} KTS</div>
            <div>ALT {hud.altitude} M</div>
          </div>
          <div className="absolute top-4 right-56 px-2.5 py-1.5 rounded bg-slate-950/75 border border-emerald-400/35 text-xs font-mono-tabular text-emerald-300 text-right">
            <div>CANOPY LOCKED</div>
            <div>{hud.barrelRollActive ? 'ROLLING 360' : 'ATTITUDE NOMINAL'}</div>
          </div>
        </div>
      )}

      {/* Exact Center Crosshair / Missile Lock Reticle */}
      {showCrosshair && !activeNpc && (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
          aria-hidden="true"
        >
          <svg width="36" height="36" viewBox="0 0 36 36">
            <circle
              cx="18"
              cy="18"
              r="11"
              fill="none"
              stroke={hud.lockedChestName ? '#fbbf24' : '#34d399'}
              strokeWidth="2"
              strokeDasharray={hud.lockedChestName ? 'none' : '4 3'}
            />
            <line x1="18" y1="2" x2="18" y2="8" stroke={hud.lockedChestName ? '#fbbf24' : '#34d399'} strokeWidth="2" />
            <line x1="18" y1="28" x2="18" y2="34" stroke={hud.lockedChestName ? '#fbbf24' : '#34d399'} strokeWidth="2" />
            <line x1="2" y1="18" x2="8" y2="18" stroke={hud.lockedChestName ? '#fbbf24' : '#34d399'} strokeWidth="2" />
            <line x1="28" y1="18" x2="34" y2="18" stroke={hud.lockedChestName ? '#fbbf24' : '#34d399'} strokeWidth="2" />
          </svg>
          {hud.lockedChestName && (
            <span className="mt-1 px-2 py-0.5 rounded-sm text-[11px] font-mono-tabular font-bold text-amber-300 bg-slate-950/85">
              LOCK: {hud.lockedChestName}
            </span>
          )}
        </div>
      )}

      {/* Top-Left Cluster: Mode, Biome, Chests & Camera Toggle */}
      <div className="absolute top-4 left-4 flex flex-col gap-2 pointer-events-auto">
        <div className="pixel-panel rounded-md px-3.5 py-2.5 flex items-center gap-4">
          <div>
            <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-slate-400">
              {mountLabel}
            </div>
            <div className="font-display font-bold text-base text-slate-100 leading-tight">
              {getBiomeDisplayName(hud.biome)}
            </div>
          </div>

          <div className="h-8 w-px bg-slate-700/70" />

          <div>
            <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-slate-400">
              Chests
            </div>
            <div className="font-mono-tabular font-bold text-lg text-amber-300 leading-tight">
              {progress.openedChestIds.length}/{CHEST_SPECS.length}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-slate-400">
              Crystals
            </div>
            <div className="font-mono-tabular font-bold text-lg text-sky-300 leading-tight">
              {progress.crystals}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            className="pixel-btn px-3 py-1.5 rounded-md text-xs font-mono-tabular font-semibold text-slate-100 cursor-pointer whitespace-nowrap"
          >
            View: {viewLabel} [V]
          </button>

          {hud.mount !== 'foot' && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onInteract();
              }}
              className="pixel-btn px-3 py-1.5 rounded-md text-xs font-mono-tabular font-semibold text-amber-300 cursor-pointer whitespace-nowrap"
            >
              Exit [E]
            </button>
          )}
        </div>
      </div>

      {/* Top-Right Cluster: Utility Buttons + Live Radar */}
      <div className="absolute top-4 right-4 flex flex-col items-end gap-2 pointer-events-auto">
        <div className="flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="pixel-btn w-10 h-10 rounded-md flex items-center justify-center text-slate-100 cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fillOpacity="0.2" />
              {muted ? (
                <>
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </>
              ) : (
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause Game"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="pixel-btn w-10 h-10 rounded-md flex items-center justify-center text-slate-100 cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>

        <RadarMinimap
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          playerYaw={hud.playerYaw}
          openedChestIds={progress.openedChestIds}
        />
      </div>

      {/* Transient Event Toast Banner (Chest Cracked / Biome Discovered) */}
      {bannerText && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="pixel-panel px-4 py-2 rounded-md text-sm font-display font-bold text-amber-300 tracking-wide">
            {bannerText}
          </div>
        </div>
      )}

      {/* Bottom-Center: NPC Dialogue Panel OR Context / Vehicle / Jet Controls */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 w-[min(640px,92vw)] flex flex-col items-center gap-2 pointer-events-auto">
        {activeNpc ? (
          <div className="pixel-panel w-full rounded-md p-4" role="dialog" aria-label={`Dialogue with ${activeNpc.name}`}>
            <div className="flex items-start justify-between gap-4 mb-2">
              <div>
                <div className="font-display font-bold text-base text-amber-300">{activeNpc.name}</div>
                <div className="text-xs font-mono-tabular text-slate-400">{activeNpc.role}</div>
              </div>
              <button
                type="button"
                onClick={onCloseNpc}
                className="pixel-btn px-2.5 py-1 rounded text-xs font-mono-tabular text-slate-200 cursor-pointer"
              >
                Close [Esc]
              </button>
            </div>

            <p className="text-sm text-slate-100 leading-relaxed mb-3">
              {npcReplyText ?? activeNpc.greeting}
            </p>

            <div className="flex flex-wrap gap-2">
              {activeNpc.topics.map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => onSelectNpcTopic(t.reply)}
                  className="pixel-btn px-3 py-1.5 rounded text-xs font-medium text-sky-200 cursor-pointer text-left"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        ) : hud.mount === 'jet' ? (
          <div className="pixel-panel rounded-md px-4 py-2.5 flex flex-wrap items-center justify-center gap-3">
            <div className="flex items-center gap-4 text-xs font-mono-tabular">
              <span>
                SPD <strong className="text-sky-300 text-sm">{hud.speed}</strong> KTS
              </span>
              <span>
                ALT <strong className="text-emerald-300 text-sm">{hud.altitude}</strong> M
              </span>
            </div>

            <div className="h-5 w-px bg-slate-700" />

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onBarrelRoll(1);
              }}
              className="pixel-btn px-3 py-1.5 rounded text-xs font-mono-tabular font-semibold text-sky-200 cursor-pointer whitespace-nowrap"
            >
              Roll Left [Q]
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onBarrelRoll(-1);
              }}
              className="pixel-btn px-3 py-1.5 rounded text-xs font-mono-tabular font-semibold text-sky-200 cursor-pointer whitespace-nowrap"
            >
              Roll Right [C]
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onFireMissile();
              }}
              className="px-3.5 py-1.5 rounded text-xs font-mono-tabular font-bold bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              Fire Missile [Space]
            </button>
          </div>
        ) : hud.mount === 'buggy' || hud.mount === 'rover' ? (
          <div className="pixel-panel rounded-md px-4 py-2.5 flex flex-wrap items-center justify-center gap-3">
            <span className="text-xs font-mono-tabular">
              SPD <strong className="text-amber-300 text-sm">{hud.speed}</strong> KM/H
            </span>
            <span className="text-xs text-slate-300">WASD Drive · Shift Turbo · V View</span>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onFireMissile();
              }}
              className="px-3 py-1.5 rounded text-xs font-mono-tabular font-bold bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              Fire Missile [F]
            </button>
          </div>
        ) : hud.nearbyPrompt ? (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              if (hud.nearbyPrompt?.type === 'chest') onFireMissile();
              else onInteract();
            }}
            className="pixel-panel px-4 py-2.5 rounded-md flex items-center gap-3 cursor-pointer hover:border-amber-400/80 transition-colors"
          >
            <span className="px-2 py-0.5 rounded-sm bg-amber-400 text-slate-950 font-mono-tabular font-bold text-xs">
              {hud.nearbyPrompt.type === 'chest' ? 'F' : 'E'}
            </span>
            <div className="text-left">
              <div className="text-sm font-display font-bold text-slate-100">
                {hud.nearbyPrompt.label}
              </div>
              <div className="text-xs text-slate-400">{hud.nearbyPrompt.sublabel}</div>
            </div>
          </button>
        ) : (
          <div
            className="px-3.5 py-1.5 rounded-md text-xs font-mono-tabular text-slate-300 hud-text-shadow"
            style={{ backgroundColor: 'rgba(9, 19, 28, 0.72)' }}
          >
            WASD Move · Arrows/Drag Look · V View · F Missile · Approach NPC/Vehicle/Jet + E
          </div>
        )}
      </div>
    </div>
  );
};
