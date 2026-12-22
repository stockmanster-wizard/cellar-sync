/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Bottle,
  WineStyle,
  WINE_STYLES,
  normalizeWineStyle,
  getBottleMaturity,
  DrinkingWindowMaturityStatus,
  StorageUnit,
  isSlotInUnit,
} from '../types/cellar';
import { Search, Plus, ArrowUpDown, RotateCcw } from 'lucide-react';
import { WineLabelBadge } from './WineLabelBadge';
import { CellarHeaderShell } from './cellar/CellarHeaderShell';
import { StorageSegmentedTabs } from './cellar/StorageSegmentedTabs';
import {
  VarietalBadge,
  FilterTrack,
  FilterDropdownPill,
  DrinkMeStatusBadge,
  SlotCoordinatesLabel,
} from './ui/WineCellarDesignSystem';

interface InventoryViewProps {
  bottles: Bottle[];
  storageUnits?: StorageUnit[];
  onSelectBottle: (bottle: Bottle) => void;
  onQuickConsume: (bottle: Bottle) => void;
  onOpenAddBottle: () => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  bottles,
  storageUnits = [],
  onSelectBottle,
  onQuickConsume,
  onOpenAddBottle,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStyle, setSelectedStyle] = useState<string>('all');
  const [selectedVarietal, setSelectedVarietal] = useState<string>('all');
  const [selectedZone, setSelectedZone] = useState<string>('all');
  const [selectedMaturity, setSelectedMaturity] = useState<'all' | DrinkingWindowMaturityStatus>('all');
  const [sortBy, setSortBy] = useState<'slot' | 'vintage-desc' | 'vintage-asc' | 'producer'>('slot');

  const activeBottles = useMemo(() => {
    return bottles.filter((b) => b.status === 'in-cellar' || b.status === 'staging');
  }, [bottles]);

  // Dynamically compute styles that exist in the active cellar inventory (Wine Folly 9 styles)
  const inventoryStyles = useMemo(() => {
    const styleCountMap = new Map<WineStyle, number>();
    activeBottles.forEach((b) => {
      const normalized = normalizeWineStyle(b.style);
      styleCountMap.set(normalized, (styleCountMap.get(normalized) || 0) + 1);
    });

    return Array.from(styleCountMap.entries()).map(([style, count]) => {
      const meta = WINE_STYLES[style] || WINE_STYLES['Medium-Bodied Red Wine'];
      return {
        style,
        count,
        label: meta.label,
        shortLabel: meta.shortLabel,
        dotColor: meta.dotColor,
        sublabel: meta.sublabel,
      };
    });
  }, [activeBottles]);

  // Dynamically compute varietals that exist in the active cellar inventory
  const inventoryVarietals = useMemo(() => {
    const varietalMap = new Map<string, number>();
    activeBottles.forEach((b) => {
      const v = b.varietal || 'Blend';
      varietalMap.set(v, (varietalMap.get(v) || 0) + 1);
    });

    return Array.from(varietalMap.entries())
      .map(([varietal, count]) => ({ varietal, count }))
      .sort((a, b) => b.count - a.count || a.varietal.localeCompare(b.varietal));
  }, [activeBottles]);

  // Compute maturity counts across active cellar bottles
  const maturityCounts = useMemo(() => {
    const counts = { peak: 0, young: 0, 'past-peak': 0 };
    activeBottles.forEach((b) => {
      const mat = getBottleMaturity(b);
      if (mat) {
        counts[mat.status] += 1;
      }
    });
    return counts;
  }, [activeBottles]);

  // Options for the 3 unified FilterDropdownPill components
  const windowOptions = useMemo(() => {
    const opts = [
      { value: 'all', label: 'All', count: activeBottles.length },
      { value: 'peak', label: 'Drink Me!', count: maturityCounts.peak },
      { value: 'young', label: 'Hold / Young', count: maturityCounts.young },
    ];
    if (maturityCounts['past-peak'] > 0) {
      opts.push({ value: 'past-peak', label: 'Past Peak', count: maturityCounts['past-peak'] });
    }
    return opts;
  }, [activeBottles.length, maturityCounts]);

  const wineFollyStyles = useMemo(() => {
    return [
      { value: 'all', label: 'All', count: activeBottles.length },
      ...inventoryStyles.map((s) => ({
        value: s.style,
        label: s.shortLabel || s.label,
        count: s.count,
        dotColor: s.dotColor,
      })),
    ];
  }, [activeBottles.length, inventoryStyles]);

  const uniqueVarietalsInCellar = useMemo(() => {
    return [
      { value: 'all', label: 'All', count: activeBottles.length },
      ...inventoryVarietals.map((iv) => ({
        value: iv.varietal,
        label: iv.varietal,
        count: iv.count,
      })),
    ];
  }, [activeBottles.length, inventoryVarietals]);

  const windowCount = selectedMaturity === 'all' ? activeBottles.length : maturityCounts[selectedMaturity] || 0;
  const styleCount =
    selectedStyle === 'all'
      ? activeBottles.length
      : inventoryStyles.find((s) => s.style === selectedStyle)?.count || 0;
  const varietalCount =
    selectedVarietal === 'all'
      ? activeBottles.length
      : inventoryVarietals.find((v) => v.varietal === selectedVarietal)?.count || 0;

  // If filtered style is removed from inventory, auto reset to 'all'
  useEffect(() => {
    if (selectedStyle !== 'all' && !inventoryStyles.some((s) => s.style === selectedStyle)) {
      setSelectedStyle('all');
    }
  }, [inventoryStyles, selectedStyle]);

  // If filtered varietal is removed from inventory, auto reset to 'all'
  useEffect(() => {
    if (selectedVarietal !== 'all' && !inventoryVarietals.some((v) => v.varietal === selectedVarietal)) {
      setSelectedVarietal('all');
    }
  }, [inventoryVarietals, selectedVarietal]);

  const filteredBottles = useMemo(() => {
    let result = [...activeBottles];

    // Style filter (using normalized Wine Folly style)
    if (selectedStyle !== 'all') {
      result = result.filter((b) => normalizeWineStyle(b.style) === selectedStyle);
    }

    // Varietal filter
    if (selectedVarietal !== 'all') {
      result = result.filter((b) => (b.varietal || 'Blend') === selectedVarietal);
    }

    // Maturity filter
    if (selectedMaturity !== 'all') {
      result = result.filter((b) => getBottleMaturity(b)?.status === selectedMaturity);
    }

    // Zone filter
    if (selectedZone !== 'all') {
      if (selectedZone === 'staging') {
        result = result.filter((b) => b.status === 'staging' || b.slotId?.startsWith('S-'));
      } else if (storageUnits && storageUnits.length > 0) {
        const matchedUnit = storageUnits.find((u) => u.id === selectedZone);
        if (matchedUnit) {
          result = result.filter((b) => isSlotInUnit(b.slotId, matchedUnit));
        } else if (selectedZone === 'A') {
          result = result.filter((b) => b.slotId?.startsWith('A-'));
        } else if (selectedZone === 'B') {
          result = result.filter((b) => b.slotId?.startsWith('B-'));
        }
      } else if (selectedZone === 'A') {
        result = result.filter((b) => b.slotId?.startsWith('A-'));
      } else if (selectedZone === 'B') {
        result = result.filter((b) => b.slotId?.startsWith('B-'));
      }
    }

    // Search query
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      result = result.filter((b) => {
        const prod = b.producer.toLowerCase();
        const name = (b.wineName || '').toLowerCase();
        const varietalStr = (b.varietal || '').toLowerCase();
        const reg = b.region.toLowerCase();
        const cnt = b.country.toLowerCase();
        const sty = b.style.toLowerCase();
        const vin = String(b.vintage);
        const slot = (b.slotId || '').toLowerCase();
        const cNotes = (b.cellarNotes || '').toLowerCase();
        return (
          prod.includes(q) ||
          name.includes(q) ||
          varietalStr.includes(q) ||
          reg.includes(q) ||
          cnt.includes(q) ||
          sty.includes(q) ||
          vin.includes(q) ||
          slot.includes(q) ||
          cNotes.includes(q)
        );
      });
    }

    // Sorting
    result.sort((a, b) => {
      if (sortBy === 'slot') {
        const slotA = a.slotId || 'ZZZ';
        const slotB = b.slotId || 'ZZZ';
        return slotA.localeCompare(slotB);
      }
      if (sortBy === 'vintage-desc') {
        const vA = a.vintage === 'NV' ? 0 : Number(a.vintage);
        const vB = b.vintage === 'NV' ? 0 : Number(b.vintage);
        return vB - vA;
      }
      if (sortBy === 'vintage-asc') {
        const vA = a.vintage === 'NV' ? 9999 : Number(a.vintage);
        const vB = b.vintage === 'NV' ? 9999 : Number(b.vintage);
        return vA - vB;
      }
      if (sortBy === 'producer') {
        return a.producer.localeCompare(b.producer);
      }
      return 0;
    });

    return result;
  }, [activeBottles, selectedStyle, selectedVarietal, selectedMaturity, selectedZone, searchQuery, sortBy]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedStyle !== 'all' ||
    selectedVarietal !== 'all' ||
    selectedZone !== 'all' ||
    selectedMaturity !== 'all' ||
    sortBy !== 'slot';

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedStyle('all');
    setSelectedVarietal('all');
    setSelectedZone('all');
    setSelectedMaturity('all');
    setSortBy('slot');
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* 3-Tier Standardized Inventory Header */}
      <CellarHeaderShell
        searchInput={
          <div className="relative w-full">
            <Search className="w-4 h-4 text-[#57534E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search wine, producer, varietal, region..."
              aria-label="Filter inventory"
              className="w-full pl-9 pr-8 py-2 text-base sm:text-sm bg-[#FDFCFA] border border-[#E4E1D8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6B1D2A] text-[#1A1917] placeholder:text-[#57534E] font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#57534E] hover:text-[#1A1917] text-xs font-mono rounded-md cursor-pointer"
                title="Clear search"
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>
        }
        storageTabs={
          <StorageSegmentedTabs
            storageUnits={storageUnits}
            bottles={bottles}
            selectedId={selectedZone}
            onSelect={(id) => setSelectedZone(id)}
            showCapacity={false}
          />
        }
        filterRibbon={
          <FilterTrack>
            <FilterDropdownPill
              label="Window"
              value={selectedMaturity}
              count={windowCount}
              options={windowOptions}
              onSelect={(val) => setSelectedMaturity(val as 'all' | DrinkingWindowMaturityStatus)}
            />
            <FilterDropdownPill
              label="Style"
              value={selectedStyle}
              count={styleCount}
              options={wineFollyStyles}
              onSelect={(val) => setSelectedStyle(val)}
            />
            <FilterDropdownPill
              label="Varietal"
              value={selectedVarietal}
              count={varietalCount}
              options={uniqueVarietalsInCellar}
              onSelect={(val) => setSelectedVarietal(val)}
            />
          </FilterTrack>
        }
      />

      {/* Ledger Toolbar: Count, Sort Control & Clear Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="text-xs text-[#57534E] font-medium tabular-nums">
          Showing <span className="font-semibold text-[#1A1917]">{filteredBottles.length}</span>{' '}
          {filteredBottles.length === 1 ? 'bottle' : 'bottles'}
        </div>

        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 min-h-9 rounded-xl text-xs font-semibold text-[#6B1D2A] hover:text-[#521520] hover:bg-[#F7ECEE] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear filters</span>
            </button>
          )}

          <div className="relative inline-flex items-center">
            <ArrowUpDown
              className="w-3.5 h-3.5 text-[#57534E] absolute left-2.5 pointer-events-none"
              aria-hidden="true"
            />
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'slot' | 'vintage-desc' | 'vintage-asc' | 'producer')
              }
              aria-label="Sort inventory"
              className="min-h-9 pl-8 pr-7 py-1.5 text-xs font-medium bg-[#FDFCFA] border border-[#E4E1D8] rounded-xl text-[#1A1917] focus:outline-none focus:ring-2 focus:ring-[#6B1D2A] cursor-pointer"
            >
              <option value="slot">Slot</option>
              <option value="vintage-desc">Newest vintage</option>
              <option value="vintage-asc">Oldest vintage</option>
              <option value="producer">Producer A–Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* Bottles Inventory Ledger */}
      {filteredBottles.length === 0 ? (
        <div className="bg-[#FDFCFA] rounded-2xl border border-[#E4E1D8] p-6 sm:p-8">
          <h3 className="font-serif text-lg font-semibold text-[#1A1917]">
            {hasActiveFilters ? 'No bottles match your filters' : 'Your cellar inventory is empty'}
          </h3>
          <p className="text-xs sm:text-sm text-[#57534E] mt-1.5 max-w-md leading-relaxed">
            {hasActiveFilters
              ? 'Clear the search query or reset your active filters to view the rest of your cellar.'
              : 'Scan a wine label or enter a bottle to begin tracking your collection.'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5 mt-4">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-4 min-h-11 text-xs font-semibold text-[#1A1917] bg-[#F5F4F0] hover:bg-[#EAE7DF] border border-[#E4E1D8] rounded-xl transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#57534E]" />
                <span>Clear filters</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAddBottle}
              className="inline-flex items-center gap-1.5 px-4 min-h-11 text-xs font-semibold text-[#FDFCFA] bg-[#6B1D2A] hover:bg-[#521520] rounded-xl transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#FDFCFA]" />
              <span>Add Bottle</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[#FDFCFA] border border-[#E4E1D8] rounded-2xl divide-y divide-[#E4E1D8] overflow-hidden">
          {filteredBottles.map((bottle) => {
            const maturity = getBottleMaturity(bottle);
            const vintageDisplay = bottle.vintage === 'NV' ? 'NV' : String(bottle.vintage);

            return (
              <div
                key={bottle.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectBottle(bottle)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectBottle(bottle);
                  }
                }}
                aria-label={`Inspect ${vintageDisplay} ${bottle.producer}${bottle.wineName ? ` ${bottle.wineName}` : ''}`}
                className="px-3.5 py-3 sm:px-4 sm:py-3 flex items-center justify-between gap-3 hover:bg-[#F5F4F0]/80 focus-visible:outline-none focus-visible:bg-[#F5F4F0] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#6B1D2A] transition-colors cursor-pointer group"
              >
                {/* Left: Thumbnail & Ledger Metadata */}
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <WineLabelBadge bottle={bottle} size="sm" />

                  <div className="flex-1 min-w-0">
                    {/* Row 1: Vintage + Producer + Wine Name */}
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="text-xs font-mono font-semibold text-[#57534E] shrink-0 tabular-nums">
                        {vintageDisplay}
                      </span>
                      <h4 className="font-serif text-sm sm:text-[15px] font-semibold text-[#1A1917] truncate leading-snug">
                        {bottle.producer}
                      </h4>
                      {bottle.wineName && (
                        <span className="hidden sm:inline text-xs text-[#57534E] truncate">
                          · {bottle.wineName}
                        </span>
                      )}
                    </div>

                    {bottle.wineName && (
                      <p className="sm:hidden text-xs text-[#57534E] truncate mt-0.5">
                        {bottle.wineName}
                      </p>
                    )}

                    {/* Row 2: Varietal, Slot Coordinates & Drinking Window */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                      <VarietalBadge
                        varietal={bottle.varietal || 'Blend'}
                        styleKey={bottle.style}
                      />
                      <SlotCoordinatesLabel
                        slotId={bottle.slotId}
                        storageUnits={storageUnits}
                        className="!text-[#66625B]"
                      />
                      {bottle.drinkingWindow && (
                        <span className="text-xs text-[#57534E] tabular-nums">
                          {bottle.drinkingWindow.replace(/\s*[-–]\s*/, ' – ')}
                        </span>
                      )}
                      {maturity && (
                        <DrinkMeStatusBadge
                          isDrinkWindow={maturity.status === 'peak'}
                          label={maturity.label}
                          badgeClass={maturity.badgeClass}
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Compact Uncork Action */}
                <div className="shrink-0 flex items-center">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickConsume(bottle);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.stopPropagation();
                      }
                    }}
                    title="Uncork & log consumption"
                    aria-label={`Uncork ${bottle.producer}`}
                    className="min-h-10 sm:min-h-9 px-3 rounded-xl border border-[#E4E1D8] bg-[#FDFCFA] text-[#1A1917] hover:bg-[#6B1D2A] hover:border-[#6B1D2A] hover:text-[#FDFCFA] text-xs font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    Uncork
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

