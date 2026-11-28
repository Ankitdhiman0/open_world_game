import React from "react";

interface TitleScreenProps {
  onStart: () => void;
  ecoMode: boolean;
  onToggleEco: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStart,
  ecoMode,
  onToggleEco,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Top-left Title Emblem over sky negative space */}
      <div className="max-w-xl pointer-events-auto">
        <div
          className="inline-block rounded-md p-5 md:p-6"
          style={{
            backgroundColor: "rgba(9, 19, 28, 0.84)",
            border: "2px solid rgba(148, 163, 184, 0.35)",
            boxShadow: "0 6px 0 rgba(4, 9, 15, 0.85)",
          }}
        >
          {/* Custom Inline SVG Emblem Lockup */}
          <svg
            viewBox="0 0 360 72"
            className="w-72 md:w-88 h-auto mb-3"
            aria-label="Voxel Skies: Pixel Archipelago"
          >
            {/* Pixel Wing Crest */}
            <rect x="4" y="14" width="12" height="12" fill="#f59e0b" />
            <rect x="16" y="14" width="12" height="12" fill="#fbbf24" />
            <rect x="10" y="26" width="18" height="12" fill="#38bdf8" />
            <rect x="28" y="20" width="12" height="12" fill="#0ea5e9" />
            <rect x="16" y="38" width="12" height="10" fill="#34d399" />

            <text
              x="54"
              y="34"
              fill="#f8fafc"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="30"
              letterSpacing="1.5"
            >
              VOXEL SKIES
            </text>
            <text
              x="55"
              y="56"
              fill="#94a3b8"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="500"
              fontSize="12"
              letterSpacing="2.4"
            >
              FOREST VALLEY OPEN WORLD
            </text>
          </svg>

          <p className="text-sm text-slate-300 leading-relaxed mb-5 max-w-md">
            Roam vast oak and pine forests, explore the expanded Grand Lake,
            talk with villagers, drive your two exclusive vehicles, and pilot
            the Skyhawk jet across highland biomes.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="px-6 py-3 rounded-md font-display font-bold text-base tracking-wide text-slate-950 bg-amber-400 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              style={{ boxShadow: "0 4px 0 #b45309" }}
            >
              Launch World
            </button>

            <button
              type="button"
              onClick={onToggleEco}
              className="pixel-btn px-4 py-3 rounded-md text-xs font-mono-tabular font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              Graphics: {ecoMode ? "Low-PC Eco" : "Standard"}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Safe-Margin Single-Line Control Hint */}
      <div className="flex justify-center">
        <div
          className="px-4 py-2 rounded-md text-xs font-mono-tabular text-slate-200 hud-text-shadow"
          style={{ backgroundColor: "rgba(9, 19, 28, 0.78)" }}
        >
          WASD Move / Fly · E Interact / Enter Vehicle · V Camera (3PP / FPP /
          Cockpit) · Q / C Barrel Roll · F / Space Missile
        </div>
      </div>
    </div>
  );
};
