/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState, useEffect } from 'react';
import {
  Bottle,
  StorageUnit,
  WineStyle,
  WINE_STYLES,
  getBottleConsumption,
  formatSlotLabel,
  getBottleMaturity,
  getMatchingCellarStock,
  buildBuyMoreSearchUrl,
  normalizeWineStyle,
} from '../types/cellar';
import {
  Wine,
  RotateCcw,
  ExternalLink,
  Search,
  ArrowRight,
  X,
} from 'lucide-react';
import { WineLabelBadge } from './WineLabelBadge';
import { HalfStarRating } from './HalfStarRating';
import { CellarHeaderShell } from './cellar/CellarHeaderShell';
import {
  VarietalBadge,
  DrinkMeStatusBadge,
  FilterTrack,
  FilterDropdownPill,
} from './ui/WineCellarDesignSystem';

interface HistoryViewProps {
  consumedBottles: Bottle[];
  activeBottles: Bottle[];
  storageUnits?: StorageUnit[];
  onRestoreBottle: (bottleId: string) => void;
  onSelectBottle: (bottle: Bottle) => void;
  onInspectActiveBottle: (bottle: Bottle) => void;
  onOpenAddBottle: () => void;
}

function normalizeCuveeKey(bottle: Pick<Bottle, 'producer' | 'wineName'>): string {
  const producer = bottle.producer.toLowerCase().trim().replace(/\s+/g, ' ');
  const wineName = (bottle.wineName || '').toLowerCase().trim().replace(/\s+/g, ' ');
  return `${producer}::${wineName}`;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  consumedBottles,
  activeBottles,
  storageUnits,
  onRestoreBottle,
  onSelectBottle,
  onInspectActiveBottle,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStyle, setSelectedStyle] = useState<string>('all');
  const [selectedRating, setSelectedRating] = useState<'all' | '5' | '4+' | 'unrated'>('all');
  const [onlyDepleted, setOnlyDepleted] = useState(false);
  const [onlyLowStockFavorites, setOnlyLowStockFavorites] = useState(false);

  // Sort by consumption date descending (most recent first)
  const sortedConsumed = useMemo(() => {
    return [...consumedBottles].sort((a, b) => {
      const dateA = getBottleConsumption(a)?.date || a.consumedAt;
      const dateB = getBottleConsumption(b)?.date || b.consumedAt;
      const timeA = dateA ? new Date(dateA).getTime() : 0;
      const timeB = dateB ? new Date(dateB).getTime() : 0;
      return timeB - timeA;
    });
  }, [consumedBottles]);

  // =========================================================================
  // HEADER FILTER OPTIONS (Style, Rating, Depleted in Cellar)
  // =========================================================================

  const consumedStyles = useMemo(() => {
    const styleCountMap = new Map<WineStyle, number>();
    sortedConsumed.forEach((b) => {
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
      };
    });
  }, [sortedConsumed]);

  useEffect(() => {
    if (selectedStyle !== 'all' && !consumedStyles.some((s) => s.style === selectedStyle)) {
      setSelectedStyle('all');
    }
  }, [consumedStyles, selectedStyle]);

  const styleOptions = useMemo(() => {
    return [
      { value: 'all', label: 'All', count: sortedConsumed.length },
      ...consumedStyles.map((s) => ({
        value: s.style,
        label: s.shortLabel || s.label,
        count: s.count,
        dotColor: s.dotColor,
      })),
    ];
  }, [sortedConsumed.length, consumedStyles]);

  const ratingCounts = useMemo(() => {
    let fiveStar = 0;
    let fourPlus = 0;
    let unrated = 0;
    sortedConsumed.forEach((b) => {
      const r = getBottleConsumption(b)?.rating ?? null;
      if (r === null || r <= 0) {
        unrated += 1;
      } else {
        if (r === 5) fiveStar += 1;
        if (r >= 4) fourPlus += 1;
      }
    });
    return { fiveStar, fourPlus, unrated };
  }, [sortedConsumed]);

  const ratingOptions = useMemo(() => {
    return [
      { value: 'all', label: 'All', count: sortedConsumed.length },
      { value: '5', label: '5 Stars', count: ratingCounts.fiveStar },
      { value: '4+', label: '4+ Stars', count: ratingCounts.fourPlus },
      { value: 'unrated', label: 'Unrated', count: ratingCounts.unrated },
    ];
  }, [sortedConsumed.length, ratingCounts]);

  const depletedCount = useMemo(() => {
    return sortedConsumed.filter((b) => getMatchingCellarStock(b, activeBottles).length === 0).length;
  }, [sortedConsumed, activeBottles]);

  const styleCount =
    selectedStyle === 'all'
      ? sortedConsumed.length
      : consumedStyles.find((s) => s.style === selectedStyle)?.count || 0;

  const ratingCount =
    selectedRating === 'all'
      ? sortedConsumed.length
      : selectedRating === '5'
      ? ratingCounts.fiveStar
      : selectedRating === '4+'
      ? ratingCounts.fourPlus
      : ratingCounts.unrated;

  // =========================================================================
  // ACCURATE TASTING LOG SUMMARY & VERIFIED ACTIONABLE NUDGES
  // =========================================================================

  const averageRating = useMemo(() => {
    let sum = 0;
    let count = 0;
    sortedConsumed.forEach((b) => {
      const r = getBottleConsumption(b)?.rating ?? null;
      if (typeof r === 'number' && r > 0) {
        sum += r;
        count += 1;
      }
    });
    return count > 0 ? sum / count : null;
  }, [sortedConsumed]);

  // 1. WORTH REVISITING (Strict: rating >= 4.0, >= 45 days since last uncorked, AND >= 1 active bottle in drinking window 'peak')
  const revisitCandidates = useMemo(() => {
    if (sortedConsumed.length === 0) return [];

    const nowMs = Date.now();
    const cuveeMap = new Map<
      string,
      {
        consumedBottle: Bottle;
        rating: number;
        latestTimeMs: number;
        stock: Bottle[];
      }
    >();

    // sortedConsumed is ordered most-recent-first, so first occurrence per cuvée holds the most recent consumption date
    for (const b of sortedConsumed) {
      const key = normalizeCuveeKey(b);
      const evalData = getBottleConsumption(b);
      const rating = evalData?.rating ?? 0;
      const rawDate = evalData?.date || b.consumedAt;
      const timeMs = rawDate ? new Date(rawDate).getTime() : Number.NaN;

      const existing = cuveeMap.get(key);
      if (existing) {
        if (rating > existing.rating) {
          existing.rating = rating;
          existing.consumedBottle = b;
        }
        continue;
      }

      if (Number.isNaN(timeMs)) continue;

      const matchingStock = getMatchingCellarStock(b, activeBottles);
      const readyStock = matchingStock.filter(
        (active) => getBottleMaturity(active)?.status === 'peak'
      );

      cuveeMap.set(key, {
        consumedBottle: b,
        rating,
        latestTimeMs: timeMs,
        stock: readyStock,
      });
    }

    const qualifying = Array.from(cuveeMap.values()).filter((item) => {
      const daysSince = (nowMs - item.latestTimeMs) / 86400000;
      return item.rating >= 4.0 && daysSince >= 45 && item.stock.length > 0;
    });

    // Oldest uncorked first, then highest rating
    qualifying.sort(
      (a, b) => a.latestTimeMs - b.latestTimeMs || b.rating - a.rating
    );

    return qualifying;
  }, [sortedConsumed, activeBottles]);

  const topRevisitPick = revisitCandidates.length > 0 ? revisitCandidates[0] : null;

  // 2. FAVORITES RUNNING LOW (Strict: rating >= 4.0, deduplicated by normalized producer + wineName, AND exactMatches.length <= 1)
  const lowStockFavorites = useMemo(() => {
    if (sortedConsumed.length === 0) return [];

    const deduped = new Map<
      string,
      {
        key: string;
        consumedBottle: Bottle;
        rating: number;
        exactMatches: Bottle[];
      }
    >();

    for (const targetBottle of sortedConsumed) {
      const evalData = getBottleConsumption(targetBottle);
      const rating = evalData?.rating ?? 0;
      if (rating < 4.0) continue;

      const key = normalizeCuveeKey(targetBottle);
      const existing = deduped.get(key);
      if (existing) {
        if (rating > existing.rating) {
          existing.rating = rating;
          existing.consumedBottle = targetBottle;
        }
        continue;
      }

      const exactMatches = activeBottles.filter(
        (active) =>
          active.status !== 'consumed' && normalizeCuveeKey(active) === key
      );

      if (exactMatches.length <= 1) {
        deduped.set(key, {
          key,
          consumedBottle: targetBottle,
          rating,
          exactMatches,
        });
      }
    }

    const list = Array.from(deduped.values());
    list.sort(
      (a, b) =>
        b.rating - a.rating || a.exactMatches.length - b.exactMatches.length
    );
    return list;
  }, [sortedConsumed, activeBottles]);

  const lowStockFavoriteKeys = useMemo(() => {
    return new Set(lowStockFavorites.map((item) => item.key));
  }, [lowStockFavorites]);

  useEffect(() => {
    if (onlyLowStockFavorites && lowStockFavorites.length === 0) {
      setOnlyLowStockFavorites(false);
    }
  }, [onlyLowStockFavorites, lowStockFavorites.length]);

  // Filtered archive list driven by CellarHeaderShell controls + Low-Stock Favorites nudge
  const visibleConsumed = useMemo(() => {
    let result = [...sortedConsumed];

    // Favorites running low filter
    if (onlyLowStockFavorites) {
      result = result.filter((b) => {
        const rating = getBottleConsumption(b)?.rating ?? 0;
        return rating >= 4.0 && lowStockFavoriteKeys.has(normalizeCuveeKey(b));
      });
    }

    // Style filter
    if (selectedStyle !== 'all') {
      result = result.filter((b) => normalizeWineStyle(b.style) === selectedStyle);
    }

    // Rating filter
    if (selectedRating !== 'all') {
      result = result.filter((b) => {
        const r = getBottleConsumption(b)?.rating ?? null;
        if (selectedRating === '5') return r === 5;
        if (selectedRating === '4+') return r !== null && r >= 4;
        if (selectedRating === 'unrated') return r === null || r <= 0;
        return true;
      });
    }

    // Depleted in cellar filter
    if (onlyDepleted) {
      result = result.filter((b) => getMatchingCellarStock(b, activeBottles).length === 0);
    }

    // Search query
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      result = result.filter((b) => {
        const evalData = getBottleConsumption(b);
        const prod = b.producer.toLowerCase();
        const name = (b.wineName || '').toLowerCase();
        const varietalStr = (b.varietal || '').toLowerCase();
        const tNotes = (evalData?.tastingNotes || b.tastingNotes || '').toLowerCase();
        const cNotes = (b.cellarNotes || '').toLowerCase();
        const reg = b.region.toLowerCase();
        const cnt = b.country.toLowerCase();
        const vin = String(b.vintage).toLowerCase();
        return (
          prod.includes(q) ||
          name.includes(q) ||
          varietalStr.includes(q) ||
          tNotes.includes(q) ||
          cNotes.includes(q) ||
          reg.includes(q) ||
          cnt.includes(q) ||
          vin.includes(q)
        );
      });
    }

    return result;
  }, [
    sortedConsumed,
    onlyLowStockFavorites,
    lowStockFavoriteKeys,
    selectedStyle,
    selectedRating,
    onlyDepleted,
    searchQuery,
    activeBottles,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedStyle !== 'all' ||
    selectedRating !== 'all' ||
    onlyDepleted ||
    onlyLowStockFavorites;

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Top Header & Search Shell Parity */}
      <CellarHeaderShell
        searchInput={
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search consumed wines, producers, varietals, tasting notes..."
              className="w-full pl-9 pr-8 py-1.5 sm:py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900 text-slate-900 placeholder:text-slate-400 font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 text-xs font-mono rounded-md cursor-pointer"
                title="Clear search"
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>
        }
        filterRibbon={
          <FilterTrack>
            <FilterDropdownPill
              label="Style"
              value={selectedStyle}
              count={styleCount}
              options={styleOptions}
              onSelect={(val) => setSelectedStyle(val)}
            />
            <FilterDropdownPill
              label="Rating"
              value={selectedRating}
              count={ratingCount}
              options={ratingOptions}
              onSelect={(val) => setSelectedRating(val as 'all' | '5' | '4+' | 'unrated')}
            />
            <button
              type="button"
              onClick={() => setOnlyDepleted((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium leading-normal border shrink-0 whitespace-nowrap shadow-xs transition-colors cursor-pointer focus:outline-none ${
                onlyDepleted
                  ? 'bg-stone-900 text-white border-stone-900 hover:bg-stone-800'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  onlyDepleted ? 'bg-rose-400' : 'bg-rose-500'
                }`}
              />
              <span>Depleted in Cellar ({depletedCount})</span>
            </button>
          </FilterTrack>
        }
      />

      {/* Compact Warm Editorial Inline Intelligence Strip */}
      <div className="bg-[#FDFCFA] border border-[#E4E1D8] rounded-2xl px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#57534E]">
          <span className="font-semibold text-[#1A1917] tabular-nums">
            {consumedBottles.length} uncorked
          </span>
          {averageRating !== null && (
            <>
              <span aria-hidden="true" className="text-[#E4E1D8]">
                ·
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <span>Avg rating</span>
                <span className="font-semibold text-[#1A1917]">
                  <span className="text-[#C48A2B]" aria-hidden="true">★</span>{' '}
                  {averageRating.toFixed(1)}
                </span>
              </span>
            </>
          )}
        </div>

        {(topRevisitPick || lowStockFavorites.length > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {topRevisitPick && (
              <button
                type="button"
                onClick={() => onInspectActiveBottle(topRevisitPick.stock[0])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EDF3EC] hover:bg-[#E2ECE0] text-[#2F4A33] border border-[#C6D8C3] text-xs font-medium transition-colors cursor-pointer min-h-9"
              >
                <span className="truncate max-w-[240px] sm:max-w-none">
                  Worth revisiting:{' '}
                  <strong className="font-semibold">
                    {topRevisitPick.consumedBottle.vintage === 'NV'
                      ? 'NV'
                      : topRevisitPick.consumedBottle.vintage}{' '}
                    {topRevisitPick.consumedBottle.producer}
                  </strong>
                  {revisitCandidates.length > 1 && (
                    <span className="text-[#2F4A33]/80">
                      {' '}
                      (+{revisitCandidates.length - 1} more)
                    </span>
                  )}
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="font-semibold shrink-0">View slot</span>
              </button>
            )}

            {lowStockFavorites.length > 0 && (
              <button
                type="button"
                aria-pressed={onlyLowStockFavorites}
                onClick={() => setOnlyLowStockFavorites((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer min-h-9 ${
                  onlyLowStockFavorites
                    ? 'bg-[#7A5212] text-[#FDFCFA] border-[#7A5212] hover:bg-[#66440E]'
                    : 'bg-[#FBF4E6] hover:bg-[#F5E8CE] text-[#7A5212] border-[#E6CE9E]'
                }`}
              >
                <span>
                  {lowStockFavorites.length}{' '}
                  {lowStockFavorites.length === 1 ? 'favorite' : 'favorites'} running low
                  {' '}(0–1 left)
                </span>
                {onlyLowStockFavorites && (
                  <X className="w-3.5 h-3.5 shrink-0" aria-label="Clear low stock favorites filter" />
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Consumed Bottle List */}
      {visibleConsumed.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 mx-auto flex items-center justify-center text-rose-800 mb-3">
            <Wine className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {hasActiveFilters ? 'No consumed bottles match your filters' : 'No consumed bottles yet'}
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {hasActiveFilters
              ? 'Try clearing your search query or resetting the style, rating, or depletion filters above.'
              : 'When you uncork a bottle, tap its slot on the cellar map and select “Mark as Consumed” to log your tasting evaluation here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleConsumed.map((bottle) => {
            const evaluation = getBottleConsumption(bottle);
            const rawDate = evaluation?.date || bottle.consumedAt;
            const formattedDate = rawDate
              ? new Date(rawDate).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Recently';

            const personalNotes = evaluation?.tastingNotes?.trim() || bottle.consumption?.tastingNotes?.trim() || '';
            const userRating = evaluation?.rating ?? bottle.consumption?.rating ?? null;
            const maturity = getBottleMaturity(bottle);
            const matchingStock = getMatchingCellarStock(bottle, activeBottles);
            const slotLabel =
              matchingStock.length > 0
                ? matchingStock[0].slotId
                  ? formatSlotLabel(matchingStock[0].slotId, storageUnits)
                  : 'Staging Shelf'
                : '';

            return (
              <div
                key={bottle.id}
                className="bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-xs p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between transition-all"
              >
                {/* Left & Center Column */}
                <div
                  onClick={() => onSelectBottle(bottle)}
                  className="flex gap-3.5 items-start flex-1 min-w-0 cursor-pointer w-full"
                >
                  <WineLabelBadge bottle={bottle} size="sm" />

                  <div className="flex-1 min-w-0">
                    {/* Line 1: Vintage + VarietalBadge + DrinkMeStatusBadge */}
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                        {bottle.vintage === 'NV' ? 'NV' : bottle.vintage}
                      </span>
                      <VarietalBadge
                        varietal={bottle.varietal || 'Blend'}
                        styleKey={bottle.style}
                      />
                      {maturity && (
                        <DrinkMeStatusBadge
                          isDrinkWindow={maturity.status === 'peak'}
                          label={maturity.label}
                          badgeClass={maturity.badgeClass}
                          title={`Evaluated at uncorking year (${maturity.referenceYear})`}
                        />
                      )}
                    </div>

                    {/* Line 2: Producer name & Wine Name / Cuvée */}
                    <div className="flex flex-wrap items-baseline gap-1.5 min-w-0">
                      <h4 className="font-bold text-sm text-slate-900 truncate leading-snug">
                        {bottle.producer}
                      </h4>
                      {bottle.wineName && (
                        <span className="text-xs text-slate-600 font-medium truncate">
                          {bottle.wineName}
                        </span>
                      )}
                    </div>

                    {/* Line 3: Origin & Uncorked Date */}
                    <div className="text-xs text-slate-500 mt-0.5">
                      Uncorked {formattedDate} · {bottle.region}, {bottle.country}
                    </div>

                    {/* Line 4: Personal Tasting Review */}
                    {personalNotes && (
                      <blockquote className="italic text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-100 line-clamp-2 mt-1.5">
                        &ldquo;{personalNotes}&rdquo;
                      </blockquote>
                    )}

                    {/* Line 5: Cellar Stock Bridge */}
                    <div
                      className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {matchingStock.length > 0 ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                            <span>
                              {matchingStock.length} in cellar ({slotLabel})
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onInspectActiveBottle(matchingStock[0])}
                            className="text-xs font-semibold text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-xl transition-colors cursor-pointer"
                          >
                            View Slot
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                            <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0" />
                            <span>0 in cellar</span>
                          </span>
                          <a
                            href={buildBuyMoreSearchUrl(bottle)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <span>Find to Buy More</span>
                            <ExternalLink className="w-3 h-3 text-amber-700" />
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Star Rating & Undo Drink Action */}
                <div className="shrink-0 flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2.5 w-full sm:w-auto border-t sm:border-t-0 border-slate-100 pt-2.5 sm:pt-0">
                  {userRating !== null && userRating > 0 ? (
                    <HalfStarRating value={userRating} readOnly size="sm" />
                  ) : (
                    <span className="text-[11px] font-mono text-slate-400 px-2 py-0.5 rounded-md bg-slate-100">
                      Unrated
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onRestoreBottle(bottle.id)}
                    className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs min-h-[34px] cursor-pointer"
                    title={
                      bottle.previousSlotId
                        ? `Restore to ${formatSlotLabel(bottle.previousSlotId, storageUnits)} if free, else Staging Shelf`
                        : 'Restore bottle back to Staging Shelf'
                    }
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                    <span>Undo Drink</span>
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
