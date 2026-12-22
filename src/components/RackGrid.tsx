/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Bottle,
  SlotId,
  StorageUnit,
  WINE_STYLES,
  WineStyle,
  normalizeWineStyle,
  getUnitSlotPrefix,
  getBottleMaturity,
  DrinkingWindowMaturityStatus,
} from '../types/cellar';
import { RackCapacityHeader } from './ui/RackCapacityHeader';
import { Plus, LayoutGrid, Grid3x3, SlidersHorizontal } from 'lucide-react';

interface RackGridProps {
  unit: StorageUnit;
  bottles: Bottle[];
  selectedSlotId?: SlotId | null;
  highlightStyle?: WineStyle | 'all';
  highlightWindow?: DrinkingWindowMaturityStatus | 'all';
  highlightVarietal?: string | 'all';
  searchQuery?: string;
  highlightedBottleIds?: Set<string>;
  queuedSlotsMap?: Map<SlotId, { bottle: Omit<Bottle, 'id' | 'addedAt' | 'status'>; queueIndex: number }>;
  onSlotClick: (slotId: SlotId, existingBottle?: Bottle) => void;
  onEmptySlotTapToAdd?: (slotId: SlotId) => void;
  onManageRack?: (unit: StorageUnit) => void;
}

export const RackGrid: React.FC<RackGridProps> = ({
  unit,
  bottles,
  selectedSlotId,
  highlightStyle = 'all',
  highlightWindow = 'all',
  highlightVarietal = 'all',
  searchQuery = '',
  highlightedBottleIds,
  queuedSlotsMap,
  onSlotClick,
  onEmptySlotTapToAdd,
  onManageRack,
}) => {
  const rackPrefix = getUnitSlotPrefix(unit);
  const [densityMode, setDensityMode] = useState<'detail' | 'minimap'>('detail');
  const [inspectedSlotId, setInspectedSlotId] = useState<SlotId | null>(null);

  // Map occupied slots for fast O(1) lookup
  const slotBottleMap = useMemo(() => {
    const map = new Map<SlotId, Bottle>();
    bottles.forEach((b) => {
      if (b.slotId && b.slotId.startsWith(`${rackPrefix}-`) && b.status === 'in-cellar') {
        map.set(b.slotId, b);
      }
    });
    return map;
  }, [bottles, rackPrefix]);

  const rows = Array.from({ length: unit.rows }, (_, i) => i + 1);
  const cols = Array.from({ length: unit.columns }, (_, i) => i + 1);
  const totalSlots = unit.columns * unit.rows;
  const rackOccupiedCount = slotBottleMap.size;
  const occupancyPct = totalSlots > 0 ? Math.round((rackOccupiedCount / totalSlots) * 100) : 0;

  const hasActiveFilter =
    highlightStyle !== 'all' ||
    highlightWindow !== 'all' ||
    highlightVarietal !== 'all' ||
    searchQuery.trim() !== '';
  const hasHighlightedBottles = Boolean(
    highlightedBottleIds &&
      highlightedBottleIds.size > 0 &&
      bottles.some((b) => highlightedBottleIds.has(b.id))
  );

  // Active inspected slot in Minimap mode (defaults to selectedSlotId or first occupied bottle)
  const effectiveInspectedSlotId = useMemo(() => {
    if (inspectedSlotId && inspectedSlotId.startsWith(`${rackPrefix}-`)) {
      return inspectedSlotId;
    }
    if (selectedSlotId && selectedSlotId.startsWith(`${rackPrefix}-`)) {
      return selectedSlotId;
    }
    const firstKey = slotBottleMap.keys().next().value as SlotId | undefined;
    return firstKey || `${rackPrefix}-R01-C01`;
  }, [inspectedSlotId, selectedSlotId, rackPrefix, slotBottleMap]);

  const inspectedBottle = slotBottleMap.get(effectiveInspectedSlotId);
  const inspectedMaturity = inspectedBottle ? getBottleMaturity(inspectedBottle) : null;

  const isFluidDetail = densityMode === 'detail' && unit.columns <= 3;
  const isMinimap = densityMode === 'minimap';

  const gridTemplateColumns = isMinimap
    ? `32px repeat(${unit.columns}, minmax(28px, 1fr))`
    : isFluidDetail
    ? `32px repeat(${unit.columns}, minmax(0, 1fr))`
    : `32px repeat(${unit.columns}, minmax(76px, 1fr))`;

  return (
    <div className="bg-[#FDFCFA] border border-[#E4E1D8] rounded-2xl p-2.5 sm:p-5 transition-all">
      {/* Compact Mobile Bar (< sm) + Full RackCapacityHeader (sm+) */}
      <div className="mb-2.5 sm:mb-3.5">
        <div className="flex sm:hidden flex-col gap-2">
          <div
            className="w-full h-[3px] bg-[#EFECE5] rounded-full overflow-hidden"
            role="progressbar"
            aria-valuenow={occupancyPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${unit.name} capacity`}
          >
            <div
              className="h-full bg-[#6B1D2A] rounded-full transition-all duration-300"
              style={{ width: `${occupancyPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col min-w-0">
              <span className="font-serif text-base font-semibold text-[#1A1917] truncate leading-tight">
                {unit.name}
              </span>
              <span className="text-[11px] font-medium text-[#66625B] tabular-nums">
                {rackOccupiedCount} of {totalSlots} slots filled
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="inline-flex items-center bg-[#EFECE5] p-0.5 rounded-lg border border-[#E4E1D8]">
                <button
                  type="button"
                  onClick={() => setDensityMode('detail')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 ${
                    densityMode === 'detail'
                      ? 'bg-[#FDFCFA] text-[#1A1917] shadow-2xs'
                      : 'text-[#57534E] hover:text-[#1A1917]'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                  <span>Detail</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDensityMode('minimap')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 ${
                    densityMode === 'minimap'
                      ? 'bg-[#FDFCFA] text-[#1A1917] shadow-2xs'
                      : 'text-[#57534E] hover:text-[#1A1917]'
                  }`}
                >
                  <Grid3x3 className="w-3 h-3" />
                  <span>Minimap</span>
                </button>
              </div>

              {onManageRack && (
                <button
                  type="button"
                  onClick={() => onManageRack(unit)}
                  aria-label="Manage Racks"
                  className="min-h-10 min-w-10 rounded-xl border border-[#E4E1D8] bg-[#FDFCFA] text-[#57534E] hover:text-[#1A1917] hover:bg-[#EFECE5] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="hidden sm:flex items-end justify-between gap-3">
          <div className="flex-1 min-w-0">
            <RackCapacityHeader
              rackId={rackPrefix}
              rackName={`${unit.name} (${unit.columns} × ${unit.rows})`}
              occupiedSlots={rackOccupiedCount}
              totalSlots={totalSlots}
              onManageRacks={onManageRack ? () => onManageRack(unit) : undefined}
            />
          </div>
          <div className="inline-flex items-center bg-[#EFECE5] p-1 rounded-xl border border-[#E4E1D8] shrink-0">
            <button
              type="button"
              onClick={() => setDensityMode('detail')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                densityMode === 'detail'
                  ? 'bg-[#FDFCFA] text-[#1A1917] shadow-2xs'
                  : 'text-[#57534E] hover:text-[#1A1917]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Detail</span>
            </button>
            <button
              type="button"
              onClick={() => setDensityMode('minimap')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                densityMode === 'minimap'
                  ? 'bg-[#FDFCFA] text-[#1A1917] shadow-2xs'
                  : 'text-[#57534E] hover:text-[#1A1917]'
              }`}
            >
              <Grid3x3 className="w-3.5 h-3.5" />
              <span>Minimap</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pinned Inspector Bar for Minimap Mode */}
      {isMinimap && (
        <div className="mb-2.5 rounded-xl bg-[#EFECE5] text-[#1A1917] border border-[#E4E1D8] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#66625B]">
              <span>{effectiveInspectedSlotId.replace(`${rackPrefix}-`, '')}</span>
              <span>·</span>
              <span>{inspectedBottle ? 'Selected' : 'Empty slot'}</span>
              {inspectedMaturity?.status === 'peak' && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#EBF3EE] text-[#2B593F] font-sans font-semibold text-[10px]">
                  ★ Peak
                </span>
              )}
            </div>
            {inspectedBottle ? (
              <>
                <p className="text-xs font-bold text-[#1A1917] truncate mt-0.5">
                  {inspectedBottle.vintage === 'NV' ? 'NV' : inspectedBottle.vintage}{' '}
                  {inspectedBottle.producer}
                  {inspectedBottle.wineName ? ` · ${inspectedBottle.wineName}` : ''}
                </p>
                <p className="text-[11px] text-[#57534E] truncate">
                  {inspectedBottle.varietal || inspectedBottle.style}
                </p>
              </>
            ) : (
              <p className="text-xs font-medium text-[#57534E] truncate mt-0.5">
                Available rack slot — select Add to place a bottle
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (inspectedBottle) {
                onSlotClick(effectiveInspectedSlotId, inspectedBottle);
              } else if (onEmptySlotTapToAdd) {
                onEmptySlotTapToAdd(effectiveInspectedSlotId);
              } else {
                onSlotClick(effectiveInspectedSlotId);
              }
            }}
            className="px-3 min-h-9 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-[#FDFCFA] text-xs font-semibold shrink-0 cursor-pointer transition-colors"
          >
            {inspectedBottle ? 'Open' : 'Add'}
          </button>
        </div>
      )}

      {/* Horizontal-Only Grid Container: renders all rows in natural vertical page flow while preserving horizontal scroll and sticky row headers */}
      <div className="relative">
        <div className="overflow-x-auto pb-1.5 pt-0.5">
          <div
            className={isFluidDetail ? 'w-full' : 'w-max min-w-full'}
            style={
              isFluidDetail
                ? undefined
                : isMinimap
                ? { minWidth: `calc(32px + ${unit.columns} * 28px + ${unit.columns} * 4px)` }
                : { minWidth: `calc(32px + ${unit.columns} * 76px + ${unit.columns} * 6px)` }
            }
          >
            <div
              className="grid gap-1 sm:gap-1.5 items-center"
              style={{ gridTemplateColumns }}
            >
              {/* Top-left Sticky Corner */}
              <div
                className="h-6 sticky top-0 left-0 z-30 bg-[#FDFCFA] select-none"
                aria-hidden="true"
              />

              {/* Sticky Column Headers */}
              {cols.map((col) => (
                <div
                  key={`header-col-${col}`}
                  className="h-6 sticky top-0 z-20 flex items-center justify-center bg-[#FDFCFA] select-none"
                >
                  <span className="text-[11px] font-mono font-semibold text-[#66625B] tabular-nums">
                    {isMinimap ? `C${col}` : `Col ${col}`}
                  </span>
                </div>
              ))}

              {/* Dynamic Rows × Columns */}
              {rows.map((row) => {
                const rowStr = row < 10 ? `0${row}` : `${row}`;

                return (
                  <React.Fragment key={`rack-${rackPrefix}-row-${row}`}>
                    {/* Sticky Row Indicator */}
                    <div
                      className={`${
                        isMinimap ? 'h-9' : 'h-[74px] sm:h-[76px]'
                      } sticky left-0 z-20 bg-[#FDFCFA] border-r border-[#E4E1D8] flex items-center justify-center select-none`}
                    >
                      <span className="text-[11px] font-mono font-semibold text-[#66625B] tabular-nums">
                        R{row}
                      </span>
                    </div>

                    {/* Cell Slots */}
                    {cols.map((col) => {
                      const colStr = col < 10 ? `0${col}` : `${col}`;
                      const slotId = `${rackPrefix}-R${rowStr}-C${colStr}`;
                      const bottle = slotBottleMap.get(slotId);
                      const isSelected = isMinimap
                        ? effectiveInspectedSlotId === slotId
                        : selectedSlotId === slotId;

                      // Search / Filter matching
                      let matchesFilter = true;
                      const normalizedStyle = bottle
                        ? normalizeWineStyle(bottle.style)
                        : 'Medium-Bodied Red Wine';

                      if (highlightStyle !== 'all') {
                        matchesFilter =
                          matchesFilter && (bottle ? normalizedStyle === highlightStyle : false);
                      }
                      if (highlightWindow !== 'all') {
                        matchesFilter =
                          matchesFilter &&
                          (bottle ? getBottleMaturity(bottle)?.status === highlightWindow : false);
                      }
                      if (highlightVarietal !== 'all') {
                        matchesFilter =
                          matchesFilter &&
                          (bottle ? (bottle.varietal || 'Blend') === highlightVarietal : false);
                      }
                      if (searchQuery.trim() !== '' && bottle) {
                        const q = searchQuery.toLowerCase();
                        const matchName = (bottle.wineName || '').toLowerCase().includes(q);
                        const matchProd = bottle.producer.toLowerCase().includes(q);
                        const matchVarietal = (bottle.varietal || '').toLowerCase().includes(q);
                        const matchStyle =
                          normalizedStyle.toLowerCase().includes(q) ||
                          (bottle.style || '').toLowerCase().includes(q);
                        const matchVintage = String(bottle.vintage).includes(q);
                        matchesFilter =
                          matchesFilter &&
                          (matchName || matchProd || matchVarietal || matchStyle || matchVintage);
                      }

                      const styleMeta = bottle
                        ? WINE_STYLES[normalizedStyle] || WINE_STYLES['Medium-Bodied Red Wine']
                        : null;
                      const maturity = bottle ? getBottleMaturity(bottle) : null;
                      const isPeak = maturity?.status === 'peak';

                      const isBottleHighlighted = Boolean(
                        bottle && highlightedBottleIds?.has(bottle.id)
                      );

                      // MINIMAP TILE RENDERER
                      if (isMinimap) {
                        const dimmed = hasActiveFilter && (!bottle || !matchesFilter);
                        if (bottle) {
                          return (
                            <button
                              key={slotId}
                              type="button"
                              onClick={() => setInspectedSlotId(slotId)}
                              title={`${bottle.vintage} ${bottle.producer} (${slotId})`}
                              aria-label={`${bottle.vintage === 'NV' ? 'NV' : bottle.vintage} ${bottle.producer}, Row ${row} Column ${col}${isPeak ? ', Peak drinking window' : ''}`}
                              className={`h-9 w-full rounded-md border flex items-center justify-center relative transition-all cursor-pointer ${
                                isBottleHighlighted
                                  ? 'border-[#6B1D2A] bg-[#F7ECEE] ring-2 ring-[#6B1D2A]/30 opacity-100 z-10'
                                  : `bg-[#FDFCFA] border-[#E4E1D8] hover:border-[#B8B2A6] ${
                                      isSelected
                                        ? 'ring-2 ring-[#1A1917] ring-offset-1 z-10 scale-[1.04]'
                                        : ''
                                    } ${
                                      hasHighlightedBottles
                                        ? 'opacity-30'
                                        : dimmed
                                        ? 'opacity-20 grayscale'
                                        : 'opacity-100'
                                    }`
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: styleMeta?.dotColor || '#6B1D2A' }}
                              />
                              {isPeak && (
                                <span
                                  className="absolute top-0.5 right-0.5 text-[8px] leading-none font-bold text-[#2B593F]"
                                  aria-label="Peak Drinking Window"
                                >
                                  ★
                                </span>
                              )}
                            </button>
                          );
                        }

                        return (
                          <button
                            key={slotId}
                            type="button"
                            onClick={() => setInspectedSlotId(slotId)}
                            title={`Empty slot ${slotId}`}
                            aria-label={`Empty slot Row ${row} Column ${col}`}
                            className={`h-9 w-full rounded-md border border-transparent bg-[#EFECE5] hover:bg-[#EAE6DC] hover:border-[#D1CCC0] transition-all cursor-pointer ${
                              isSelected ? 'ring-2 ring-[#1A1917] ring-offset-1 z-10' : ''
                            } ${hasActiveFilter ? 'opacity-25' : ''}`}
                          />
                        );
                      }

                      // DETAIL MODE: OCCUPIED CELL
                      if (bottle) {
                        const fullTitle = `${
                          bottle.vintage === 'NV' ? 'NV' : bottle.vintage
                        } ${bottle.producer}${bottle.wineName ? ` · ${bottle.wineName}` : ''}${
                          bottle.varietal ? ` [${bottle.varietal}]` : ''
                        } (${bottle.style}) — Slot ${slotId}`;

                        return (
                          <button
                            key={slotId}
                            type="button"
                            onClick={() => onSlotClick(slotId, bottle)}
                            title={fullTitle}
                            className={`flex flex-col justify-between pl-2.5 pr-1.5 py-1.5 rounded-xl border text-left transition-all duration-150 h-[74px] sm:h-[76px] w-full overflow-hidden relative group cursor-pointer ${
                              isBottleHighlighted
                                ? 'border-[#6B1D2A] bg-[#F7ECEE] ring-2 ring-[#6B1D2A]/30 opacity-100 z-10'
                                : isSelected
                                ? 'ring-2 ring-[#1A1917] bg-[#FDFCFA] border-[#1A1917] z-10'
                                : hasHighlightedBottles
                                ? 'bg-[#FDFCFA] border-[#E4E1D8] opacity-30 hover:opacity-100'
                                : matchesFilter
                                ? 'bg-[#FDFCFA] border-[#E4E1D8] hover:border-[#B8B2A6] hover:bg-[#FAF8F4]'
                                : 'bg-[#F5F4F0] border-[#E4E1D8] opacity-25 grayscale hover:opacity-100'
                            }`}
                          >
                            {/* 3px Left Wine-Style Capsule Edge */}
                            <span
                              className="absolute top-1.5 bottom-1.5 left-1 w-[3px] rounded-full"
                              style={{ backgroundColor: styleMeta?.dotColor || '#6B1D2A' }}
                              aria-hidden="true"
                            />

                            {/* Row 1: Vintage + Varietal + Peak Indicator */}
                            <div className="flex items-center justify-between gap-1 w-full min-w-0">
                              <div className="flex items-center gap-1 min-w-0">
                                <span className="text-[11px] font-mono font-bold text-[#1A1917] shrink-0 leading-none tabular-nums">
                                  {bottle.vintage === 'NV' ? 'NV' : bottle.vintage}
                                </span>
                                <span className="text-[10px] font-medium text-[#66625B] truncate leading-none">
                                  {bottle.varietal || 'Blend'}
                                </span>
                              </div>
                              {isPeak && (
                                <span
                                  className="inline-flex items-center justify-center px-1 py-0.5 rounded bg-[#EBF3EE] text-[#2B593F] text-[9px] font-bold leading-none shrink-0"
                                  title="Peak Drinking Window"
                                  aria-label="Peak drinking window"
                                >
                                  ★
                                </span>
                              )}
                            </div>

                            {/* Row 2: Producer Name (12px bold, up to 2 lines) */}
                            <div className="w-full min-w-0">
                              <p className="font-bold text-[#1A1917] text-xs leading-tight line-clamp-2">
                                {bottle.producer}
                              </p>
                            </div>

                            {/* Row 3: Wine Name / Style */}
                            <div className="w-full min-w-0">
                              <p className="text-[10px] text-[#57534E] truncate leading-none">
                                {bottle.wineName || bottle.style}
                              </p>
                            </div>
                          </button>
                        );
                      }

                      // Queued Bottle Placement State
                      const queuedInfo = queuedSlotsMap?.get(slotId);
                      if (queuedInfo) {
                        const qBottle = queuedInfo.bottle;
                        const qIndex = queuedInfo.queueIndex;

                        return (
                          <button
                            key={slotId}
                            type="button"
                            onClick={() => onSlotClick(slotId)}
                            title={`Queued bottle #${qIndex}: ${qBottle.producer}${
                              qBottle.wineName ? ` · ${qBottle.wineName}` : ''
                            } (${slotId}). Tap to remove (undo).`}
                            className="flex flex-col justify-between p-1.5 rounded-xl border border-[#6B1D2A] ring-2 ring-[#6B1D2A]/35 bg-[#F7ECEE] text-left transition-all duration-150 h-[74px] sm:h-[76px] w-full overflow-hidden relative group cursor-pointer animate-in fade-in"
                          >
                            <div className="flex items-center justify-between gap-1 w-full min-w-0">
                              <span className="text-[10px] font-mono font-bold text-[#6B1D2A] bg-[#FDFCFA] border border-[#6B1D2A]/30 rounded px-1 leading-none shrink-0">
                                #{qIndex}
                              </span>
                              <span className="text-[9px] font-mono text-[#6B1D2A] font-bold group-hover:underline shrink-0">
                                Undo
                              </span>
                            </div>

                            <div className="w-full min-w-0">
                              <p className="font-bold text-[#1A1917] text-xs leading-tight line-clamp-2">
                                {qBottle.producer}
                              </p>
                            </div>

                            <div className="w-full min-w-0">
                              <p className="text-[10px] text-[#57534E] truncate leading-none">
                                {qBottle.wineName || qBottle.style}
                              </p>
                            </div>
                          </button>
                        );
                      }

                      // Empty Slot State: Quiet Recessed Limestone Cubby
                      return (
                        <button
                          key={slotId}
                          type="button"
                          onClick={() => {
                            if (onEmptySlotTapToAdd) onEmptySlotTapToAdd(slotId);
                            else onSlotClick(slotId);
                          }}
                          title={`Slot ${slotId} is empty. Tap to add a bottle.`}
                          aria-label={`Empty slot ${slotId}, Row ${row} Column ${col}. Tap to add a bottle.`}
                          className={`h-[74px] sm:h-[76px] rounded-xl border flex items-center justify-center p-1.5 transition-all duration-150 w-full overflow-hidden cursor-pointer group focus-visible:outline-none ${
                            isSelected
                              ? 'bg-[#EAE6DC] border-[#1A1917] ring-2 ring-[#1A1917]'
                              : 'bg-[#EFECE5] border-transparent hover:bg-[#EAE6DC] hover:border-[#D1CCC0] focus-visible:bg-[#EAE6DC] focus-visible:border-[#6B1D2A]'
                          }`}
                        >
                          <span
                            className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-medium text-[#66625B] transition-opacity ${
                              isSelected
                                ? 'opacity-100'
                                : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                            }`}
                          >
                            <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>
                              R{row} C{col}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>

        {/* Subtle right-edge scroll fade on wide racks */}
        {!isFluidDetail && ((isMinimap && unit.columns >= 8) || (!isMinimap && unit.columns >= 5)) && (
          <div
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-4 bg-gradient-to-l from-[#FDFCFA]/90 to-transparent z-30"
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
};
