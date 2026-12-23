/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Bottle, StorageUnit, formatSlotLabel, getBottleMaturity, getBottleReferenceProfile } from '../types/cellar';
import { X, ArrowRight, ArrowUp, MapPin, Wine, RotateCcw, ChevronUp, Utensils } from 'lucide-react';

interface PullSheetResponse {
  lead: string;
  picks: Array<{ bottleId: string; reason: string }>;
  pairings?: Array<{ dish: string; reason: string }>;
  refinements: string[];
}

export interface SommelierDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  bottles: Bottle[];
  storageUnits: StorageUnit[];
  initialQuery?: string;
  focusBottleId?: string | null;
  requestNonce?: number;
  onLocateBottle: (bottle: Bottle) => void;
  onOpenBottle: (bottle: Bottle) => void;
  onHighlightedIdsChange: (ids: Set<string>) => void;
}

const QUICK_PROMPTS = ['Red for steak, ready tonight', 'Crisp white for dinner', 'Peaking soon — open next'];

export const SommelierDrawer: React.FC<SommelierDrawerProps> = ({
  isOpen, onClose, bottles, storageUnits, initialQuery = '', focusBottleId = null, requestNonce = 0, onLocateBottle, onOpenBottle, onHighlightedIdsChange,
}) => {
  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [activeFocusId, setActiveFocusId] = useState<string | null>(null);
  const [result, setResult] = useState<PullSheetResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMobilePeek, setIsMobilePeek] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastReqRef = useRef<{ query: string; focusId?: string | null }>({ query: '' });
  const bottleMap = useMemo(() => new Map(bottles.map((b) => [b.id, b])), [bottles]);

  const scheduleFocus = useCallback((ms: number) => {
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
    focusTimerRef.current = window.setTimeout(() => {
      focusTimerRef.current = null;
      inputRef.current?.focus();
    }, ms);
  }, []);

  const submitQuery = useCallback(
    async (rawQuery: string, targetFocusId?: string | null) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setQuery(trimmed);
      setActiveQuery(trimmed);
      setActiveFocusId(targetFocusId ?? null);
      setIsMobilePeek(false);
      setIsLoading(true);
      setError(null);
      lastReqRef.current = { query: trimmed, focusId: targetFocusId };

      try {
        const payloadBottles = bottles.map((b) => ({
          id: b.id, producer: b.producer, wineName: b.wineName || '', vintage: b.vintage,
          varietal: b.varietal || '', style: b.style, region: [b.region, b.country].filter(Boolean).join(', '),
          drinkingWindow: b.drinkingWindow || '',
          slotLabel: b.slotId ? formatSlotLabel(b.slotId, storageUnits) : 'Staging Shelf',
          notes: [b.cellarNotes, getBottleReferenceProfile(b)?.notes].filter(Boolean).join(' · ').slice(0, 220),
        }));
        const res = await fetch('/api/ask-cellar', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
          body: JSON.stringify({ query: trimmed, bottles: payloadBottles, ...(targetFocusId ? { focusBottleId: targetFocusId } : {}) }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || `Cellar lookup failed (HTTP ${res.status}).`);

        const nextPicks: PullSheetResponse['picks'] = Array.isArray(data.picks) ? data.picks : [];
        const nextPairings: NonNullable<PullSheetResponse['pairings']> = Array.isArray(data.pairings) ? data.pairings : [];
        setResult({
          lead: typeof data.lead === 'string' ? data.lead : '',
          picks: nextPicks,
          pairings: nextPairings,
          refinements: Array.isArray(data.refinements) ? data.refinements : [],
        });
        if (targetFocusId && bottleMap.has(targetFocusId)) {
          onHighlightedIdsChange(new Set([targetFocusId]));
        } else {
          onHighlightedIdsChange(new Set(nextPicks.map((p) => p.bottleId).filter((id) => bottleMap.has(id))));
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') setError(err?.message || 'Unable to consult your cellar right now.');
      } finally {
        if (abortRef.current === controller) setIsLoading(false);
      }
    },
    [bottles, storageUnits, bottleMap, onHighlightedIdsChange]
  );

  const submitQueryRef = useRef(submitQuery);
  submitQueryRef.current = submitQuery;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => () => {
    abortRef.current?.abort();
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort();
      if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
      setIsMobilePeek(false);
      return;
    }
    if (initialQuery.trim()) submitQueryRef.current(initialQuery, focusBottleId);
    else scheduleFocus(60);
  }, [isOpen, initialQuery, focusBottleId, requestNonce, scheduleFocus]);

  if (!isOpen) return null;

  const hydratedPicks = (result?.picks || [])
    .map((p) => { const bottle = bottleMap.get(p.bottleId); return bottle ? { bottle, reason: p.reason } : null; })
    .filter((item): item is { bottle: Bottle; reason: string } => item !== null);
  const focusedBottle = activeFocusId ? bottleMap.get(activeFocusId) ?? null : null;
  const foodPairings = result?.pairings || [];
  const isFocusedPairingView = Boolean(focusedBottle);

  const handleReset = () => {
    abortRef.current?.abort();
    setQuery(''); setActiveQuery(''); setActiveFocusId(null); setResult(null); setError(null); setIsLoading(false); setIsMobilePeek(false);
    onHighlightedIdsChange(new Set());
    scheduleFocus(40);
  };

  return (
    <aside
      role="dialog"
      aria-label={isFocusedPairingView ? 'Pairing Guide' : 'Ask Your Cellar'}
      className={`fixed z-40 inset-x-0 bottom-[calc(3rem+env(safe-area-inset-bottom,16px))] sm:bottom-[calc(3.25rem+env(safe-area-inset-bottom,16px))] bg-[#F5F4F0] text-[#1A1917] border-t border-[#E4E1D8] rounded-t-2xl shadow-2xl flex flex-col transition-[height] duration-200 lg:w-[400px] lg:top-14 lg:right-0 lg:bottom-0 lg:left-auto lg:h-auto lg:rounded-none lg:border-t-0 lg:border-l ${isMobilePeek ? 'h-[72px]' : 'h-[65dvh]'}`}
    >
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#E4E1D8] shrink-0">
        <button type="button" disabled={!isMobilePeek} onClick={() => setIsMobilePeek(false)} className={`flex items-center gap-2 min-w-0 text-left ${isMobilePeek ? 'cursor-pointer flex-1' : 'cursor-default'}`}>
          <Wine className="w-4 h-4 text-[#6B1D2A] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1A1917] truncate">
              {isFocusedPairingView ? 'Pairing Guide' : 'Ask Your Cellar'}
            </h2>
            <p className="text-[11px] text-[#57534E] truncate">
              {isMobilePeek ? 'Viewing rack · Tap to expand picks' : `${bottles.length} active ${bottles.length === 1 ? 'bottle' : 'bottles'} indexed`}
            </p>
          </div>
          {isMobilePeek && <ChevronUp className="w-4 h-4 text-[#57534E] ml-auto lg:hidden shrink-0" />}
        </button>
        <div className="flex items-center gap-1 shrink-0">
          {(result || error) && !isMobilePeek && (
            <button type="button" onClick={handleReset} className="px-2.5 min-h-11 sm:min-h-8 text-xs font-medium text-[#57534E] hover:text-[#1A1917] hover:bg-[#EAE7DF] rounded-lg transition-colors cursor-pointer">Clear</button>
          )}
          <button type="button" onClick={onClose} aria-label="Close Ask Your Cellar" className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 flex items-center justify-center text-[#57534E] hover:text-[#1A1917] hover:bg-[#EAE7DF] rounded-lg transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className={`${isMobilePeek ? 'hidden lg:flex' : 'flex'} flex-col flex-1 min-h-0`}>
        <form onSubmit={(e) => { e.preventDefault(); submitQuery(query, null); }} className="p-3.5 border-b border-[#E4E1D8] shrink-0">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={500}
              aria-label="Ask your cellar"
              placeholder="Ask for a pairing, style, or bottle..."
              className="flex-1 min-w-0 px-3 py-2 text-base sm:text-sm bg-[#FDFCFA] border border-[#E4E1D8] rounded-xl text-[#1A1917] placeholder:text-[#57534E]/85 focus:outline-none focus:border-[#6B1D2A] focus:ring-1 focus:ring-[#6B1D2A]"
            />
            <button
              type="submit"
              disabled={isLoading || !query.trim()}
              aria-label="Ask"
              className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-0 sm:px-4 bg-[#6B1D2A] hover:bg-[#561621] disabled:opacity-45 text-[#FDFCFA] rounded-xl text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ArrowUp className="w-4 h-4 sm:hidden" aria-hidden="true" />
              <span className="hidden sm:inline">Ask</span>
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div role="alert" className="p-3.5 rounded-xl bg-[#FDFCFA] border border-[#6B1D2A]/35 space-y-2.5">
              <p className="text-xs font-semibold text-[#6B1D2A]">Unable to answer right now</p>
              <p className="text-xs text-[#57534E] leading-relaxed">{error}</p>
              <button type="button" onClick={() => submitQuery(lastReqRef.current.query || query, lastReqRef.current.focusId)} className="min-h-11 sm:min-h-8 px-3 rounded-lg bg-[#6B1D2A] hover:bg-[#561621] text-[#FDFCFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer">
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {isLoading && (
            <div className="space-y-3" aria-live="polite">
              <p className="text-xs font-medium text-[#57534E]">Checking your cellar...</p>
              {[0, 1].map((idx) => (
                <div key={idx} className="h-32 rounded-xl bg-[#FDFCFA] border border-[#E4E1D8] p-3.5 animate-pulse space-y-2.5">
                  <div className="h-3 w-28 rounded bg-[#E4E1D8]" />
                  <div className="h-4 w-48 rounded bg-[#E4E1D8]" />
                  <div className="h-3 w-5/6 rounded bg-[#EAE7DF]" />
                </div>
              ))}
            </div>
          )}

          {!isLoading && !result && !error && (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-[#57534E]">
                Ask for bottles by dish, mood, or drinking window. Every pick comes directly from your active cellar.
              </p>
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">Try asking</p>
                {QUICK_PROMPTS.map((prompt) => (
                  <button key={prompt} type="button" onClick={() => submitQuery(prompt, null)} className="w-full min-h-11 px-3.5 py-2.5 text-left text-xs font-medium text-[#1A1917] bg-[#FDFCFA] hover:bg-[#FAF8F4] border border-[#E4E1D8] hover:border-[#6B1D2A]/40 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer">
                    <span>{prompt}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#57534E] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isLoading && !error && result && (
            <div className="space-y-4">
              {isFocusedPairingView && focusedBottle ? (
                <>
                  <div className="p-3.5 rounded-xl bg-[#FDFCFA] border border-[#E4E1D8] space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B1D2A]">Pairing Guide</span>
                      <span className="px-2 py-0.5 rounded-md bg-[#F5F4F0] border border-[#E4E1D8] text-[11px] font-mono font-semibold text-[#1A1917]">
                        {focusedBottle.slotId ? formatSlotLabel(focusedBottle.slotId, storageUnits) : 'Staging Shelf'}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#1A1917] leading-snug">
                      {focusedBottle.vintage === 'NV' ? 'NV' : focusedBottle.vintage} {focusedBottle.producer}
                      {focusedBottle.wineName ? ` · ${focusedBottle.wineName}` : ''}
                    </h3>
                    {result.lead && <p className="text-xs text-[#57534E] leading-relaxed">{result.lead}</p>}
                  </div>

                  {foodPairings.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">Food Pairing Ideas</p>
                      {foodPairings.map((item, idx) => (
                        <article key={`${item.dish}-${idx}`} className="p-3.5 rounded-xl bg-[#FDFCFA] border border-[#E4E1D8] space-y-1">
                          <div className="flex items-start gap-2">
                            <Utensils className="w-3.5 h-3.5 text-[#6B1D2A] shrink-0 mt-0.5" />
                            <h4 className="text-sm font-semibold text-[#1A1917] leading-snug">{item.dish}</h4>
                          </div>
                          {item.reason && <p className="text-xs text-[#57534E] leading-relaxed pl-5.5">{item.reason}</p>}
                        </article>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[#1A1917] leading-snug">{activeQuery}</h3>
                    {result.lead && <p className="text-xs text-[#57534E] leading-relaxed">{result.lead}</p>}
                  </div>

                  {hydratedPicks.length > 0 ? (
                    <div className="space-y-3">
                      {hydratedPicks.map(({ bottle, reason }) => {
                        const maturity = getBottleMaturity(bottle);
                        const slotText = bottle.slotId ? formatSlotLabel(bottle.slotId, storageUnits) : 'Staging Shelf';
                        const metaLine = [bottle.varietal || bottle.style, bottle.region].filter(Boolean).join(' · ');
                        return (
                          <article key={bottle.id} className="p-3.5 rounded-xl bg-[#FDFCFA] border border-[#E4E1D8] space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="px-2 py-0.5 rounded-md bg-[#F5F4F0] border border-[#E4E1D8] text-[11px] font-mono font-semibold text-[#1A1917]">{slotText}</span>
                              {(maturity || bottle.drinkingWindow) && (
                                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${maturity ? maturity.badgeClass : 'bg-[#F5F4F0] text-[#57534E] border-[#E4E1D8]'}`}>
                                  {maturity ? `${maturity.label}${bottle.drinkingWindow ? ` · ${bottle.drinkingWindow}` : ''}` : bottle.drinkingWindow}
                                </span>
                              )}
                            </div>
                            <div className="space-y-0.5">
                              <h4 className="text-sm font-bold text-[#1A1917] leading-snug">
                                {bottle.vintage === 'NV' ? 'NV' : bottle.vintage} {bottle.producer}{bottle.wineName ? ` · ${bottle.wineName}` : ''}
                              </h4>
                              {metaLine && <p className="text-[11px] text-[#57534E] truncate">{metaLine}</p>}
                            </div>
                            {reason && <p className="text-xs text-[#1A1917]/90 leading-snug">{reason}</p>}
                            <div className="grid grid-cols-2 gap-2 pt-1">
                              <button type="button" onClick={() => { onLocateBottle(bottle); if (window.innerWidth < 1024) setIsMobilePeek(true); }} className="min-h-11 sm:min-h-9 px-2.5 rounded-lg border border-[#E4E1D8] bg-[#F5F4F0] hover:bg-[#EAE7DF] text-[#1A1917] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer">
                                <MapPin className="w-3.5 h-3.5 text-[#57534E] shrink-0" />
                                <span>Locate on rack</span>
                              </button>
                              <button type="button" onClick={() => onOpenBottle(bottle)} className="min-h-11 sm:min-h-9 px-2.5 rounded-lg bg-[#6B1D2A] hover:bg-[#561621] text-[#FDFCFA] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer">
                                Open bottle
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-[#FDFCFA] border border-[#E4E1D8] text-xs text-[#57534E]">
                      No specific bottles matched in your active racks. Try broadening the style or pairing.
                    </div>
                  )}
                </>
              )}

              {result.refinements.length > 0 && (
                <div className="pt-1 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                    {isFocusedPairingView ? 'Explore More Pairings' : 'Refine Results'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {result.refinements.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => submitQuery(`${activeQuery} — ${chip}`.slice(0, 500), isFocusedPairingView ? activeFocusId : null)}
                        className="min-h-11 sm:min-h-8 px-3 py-1.5 rounded-full bg-[#FDFCFA] hover:bg-[#FAF8F4] border border-[#E4E1D8] hover:border-[#6B1D2A]/50 text-xs font-medium text-[#1A1917] transition-colors cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
