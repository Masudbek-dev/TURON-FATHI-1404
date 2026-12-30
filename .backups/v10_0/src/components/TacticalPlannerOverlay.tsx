import React, { useRef, useState } from 'react';
import {
  Move,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Shield,
  Swords,
  Trash2,
} from 'lucide-react';
import { BATTLE_HALF_D, BATTLE_HALF_W, WALL_Z } from '../engine/battleEngine';
import { getPoliticalMapColor } from '../data/politicalPalette';
import { getDict } from '../i18n';
import type { BattleOrderType, BattleState, BattleUnit, Locale } from '../types/game';
import { getUnitIconKind, UnitVectorIcon } from './UnitIcons';

type PlannerTool = 'deploy' | 'line' | 'path' | 'attack' | 'flank' | 'hold';

interface TacticalPlannerOverlayProps {
  battle: BattleState;
  battleViewMode: '2d' | '3d';
  locale: Locale;
  onSelectUnit: (unitId: string, additive?: boolean) => void;
  onDeployUnit: (unitId: string, x: number, z: number) => void;
  onDeployLine: (x1: number, z1: number, x2: number, z2: number) => void;
  onSetGeometry: (widthMult: number, depthMult: number) => void;
  onSetFacing: (facingOffsetRad: number) => void;
  onToggleReserve: () => void;
  onAssignPath: (
    unitId: string,
    path: { x: number; z: number }[],
    order: BattleOrderType,
    role?: BattleUnit['role']
  ) => void;
  onApplyTolgama: () => void;
  onClearPlans: () => void;
  onSavePlan: () => void;
  onLoadPlan: () => void;
  onStartCombat: () => void;
}

const SVG_W = 650;
const SVG_H = 440;

function worldToSvg(x: number, z: number): [number, number] {
  const sx = ((x + BATTLE_HALF_W) / (BATTLE_HALF_W * 2)) * SVG_W;
  const sy = ((z + BATTLE_HALF_D) / (BATTLE_HALF_D * 2)) * SVG_H;
  return [sx, sy];
}

function svgToWorld(sx: number, sy: number): [number, number] {
  const x = (sx / SVG_W) * (BATTLE_HALF_W * 2) - BATTLE_HALF_W;
  const z = (sy / SVG_H) * (BATTLE_HALF_D * 2) - BATTLE_HALF_D;
  return [x, z];
}

/**
 * V10 Interactive 2D Tactical Battle Planner + Live Combat Minimap.
 * Scaled to the enlarged 260×176 battlefield (BATTLE_HALF_W = 130, BATTLE_HALF_D = 88)
 * with whole-army line deployment, multi-formation selection, width/depth/facing,
 * reserve hold toggles, and editable 4-stage To‘lg‘ama maneuver.
 */
export const TacticalPlannerOverlay: React.FC<TacticalPlannerOverlayProps> = ({
  battle,
  battleViewMode,
  locale,
  onSelectUnit,
  onDeployUnit,
  onDeployLine,
  onSetGeometry,
  onSetFacing,
  onToggleReserve,
  onAssignPath,
  onApplyTolgama,
  onClearPlans,
  onSavePlan,
  onLoadPlan,
  onStartCombat,
}) => {
  const dict = getDict(locale);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tool, setTool] = useState<PlannerTool>('path');
  const [dragUnitId, setDragUnitId] = useState<string | null>(null);
  const [draftPath, setDraftPath] = useState<{ x: number; z: number }[]>([]);
  const [lineDraft, setLineDraft] = useState<{ x1: number; z1: number; x2: number; z2: number } | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const isExpanded = battleViewMode === '2d' && !collapsed;
  const attColor = getPoliticalMapColor(battle.attackerFaction);
  const defColor = getPoliticalMapColor(battle.defenderFaction);

  const getLocalSvgCoords = (e: React.PointerEvent<SVGSVGElement>): [number, number] => {
    const rect = svgRef.current!.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) / rect.width) * SVG_W,
      ((e.clientY - rect.top) / rect.height) * SVG_H,
    ];
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isExpanded || !svgRef.current) return;
    const [sx, sy] = getLocalSvgCoords(e);
    const [wx, wz] = svgToWorld(sx, sy);

    if (tool === 'line') {
      setLineDraft({ x1: wx, z1: wz, x2: wx, z2: wz });
      svgRef.current.setPointerCapture(e.pointerId);
      return;
    }

    // Check if player clicked on one of their own units (scaled for 260x176 arena)
    const hitUnit = battle.units.find(
      (u) =>
        u.side === 'attacker' &&
        u.count > 0 &&
        !u.routing &&
        Math.hypot(u.x - wx, u.z - wz) < 11
    );

    if (hitUnit) {
      onSelectUnit(hitUnit.id, e.shiftKey);
      if (tool === 'deploy') {
        setDragUnitId(hitUnit.id);
        svgRef.current.setPointerCapture(e.pointerId);
        return;
      }
      if (tool === 'hold') {
        onAssignPath(hitUnit.id, [{ x: hitUnit.x, z: hitUnit.z }], 'hold', 'center');
        return;
      }
      setDragUnitId(hitUnit.id);
      setDraftPath([{ x: wx, z: wz }]);
      svgRef.current.setPointerCapture(e.pointerId);
      return;
    }

    // Clicking empty ground while a unit is already selected draws path from that unit
    const sel = battle.units.find((u) => u.side === 'attacker' && u.selected && u.count > 0);
    if (sel && tool !== 'deploy' && tool !== 'hold') {
      setDragUnitId(sel.id);
      setDraftPath([{ x: sel.x, z: sel.z }, { x: wx, z: wz }]);
      svgRef.current.setPointerCapture(e.pointerId);
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const [sx, sy] = getLocalSvgCoords(e);
    const [wx, wz] = svgToWorld(sx, sy);

    if (lineDraft) {
      setLineDraft((prev) => (prev ? { ...prev, x2: wx, z2: wz } : null));
      return;
    }

    if (!dragUnitId) return;

    if (tool === 'deploy') {
      onDeployUnit(dragUnitId, wx, wz);
      return;
    }

    setDraftPath((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.hypot(last.x - wx, last.z - wz) < 8) return prev;
      return [...prev.slice(-11), { x: wx, z: wz }];
    });
  };

  const handleSvgPointerUp = () => {
    if (lineDraft) {
      if (Math.hypot(lineDraft.x2 - lineDraft.x1, lineDraft.z2 - lineDraft.z1) >= 8) {
        onDeployLine(lineDraft.x1, lineDraft.z1, lineDraft.x2, lineDraft.z2);
      }
      setLineDraft(null);
      return;
    }
    if (!dragUnitId) return;
    if (tool !== 'deploy' && draftPath.length >= 2) {
      const order: BattleOrderType =
        tool === 'attack' ? 'attack' : tool === 'flank' ? 'flank' : 'move';
      const role: BattleUnit['role'] =
        tool === 'flank'
          ? draftPath[draftPath.length - 1].x < 0
            ? 'left_flank'
            : 'right_flank'
          : undefined;
      onAssignPath(dragUnitId, draftPath.slice(1), order, role);
    }
    setDragUnitId(null);
    setDraftPath([]);
  };

  const renderArenaFeatures = () => {
    const [gateX, gateY] = worldToSvg(0, WALL_Z);
    const [wallLeftX] = worldToSvg(-88, WALL_Z);
    const [wallRightX] = worldToSvg(88, WALL_Z);
    const [attCampX, attCampY] = worldToSvg(0, 66);
    const [defCampX, defCampY] = worldToSvg(0, -66);
    const [roadX, roadY1] = worldToSvg(0, -88);
    const [, roadY2] = worldToSvg(0, 88);
    const gateHalfW = 24;
    const riverW = (22 / (BATTLE_HALF_W * 2)) * SVG_W;

    return (
      <g>
        {/* Subtle terrain grid */}
        {[-90, -60, -30, 0, 30, 60, 90].map((gx) => {
          const [sx] = worldToSvg(gx, 0);
          return <line key={gx} x1={sx} y1={0} x2={sx} y2={SVG_H} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />;
        })}
        {[-60, -30, 0, 30, 60].map((gz) => {
          const [, sy] = worldToSvg(0, gz);
          return <line key={gz} x1={0} y1={sy} x2={SVG_W} y2={sy} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />;
        })}

        {/* Central earthen road */}
        <line x1={roadX} y1={roadY1} x2={roadX} y2={roadY2} stroke="#8B7B5F" strokeOpacity={0.55} strokeWidth={18} />

        {/* Forest cover flanks */}
        {battle.biome === 'forest' && (
          <>
            <rect x={12} y={76} width={118} height={288} rx={10} fill="#365136" fillOpacity={0.48} />
            <rect x={SVG_W - 130} y={76} width={118} height={288} rx={10} fill="#365136" fillOpacity={0.48} />
          </>
        )}

        {/* River & stone bridge bottleneck */}
        {battle.biome === 'river' && (
          <>
            <rect x={SVG_W / 2 - riverW / 2} y={0} width={riverW} height={SVG_H} fill="#365A76" fillOpacity={0.78} />
            <rect x={SVG_W / 2 - riverW * 0.7} y={SVG_H / 2 - 14} width={riverW * 1.4} height={28} fill="#AA9C84" stroke="#5A5042" strokeWidth={1.5} />
          </>
        )}

        {/* Highland contour ellipses */}
        {(battle.biome === 'mountain' || battle.biome === 'highland') && (
          <>
            <ellipse cx={140} cy={135} rx={82} ry={48} fill="none" stroke="rgba(218,210,190,0.3)" strokeDasharray="4 3" />
            <ellipse cx={510} cy={135} rx={82} ry={48} fill="none" stroke="rgba(218,210,190,0.3)" strokeDasharray="4 3" />
          </>
        )}

        {/* Defensive earthworks & palisade stakes */}
        {[-38, 38].map((ex) => {
          const [sx, sy] = worldToSvg(ex, battle.isSiege ? 28 : 20);
          return <rect key={ex} x={sx - 26} y={sy - 4} width={52} height={8} fill="#6F5C43" stroke="#3E3224" strokeWidth={1} />;
        })}

        {/* Siege fortress wall & breakable gate */}
        {battle.isSiege && (
          <g>
            <rect x={wallLeftX} y={gateY - 7} width={Math.max(10, gateX - gateHalfW - wallLeftX)} height={14} fill="#BFB097" stroke="#4D4234" strokeWidth={1.5} />
            <rect x={gateX + gateHalfW} y={gateY - 7} width={Math.max(10, wallRightX - (gateX + gateHalfW))} height={14} fill="#BFB097" stroke="#4D4234" strokeWidth={1.5} />
            <rect
              x={gateX - gateHalfW}
              y={gateY - 6}
              width={gateHalfW * 2}
              height={12}
              fill={battle.gateHp > 0 ? '#694729' : '#3C2A1E'}
              stroke="#E7D3A3"
              strokeWidth={battle.gateHp > 0 ? 1 : 0.5}
              strokeDasharray={battle.gateHp > 0 ? undefined : '3 2'}
            />
          </g>
        )}

        {/* Military Camps / Tents / Supply Depots */}
        <g>
          <rect x={attCampX - 46} y={attCampY - 12} width={92} height={24} fill="#2A2F38" fillOpacity={0.82} stroke={attColor} strokeWidth={1.5} />
          <text x={attCampX} y={attCampY + 4} textAnchor="middle" fill="#D5DBE4" fontSize={8.5} fontWeight={600}>
            {dict.planner.camp}
          </text>
        </g>
        {!battle.isSiege && (
          <g>
            <rect x={defCampX - 46} y={defCampY - 12} width={92} height={24} fill="#2A2F38" fillOpacity={0.82} stroke={defColor} strokeWidth={1.5} />
            <text x={defCampX} y={defCampY + 4} textAnchor="middle" fill="#D5DBE4" fontSize={8.5} fontWeight={600}>
              {dict.planner.camp}
            </text>
          </g>
        )}
      </g>
    );
  };

  if (!isExpanded) {
    // Compact live minimap docked in top-left during 3D Field combat
    return (
      <div className="fixed top-13 left-3 z-20 bg-[#181B20] border border-[#323944] p-1.5 select-none">
        <div className="flex items-center justify-between gap-2 mb-1 px-0.5 text-[10px]">
          <span className="font-semibold text-[#F0F2F5]">
            {battle.encirclementDetected ? dict.planner.encircled : dict.planner.liveMap}
          </span>
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="text-[#C9AE70] hover:underline"
          >
            {dict.dock.view2d}
          </button>
        </div>
        <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} className="w-48 h-[130px] bg-[#222820] border border-[#323944]">
          {renderArenaFeatures()}
          {battle.units.map((u) => {
            if (u.count <= 0) return null;
            const [sx, sy] = worldToSvg(u.x, u.z);
            return (
              <rect
                key={u.id}
                x={sx - 7}
                y={sy - 5}
                width={14}
                height={10}
                fill={u.side === 'attacker' ? attColor : defColor}
                stroke={u.selected ? '#E7D3A3' : '#14171C'}
                strokeWidth={u.selected ? 2 : 1}
              />
            );
          })}
        </svg>
      </div>
    );
  }

  // Full Interactive 2D Tactical Planning Board (V10 wide flat slate)
  const selectedUnits = battle.units.filter((u) => u.side === 'attacker' && u.selected && u.count > 0);
  const selectedUnit = selectedUnits[0];
  const bgTint =
    battle.biome === 'desert' ? '#6D5D42' : battle.biome === 'mountain' ? '#4F555A' : '#3C4837';

  return (
    <div className="fixed top-12 left-3 z-20 w-[min(96vw,880px)] bg-[#181B20] border border-[#323944] text-[#F0F2F5] select-none">
      {/* Compact Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-[#323944]">
        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-semibold text-[#C9AE70]">{dict.planner.title}</span>
          <span className="text-[10px] text-[#86909F] tabular-nums">
            {BATTLE_HALF_W * 2}×{BATTLE_HALF_D * 2}m · {battle.isSiege ? dict.dock.wall : 'Field'}
          </span>
          {battle.encirclementDetected && (
            <span className="text-[10px] font-semibold text-[#6DAE7B]">{dict.planner.encircled}</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onApplyTolgama}
            className="px-2 py-0.5 text-[10.5px] font-semibold bg-[#2B4C7E] hover:bg-[#365E99] text-[#F0F2F5] border border-[#5D80B6]"
          >
            {dict.planner.tolgama}
          </button>
          <button
            type="button"
            onClick={onSavePlan}
            title={dict.planner.savePlan}
            className="p-1 bg-[#20242B] border border-[#323944] hover:border-[#C9AE70]"
          >
            <Save className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onLoadPlan}
            title={dict.planner.loadPlan}
            className="p-1 bg-[#20242B] border border-[#323944] hover:border-[#C9AE70]"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onClearPlans}
            title={dict.planner.clearPlan}
            className="p-1 bg-[#20242B] border border-[#323944] hover:border-[#D16C62]"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="px-1.5 py-0.5 text-[10px] bg-[#20242B] border border-[#323944] text-[#B6BEC9]"
          >
            {dict.planner.hide}
          </button>
        </div>
      </div>

      {/* Drawing Tools + Whole-Army Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-[#323944] bg-[#20242B]">
        <div className="flex flex-wrap items-center gap-1">
          {([
            { id: 'deploy', label: dict.planner.toolDeploy, icon: <Move className="w-3 h-3" /> },
            { id: 'line', label: dict.planner.toolLine, icon: <Move className="w-3 h-3" /> },
            { id: 'path', label: dict.planner.toolPath, icon: <Pencil className="w-3 h-3" /> },
            { id: 'attack', label: dict.planner.toolAttack, icon: <Swords className="w-3 h-3" /> },
            { id: 'flank', label: dict.planner.toolFlank, icon: <Swords className="w-3 h-3" /> },
            { id: 'hold', label: dict.planner.toolHold, icon: <Shield className="w-3 h-3" /> },
          ] as { id: PlannerTool; label: string; icon: React.ReactNode }[]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              className={`flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium border ${
                tool === t.id
                  ? 'bg-[#C9AE70] text-[#14171C] border-[#C9AE70]'
                  : 'bg-[#181B20] text-[#B6BEC9] border-[#323944] hover:border-[#C9AE70]/60'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onStartCombat}
          className="flex items-center gap-1 px-2.5 py-0.5 text-[10.5px] font-semibold bg-[#4A6B4E] hover:bg-[#5B815F] text-[#F0F2F5] border border-[#6DAE7B]"
        >
          <Play className="w-3 h-3" />
          {battle.paused ? dict.planner.execute : dict.dock.playing}
        </button>
      </div>

      {/* Formation Geometry, Facing & Reserve Bar */}
      {selectedUnit && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 border-b border-[#323944] bg-[#181B20] text-[10px] tabular-nums">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#86909F]">{selectedUnits.length}× sel</span>
            <label className="flex items-center gap-1 text-[#B6BEC9]">
              <span>{dict.planner.width}</span>
              <input
                type="range"
                min={0.6}
                max={1.8}
                step={0.1}
                value={selectedUnit.width ?? 1}
                onChange={(e) => onSetGeometry(Number(e.target.value), selectedUnit.depth ?? 1)}
                className="w-16 accent-[#C9AE70]"
              />
              <span className="w-6 text-[#F0F2F5]">{(selectedUnit.width ?? 1).toFixed(1)}</span>
            </label>
            <label className="flex items-center gap-1 text-[#B6BEC9]">
              <span>{dict.planner.depth}</span>
              <input
                type="range"
                min={0.6}
                max={1.8}
                step={0.1}
                value={selectedUnit.depth ?? 1}
                onChange={(e) => onSetGeometry(selectedUnit.width ?? 1, Number(e.target.value))}
                className="w-16 accent-[#C9AE70]"
              />
              <span className="w-6 text-[#F0F2F5]">{(selectedUnit.depth ?? 1).toFixed(1)}</span>
            </label>
            <label className="flex items-center gap-1 text-[#B6BEC9]">
              <span>{dict.planner.facing}</span>
              <input
                type="range"
                min={-180}
                max={180}
                step={15}
                value={Math.round(((selectedUnit.facingOffset ?? 0) * 180) / Math.PI)}
                onChange={(e) => onSetFacing((Number(e.target.value) * Math.PI) / 180)}
                className="w-16 accent-[#7DA4CF]"
              />
              <span className="w-8 text-[#F0F2F5]">{Math.round(((selectedUnit.facingOffset ?? 0) * 180) / Math.PI)}°</span>
            </label>
          </div>
          <button
            type="button"
            onClick={onToggleReserve}
            className={`px-2 py-0.5 text-[10px] font-semibold border ${
              selectedUnit.isReserve
                ? 'bg-[#3B3325] text-[#C9AE70] border-[#C9AE70]'
                : 'bg-[#20242B] text-[#B6BEC9] border-[#323944] hover:border-[#C9AE70]/60'
            }`}
          >
            {dict.planner.reserve}: {selectedUnit.isReserve ? 'ON' : 'OFF'}
          </button>
        </div>
      )}

      {/* Interactive SVG Canvas */}
      <div className="p-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerLeave={handleSvgPointerUp}
          className="w-full max-h-[58vh] h-auto block border border-[#323944] touch-none cursor-crosshair"
          style={{ backgroundColor: bgTint }}
        >
          <defs>
            <marker id="arrGold" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#C9AE70" />
            </marker>
            <marker id="arrRed" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#D16C62" />
            </marker>
            <marker id="arrBlue" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#7DA4CF" />
            </marker>
          </defs>

          {renderArenaFeatures()}

          {/* Existing player-drawn tactical paths */}
          {battle.units.map((u) => {
            if (u.side !== 'attacker' || u.count <= 0 || !u.plannedPath || u.plannedPath.length === 0) return null;
            const pts = [worldToSvg(u.x, u.z), ...u.plannedPath.map((p) => worldToSvg(p.x, p.z))];
            const d = pts.map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
            const isAtk = u.order === 'attack' || u.order === 'charge' || u.order === 'siege_gate';
            const isFlank = u.order === 'flank' || u.formation === 'tolgama';
            const stroke = isAtk ? '#D16C62' : isFlank ? '#C9AE70' : '#7DA4CF';
            const marker = isAtk ? 'url(#arrRed)' : isFlank ? 'url(#arrGold)' : 'url(#arrBlue)';
            return (
              <path
                key={`path_${u.id}`}
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={2.2}
                strokeDasharray={isFlank ? '6 3' : undefined}
                markerEnd={marker}
              />
            );
          })}

          {/* Line deploy drag preview */}
          {lineDraft && (() => {
            const [x1, y1] = worldToSvg(lineDraft.x1, lineDraft.z1);
            const [x2, y2] = worldToSvg(lineDraft.x2, lineDraft.z2);
            return (
              <g>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#E7D3A3" strokeWidth={2.5} strokeDasharray="6 3" />
                <circle cx={x1} cy={y1} r={4} fill="#E7D3A3" />
                <circle cx={x2} cy={y2} r={4} fill="#E7D3A3" />
              </g>
            );
          })()}

          {/* Live freehand draft path while dragging */}
          {draftPath.length >= 2 && (
            <path
              d={draftPath
                .map((p, i) => {
                  const [px, py] = worldToSvg(p.x, p.z);
                  return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
                })
                .join(' ')}
              fill="none"
              stroke={tool === 'attack' ? '#D16C62' : '#E7D3A3'}
              strokeWidth={2.6}
              strokeDasharray="5 3"
              markerEnd={tool === 'attack' ? 'url(#arrRed)' : 'url(#arrGold)'}
            />
          )}

          {/* Crisp Vector Military Unit Markers scaled by width/depth */}
          {battle.units.map((u) => {
            if (u.count <= 0) return null;
            const [sx, sy] = worldToSvg(u.x, u.z);
            const isPlayer = u.side === 'attacker';
            const fill = isPlayer ? attColor : defColor;
            const stroke = u.selected ? '#E7D3A3' : u.isReserve ? '#C9AE70' : '#14171C';
            const iconKind = getUnitIconKind(u.type);
            const w = Math.round(28 * Math.min(1.5, Math.max(0.7, u.width ?? 1)));
            const h = Math.round(22 * Math.min(1.4, Math.max(0.75, u.depth ?? 1)));
            const rotDeg = ((u.facingOffset ?? 0) * 180) / Math.PI;
            return (
              <g key={u.id} transform={`translate(${sx},${sy})`}>
                <g transform={`rotate(${rotDeg})`}>
                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx={2}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={u.selected ? 2.2 : 1.2}
                    strokeDasharray={u.isReserve ? '3 2' : undefined}
                  />
                  {/* Facing chevron */}
                  <line
                    x1={0}
                    y1={isPlayer ? -h / 2 : h / 2}
                    x2={0}
                    y2={isPlayer ? -h / 2 - 4 : h / 2 + 4}
                    stroke={stroke}
                    strokeWidth={1.6}
                  />
                </g>
                <foreignObject x={-9} y={-9} width={18} height={14} style={{ pointerEvents: 'none' }}>
                  <div className="flex items-center justify-center w-full h-full text-[#F0F2F5]">
                    <UnitVectorIcon kind={iconKind} className="w-3.5 h-3.5" />
                  </div>
                </foreignObject>
                <text
                  x={0}
                  y={h / 2 - 2}
                  textAnchor="middle"
                  fill="#F0F2F5"
                  fontSize={7.5}
                  fontWeight={700}
                  style={{ pointerEvents: 'none' }}
                >
                  {Math.round(u.count)}
                </text>
                {u.isReserve && (
                  <text
                    x={0}
                    y={-h / 2 - 6}
                    textAnchor="middle"
                    fill="#C9AE70"
                    fontSize={6.5}
                    fontWeight={700}
                    style={{ pointerEvents: 'none' }}
                  >
                    RES
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="flex items-center justify-between pt-1.5 text-[10px] text-[#86909F]">
          <span>
            {selectedUnit
              ? `${dict.units[selectedUnit.type]} · ${dict.planner.hint}`
              : dict.planner.hintSelect}
          </span>
          <span className="tabular-nums text-[#B6BEC9]">
            {battle.units.filter((u) => u.side === 'attacker' && u.plannedPath?.length).length} /{' '}
            {battle.units.filter((u) => u.side === 'attacker' && u.count > 0).length} {dict.planner.assigned}
          </span>
        </div>
      </div>
    </div>
  );
};
