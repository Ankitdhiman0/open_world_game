import React from 'react';
import {
  BIOME_ZONES,
  CHEST_SPECS,
  GROUND_VEHICLES,
  JET_SPAWN,
  LAKE_CENTER,
  LAKE_RADIUS,
  WORLD_RADIUS,
} from '../game/worldData';

interface RadarMinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  openedChestIds: string[];
}

export const RadarMinimap: React.FC<RadarMinimapProps> = ({
  playerX,
  playerZ,
  playerYaw,
  openedChestIds,
}) => {
  const size = 128;
  const half = size / 2;
  const scale = (half - 10) / WORLD_RADIUS;

  const toMap = (wx: number, wz: number) => ({
    x: half + wx * scale,
    y: half + wz * scale,
  });

  const p = toMap(playerX, playerZ);
  const lake = toMap(LAKE_CENTER.x, LAKE_CENTER.z);
  const jet = toMap(JET_SPAWN.x, JET_SPAWN.z);
  const rotDeg = (-playerYaw * 180) / Math.PI;

  return (
    <div
      className="pixel-panel rounded-md p-1.5"
      aria-label="Valley Radar"
      style={{ width: size + 14, height: size + 30 }}
    >
      <div className="flex items-center justify-between px-1 pb-1 text-[10px] font-mono-tabular uppercase tracking-wider text-slate-300">
        <span>Radar</span>
        <span className="text-emerald-400">N</span>
      </div>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="block rounded-sm bg-[#132d21] border border-emerald-800/70"
      >
        {/* Subtle overland range rings */}
        <circle cx={half} cy={half} r={half * 0.45} fill="none" stroke="rgba(167,243,208,0.14)" strokeWidth="1" />
        <circle cx={half} cy={half} r={half * 0.88} fill="none" stroke="rgba(167,243,208,0.18)" strokeWidth="1.2" />

        {/* Overland Biome Regions */}
        {BIOME_ZONES.map((z) => {
          const pos = toMap(z.centerX, z.centerZ);
          return (
            <circle
              key={z.id}
              cx={pos.x}
              cy={pos.y}
              r={Math.max(4, z.radius * scale)}
              fill={z.accentColor}
              fillOpacity={0.28}
              stroke={z.accentColor}
              strokeOpacity={0.65}
              strokeWidth="1"
            />
          );
        })}

        {/* Expanded Central Grand Lake */}
        <circle
          cx={lake.x}
          cy={lake.y}
          r={Math.max(5, LAKE_RADIUS * scale)}
          fill="#0ea5e9"
          fillOpacity={0.8}
          stroke="#7dd3fc"
          strokeWidth="0.8"
        />

        {/* Ground Vehicles */}
        {GROUND_VEHICLES.map((v) => {
          const pos = toMap(v.x, v.z);
          return (
            <rect
              key={v.id}
              x={pos.x - 1.5}
              y={pos.y - 1.5}
              width={3}
              height={3}
              fill="#f87171"
            />
          );
        })}

        {/* Airstrip Jet marker */}
        <rect x={jet.x - 2} y={jet.y - 2} width={4} height={4} fill="#38bdf8" />

        {/* Unopened Resource Chests */}
        {CHEST_SPECS.map((c) => {
          if (openedChestIds.includes(c.id)) return null;
          const pos = toMap(c.x, c.z);
          return (
            <polygon
              key={c.id}
              points={`${pos.x},${pos.y - 3.5} ${pos.x + 3.5},${pos.y} ${pos.x},${pos.y + 3.5} ${pos.x - 3.5},${pos.y}`}
              fill="#facc15"
            />
          );
        })}

        {/* Player heading arrow */}
        <g transform={`translate(${p.x}, ${p.y}) rotate(${rotDeg})`}>
          <polygon points="0,-5 3.6,4 0,2 -3.6,4" fill="#ffffff" stroke="#0f172a" strokeWidth="1" />
        </g>
      </svg>
    </div>
  );
};
