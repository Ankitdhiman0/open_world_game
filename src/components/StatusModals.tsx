import React from "react";
import { CHEST_SPECS, BIOME_ZONES } from "../game/worldData";
import { GameProgressState } from "../game/gameState";

interface PauseModalProps {
  progress: GameProgressState;
  ecoMode: boolean;
  onResume: () => void;
  onToggleEco: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  progress,
  ecoMode,
  onResume,
  onToggleEco,
  onRestart,
  onReturnTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(5, 10, 16, 0.72)" }}
      role="dialog"
      aria-label="Game Paused"
    >
      <div className="pixel-panel w-full max-w-md rounded-md p-6">
        <h2 className="font-display font-bold text-2xl text-slate-100 mb-1">
          Free-Roam Paused
        </h2>
        <p className="text-xs font-mono-tabular text-slate-400 mb-5">
          Voxel Skies · Pixel Forest Valley
        </p>

        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className="rounded bg-slate-900/90 border border-slate-700/60 p-3">
            <div className="text-[11px] font-mono-tabular text-slate-400">
              Chests
            </div>
            <div className="font-mono-tabular font-bold text-xl text-amber-300">
              {progress.openedChestIds.length}/{CHEST_SPECS.length}
            </div>
          </div>
          <div className="rounded bg-slate-900/90 border border-slate-700/60 p-3">
            <div className="text-[11px] font-mono-tabular text-slate-400">
              Biomes
            </div>
            <div className="font-mono-tabular font-bold text-xl text-emerald-300">
              {progress.discoveredBiomes.length}/{BIOME_ZONES.length}
            </div>
          </div>
          <div className="rounded bg-slate-900/90 border border-slate-700/60 p-3">
            <div className="text-[11px] font-mono-tabular text-slate-400">
              Crystals
            </div>
            <div className="font-mono-tabular font-bold text-xl text-sky-300">
              {progress.crystals}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-md font-display font-bold text-sm bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer"
          >
            Resume Exploring
          </button>

          <button
            type="button"
            onClick={onToggleEco}
            className="pixel-btn w-full py-2.5 rounded-md text-xs font-mono-tabular font-semibold text-slate-200 cursor-pointer"
          >
            Graphics Mode: {ecoMode ? "Low-PC Eco (Fastest)" : "Standard"}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="pixel-btn py-2.5 rounded-md text-xs font-semibold text-slate-200 cursor-pointer"
            >
              Reset World
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="pixel-btn py-2.5 rounded-md text-xs font-semibold text-slate-200 cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
