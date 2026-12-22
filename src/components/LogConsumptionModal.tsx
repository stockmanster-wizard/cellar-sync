/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Bottle, StorageUnit, formatSlotLabel } from '../types/cellar';
import { HalfStarRating } from './HalfStarRating';
import { X, Calendar } from 'lucide-react';

interface LogConsumptionModalProps {
  bottle: Bottle | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirmConsume: (
    bottleId: string,
    evaluation: { date: string; rating: number | null; tastingNotes: string }
  ) => void;
  storageUnits?: StorageUnit[];
  remainingStockCount?: number;
}

const QUICK_CAPTURE_CHIPS = [
  'Would buy again',
  'Needs decanting',
  'Great with dinner',
  'Past peak',
] as const;

function getLocalTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatLocalDateLabel(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate;
  }
  const [year, month, day] = parts;
  const localDate = new Date(year, month - 1, day);
  return localDate.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function splitNoteSegments(notes: string): string[] {
  return notes
    .split(/\s*·\s*/)
    .map((segment) => segment.trim())
    .filter(Boolean);
}

function hasQuickChip(notes: string, chip: string): boolean {
  const target = chip.toLowerCase();
  return splitNoteSegments(notes).some((segment) => segment.toLowerCase() === target);
}

function toggleQuickChip(notes: string, chip: string): string {
  const target = chip.toLowerCase();
  const segments = splitNoteSegments(notes);
  const exists = segments.some((segment) => segment.toLowerCase() === target);
  if (exists) {
    return segments.filter((segment) => segment.toLowerCase() !== target).join(' · ');
  }
  return [...segments, chip].join(' · ');
}

export const LogConsumptionModal: React.FC<LogConsumptionModalProps> = ({
  bottle,
  isOpen,
  onClose,
  onConfirmConsume,
  storageUnits,
  remainingStockCount,
}) => {
  const todayStr = getLocalTodayIso();
  const [consumedDate, setConsumedDate] = useState<string>(todayStr);
  const [showDatePicker, setShowDatePicker] = useState<boolean>(false);
  const [rating, setRating] = useState<number | null>(null);
  const [tastingNotes, setTastingNotes] = useState<string>('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isOpen && bottle) {
      setConsumedDate(getLocalTodayIso());
      setShowDatePicker(false);
      setRating(null);
      setTastingNotes('');
    }
  }, [isOpen, bottle?.id]);

  // Escape key dismissal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Auto-grow the single-line tasting note textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [tastingNotes, isOpen]);

  if (!isOpen || !bottle) return null;

  const displayVintage = bottle.vintage === 'NV' ? 'NV' : String(bottle.vintage);
  const slotLabel = bottle.slotId
    ? formatSlotLabel(bottle.slotId, storageUnits)
    : 'Staging Shelf';
  const trimmedCellarNotes = bottle.cellarNotes?.trim() || '';
  const hasEvaluation =
    (rating !== null && rating > 0) || tastingNotes.trim().length > 0;
  const isOpenedToday = !consumedDate || consumedDate === todayStr;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirmConsume(bottle.id, {
      date: consumedDate || todayStr,
      rating,
      tastingNotes: tastingNotes.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#1A1917]/55 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Warm Editorial Sheet */}
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="log-consumption-title"
        onSubmit={handleSubmit}
        className="relative w-full max-w-lg bg-[#FDFCFA] text-[#1A1917] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#E4E1D8] overflow-hidden z-10 max-h-[92vh] flex flex-col animate-in slide-in-from-bottom duration-250"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-[#E4E1D8]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <h2
                id="log-consumption-title"
                className="font-serif text-lg sm:text-xl font-semibold text-[#1A1917] leading-snug"
              >
                {displayVintage} {bottle.producer}
                {bottle.wineName ? ` · ${bottle.wineName}` : ''}
              </h2>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                <span>{slotLabel}</span>
                {typeof remainingStockCount === 'number' && (
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                      remainingStockCount === 0
                        ? 'bg-[#6B1D2A]/8 text-[#6B1D2A] border-[#6B1D2A]/25'
                        : 'bg-[#F5F4F0] text-[#57534E] border-[#E4E1D8]'
                    }`}
                  >
                    {remainingStockCount === 0
                      ? 'Last bottle in your cellar'
                      : `${remainingStockCount} more left in cellar`}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-11 min-w-11 -mt-1.5 -mr-2 inline-flex items-center justify-center text-[#57534E] hover:text-[#1A1917] hover:bg-[#F5F4F0] rounded-full transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6B1D2A]/50"
              aria-label="Close dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {trimmedCellarNotes && (
            <p className="mt-3 pt-2.5 border-t border-[#E4E1D8]/80 text-xs italic text-[#57534E] leading-relaxed">
              Cellar note: &ldquo;{trimmedCellarNotes}&rdquo;
            </p>
          )}
        </div>

        {/* Single-Step Logging Body */}
        <div className="px-5 sm:px-6 py-5 overflow-y-auto space-y-5">
          {/* Rating */}
          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-sm font-medium text-[#1A1917]">
                How was it?
              </span>
              <span className="text-xs text-[#57534E]">Optional</span>
            </div>
            <HalfStarRating
              value={rating}
              onChange={setRating}
              size="lg"
              hideSkipButton
              compactEditorial
            />
          </div>

          {/* Tasting Note + 1-Tap Quick-Capture Chips */}
          <div className="space-y-2.5">
            <label
              htmlFor="personal-tasting-notes"
              className="block text-sm font-medium text-[#1A1917]"
            >
              Tasting note
            </label>
            <textarea
              ref={textareaRef}
              id="personal-tasting-notes"
              value={tastingNotes}
              onChange={(e) => setTastingNotes(e.target.value)}
              placeholder="Paired with, occasion, or would you buy again?"
              rows={1}
              className="w-full text-base sm:text-sm px-3.5 py-2.5 bg-[#F5F4F0] border border-[#E4E1D8] rounded-2xl text-[#1A1917] placeholder:text-[#57534E]/80 leading-relaxed resize-none overflow-y-auto focus:outline-none focus:border-[#6B1D2A] focus:ring-1 focus:ring-[#6B1D2A]"
            />

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick tasting notes">
              {QUICK_CAPTURE_CHIPS.map((chip) => {
                const active = hasQuickChip(tastingNotes, chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTastingNotes((prev) => toggleQuickChip(prev, chip))}
                    className={`min-h-9 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6B1D2A]/50 ${
                      active
                        ? 'bg-[#6B1D2A]/10 text-[#6B1D2A] border-[#6B1D2A]/35'
                        : 'bg-[#F5F4F0] text-[#57534E] border-[#E4E1D8] hover:text-[#1A1917] hover:border-[#57534E]/45'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Demoted Local-Time Date Control */}
          <div className="pt-1">
            {!showDatePicker ? (
              <div className="flex items-center gap-1.5 text-xs text-[#57534E]">
                <Calendar className="w-3.5 h-3.5 text-[#57534E] shrink-0" aria-hidden="true" />
                <span>
                  {isOpenedToday
                    ? 'Opened tonight'
                    : `Opened ${formatLocalDateLabel(consumedDate)}`}
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setShowDatePicker(true)}
                  className="text-[#6B1D2A] hover:underline font-medium cursor-pointer py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6B1D2A]/50 rounded"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="consumption-date"
                    className="text-xs font-medium text-[#57534E]"
                  >
                    Date opened
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowDatePicker(false)}
                    className="text-xs font-medium text-[#6B1D2A] hover:underline cursor-pointer"
                  >
                    Done
                  </button>
                </div>
                <input
                  id="consumption-date"
                  type="date"
                  value={consumedDate}
                  max={todayStr}
                  onChange={(e) => setConsumedDate(e.target.value || todayStr)}
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-[#F5F4F0] border border-[#E4E1D8] rounded-xl text-[#1A1917] focus:outline-none focus:border-[#6B1D2A] focus:ring-1 focus:ring-[#6B1D2A]"
                  required
                />
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer with Safe-Area Clearance */}
        <div className="bg-[#FDFCFA] border-t border-[#E4E1D8] pb-safe">
          <div className="px-5 sm:px-6 py-3.5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-12 text-sm font-medium text-[#57534E] hover:text-[#1A1917] bg-[#F5F4F0] hover:bg-[#ECE9E1] border border-[#E4E1D8] rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              className="flex-1 sm:flex-initial px-6 min-h-12 rounded-xl bg-[#6B1D2A] hover:bg-[#561621] text-[#FDFCFA] font-semibold text-sm flex items-center justify-center shadow-sm active:scale-[0.98] transition-all cursor-pointer"
            >
              {hasEvaluation ? 'Save tasting' : 'Open bottle'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
