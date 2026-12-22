/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Bottle,
  StorageUnit,
  formatSlotLabel,
  getBottleReferenceProfile,
  getBottleConsumption,
  getBottleMaturity,
  getMatchingCellarStock,
  buildBuyMoreSearchUrl,
} from '../types/cellar';
import {
  X,
  Check,
  ArrowRightLeft,
  Edit3,
  Trash2,
  MapPin,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  BookOpen,
  StickyNote,
  Calendar,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { LabelLightboxModal } from './LabelLightboxModal';
import { LabelSearchModal } from './LabelSearchModal';
import { HalfStarRating } from './HalfStarRating';
import { BottleArtworkColumn } from './ui/BottleArtworkColumn';
import { buildWineEstateCardProps } from './ui/WineEstateCard';
import {
  VarietalBadge,
  DrinkMeStatusBadge,
} from './ui/WineCellarDesignSystem';

interface BottleActionSheetProps {
  bottle: Bottle;
  activeBottles?: Bottle[];
  storageUnits?: StorageUnit[];
  isOpen: boolean;
  onClose: () => void;
  onStartConsume: (bottle: Bottle) => void;
  onUndoConsume?: (bottleId: string) => void;
  onSelectActiveBottle?: (bottle: Bottle) => void;
  onUpdateCellarNotes: (bottleId: string, cellarNotes: string) => void;
  onUpdateConsumptionReview?: (
    bottleId: string,
    review: { date: string; rating: number | null; tastingNotes: string }
  ) => void;
  onMoveSlot: (bottle: Bottle) => void;
  onEdit: (bottle: Bottle) => void;
  onDelete: (bottleId: string) => void;
  onPairBottle?: (bottle: Bottle) => void;
  onUpdatePhoto?: (bottleId: string, newImageUrl: string) => void;
  onRemovePhoto?: (bottleId: string) => void;
}

export const BottleActionSheet: React.FC<BottleActionSheetProps> = ({
  bottle,
  activeBottles = [],
  storageUnits,
  isOpen,
  onClose,
  onStartConsume,
  onUndoConsume,
  onSelectActiveBottle,
  onUpdateCellarNotes,
  onUpdateConsumptionReview,
  onMoveSlot,
  onEdit,
  onDelete,
  onPairBottle,
  onUpdatePhoto,
  onRemovePhoto,
}) => {
  const [isEditingCellarNotes, setIsEditingCellarNotes] = useState(false);
  const [cellarNotesDraft, setCellarNotesDraft] = useState(bottle.cellarNotes || '');
  const [showReferenceCollapse, setShowReferenceCollapse] = useState(false);

  // Post-consumption inline review editor state (only for consumed bottles)
  const consumptionData = getBottleConsumption(bottle);
  const [isEditingReview, setIsEditingReview] = useState(false);
  const [reviewRatingDraft, setReviewRatingDraft] = useState<number | null>(
    consumptionData?.rating ?? null
  );
  const [reviewNotesDraft, setReviewNotesDraft] = useState<string>(
    consumptionData?.tastingNotes || ''
  );

  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isLabelSearchOpen, setIsLabelSearchOpen] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  useEffect(() => {
    setCellarNotesDraft(bottle.cellarNotes || '');
    setIsEditingCellarNotes(false);
    setShowReferenceCollapse(false);
    setIsEditingReview(false);
    setIsLabelSearchOpen(false);
    setIsConfirmingDelete(false);
    const currentConsumption = getBottleConsumption(bottle);
    setReviewRatingDraft(currentConsumption?.rating ?? null);
    setReviewNotesDraft(currentConsumption?.tastingNotes || '');
  }, [bottle.id, bottle.cellarNotes, bottle.status, bottle.consumption, bottle.rating, bottle.tastingNotes]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLightboxOpen && !isLabelSearchOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLightboxOpen, isLabelSearchOpen, onClose]);

  const maturityInfo = useMemo(() => getBottleMaturity(bottle), [bottle]);

  const matchingStock = useMemo(
    () => getMatchingCellarStock(bottle, activeBottles),
    [bottle, activeBottles]
  );

  if (!isOpen) return null;

  const isConsumed = bottle.status === 'consumed';
  const referenceProfile = getBottleReferenceProfile(bottle);

  const handleSaveCellarNotes = () => {
    onUpdateCellarNotes(bottle.id, cellarNotesDraft.trim());
    setIsEditingCellarNotes(false);
  };

  const handleSaveReviewUpdate = () => {
    if (onUpdateConsumptionReview && consumptionData) {
      onUpdateConsumptionReview(bottle.id, {
        date: consumptionData.date,
        rating: reviewRatingDraft,
        tastingNotes: reviewNotesDraft.trim(),
      });
    }
    setIsEditingReview(false);
  };

  const formattedConsumedDate = consumptionData?.date
    ? new Date(consumptionData.date).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Recently';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#1A1917]/50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet Content Container */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bottle-sheet-title"
        className="relative w-full max-w-lg bg-[#FDFCFA] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#E4E1D8] border-l border-[#E4E1D8] overflow-hidden z-10 max-h-[90vh] flex flex-col animate-in slide-in-from-bottom duration-250"
      >
        {/* Grab Handle for Mobile */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-12 h-1.5 bg-[#D1CCC0] rounded-full" />
        </div>

        {/* Top Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3 border-b border-[#E4E1D8] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-[#57534E] font-mono truncate">
              {isConsumed
                ? `Tasting archive · ${formattedConsumedDate}`
                : bottle.slotId
                ? formatSlotLabel(bottle.slotId, storageUnits)
                : 'Staging shelf'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 flex items-center justify-center text-[#57534E] hover:text-[#1A1917] hover:bg-[#EFECE5] rounded-xl transition-colors cursor-pointer shrink-0 -mr-1.5"
            aria-label="Close sheet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Main Bottle Header */}
          <div className="flex gap-4 items-start">
            <BottleArtworkColumn
              customPhotoUrl={bottle.imageUrl}
              wineData={buildWineEstateCardProps(bottle, 'sm')}
              onEnlarge={() => setIsLightboxOpen(true)}
              onChangePhoto={() => setIsLabelSearchOpen(true)}
            />

            <div className="flex-1 min-w-0 pt-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-sm font-semibold text-[#57534E] tabular-nums leading-none">
                  {bottle.vintage === 'NV' ? 'Non-Vintage' : bottle.vintage}
                </span>
                <VarietalBadge varietal={bottle.varietal || 'Blend'} styleKey={bottle.style} />
              </div>
              <h2
                id="bottle-sheet-title"
                className="font-serif text-xl sm:text-2xl font-semibold text-[#1A1917] tracking-tight leading-snug"
              >
                {bottle.producer}
              </h2>
              {bottle.wineName && (
                <p className="text-sm sm:text-base text-[#1A1917]/85 leading-normal mt-0.5">
                  {bottle.wineName}
                </p>
              )}
              <div className="flex items-start gap-1.5 text-xs text-[#57534E] mt-2">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-[#66625B] mt-0.5" />
                <span className="break-words line-clamp-2">
                  {bottle.region}, {bottle.country}
                </span>
              </div>
            </div>
          </div>

          {/* Key Attributes: Flattened Hairline-Divided 2-Column Property Rows */}
          <dl className="border-t border-b border-[#E4E1D8] divide-y divide-[#E4E1D8] text-xs">
            <div className="grid grid-cols-2 gap-4 py-2.5">
              <div>
                <dt className="text-xs font-medium text-[#57534E]">Style</dt>
                <dd className="mt-0.5 text-sm font-medium text-[#1A1917] break-words">
                  {bottle.style}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#57534E]">
                  {bottle.alcoholPercent ? 'Alcohol' : 'Date cellared'}
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-[#1A1917] font-mono tabular-nums">
                  {bottle.alcoholPercent
                    ? `${bottle.alcoholPercent}% ABV`
                    : new Date(bottle.addedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                </dd>
              </div>
            </div>

            {(bottle.drinkingWindow || bottle.alcoholPercent) && (
              <div className="grid grid-cols-2 gap-4 py-2.5">
                {bottle.drinkingWindow && (
                  <div>
                    <dt className="text-xs font-medium text-[#57534E]">Drinking window</dt>
                    <dd className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-medium text-[#1A1917] whitespace-nowrap tabular-nums">
                        {bottle.drinkingWindow.replace(/\s*[-–]\s*/, ' – ')}
                      </span>
                      {maturityInfo && (
                        <DrinkMeStatusBadge
                          isDrinkWindow={maturityInfo.status === 'peak'}
                          label={maturityInfo.label}
                          badgeClass={maturityInfo.badgeClass}
                          className="text-[11px]"
                          title={
                            maturityInfo.isConsumedEval
                              ? `Evaluated at uncorking year (${maturityInfo.referenceYear})`
                              : `Evaluated against current cellar year (${maturityInfo.referenceYear})`
                          }
                        />
                      )}
                    </dd>
                  </div>
                )}
                {bottle.alcoholPercent && (
                  <div>
                    <dt className="text-xs font-medium text-[#57534E]">Date cellared</dt>
                    <dd className="mt-0.5 text-sm font-medium text-[#1A1917] font-mono tabular-nums">
                      {new Date(bottle.addedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </dd>
                  </div>
                )}
              </div>
            )}
          </dl>

          {/* ================================================================= */}
          {/* VIEW A: STORED BOTTLE (IN-CELLAR OR STAGING)                      */}
          {/* ================================================================= */}
          {!isConsumed && (
            <>
              {/* 1. Tasting Profile (Read-Only Winemaker / Reference) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#57534E]" />
                    <span className="text-xs font-semibold text-[#57534E]">Tasting profile</span>
                  </div>
                  <span className="text-[11px] font-medium text-[#66625B]">
                    {referenceProfile?.source || 'Producer / reference notes'}
                  </span>
                </div>

                {referenceProfile?.notes ? (
                  <blockquote className="text-xs sm:text-sm leading-relaxed text-[#1A1917]/90 italic bg-[#F5F4F0] p-3.5 rounded-xl border border-[#E4E1D8]">
                    &ldquo;{referenceProfile.notes}&rdquo;
                  </blockquote>
                ) : (
                  <div className="text-xs text-[#57534E] bg-[#F5F4F0]/60 p-3 rounded-xl border border-dashed border-[#D1CCC0]">
                    No winemaker reference profile recorded for this bottle.
                  </div>
                )}
              </div>

              {/* 2. Cellar Notes (Editable Pre-Drink Logistics) */}
              <div className="border-t border-[#E4E1D8] pt-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <StickyNote className="w-3.5 h-3.5 text-[#6B1D2A]" />
                    <span className="text-xs font-semibold text-[#57534E]">Cellar notes</span>
                  </div>

                  {!isEditingCellarNotes ? (
                    <button
                      type="button"
                      onClick={() => setIsEditingCellarNotes(true)}
                      className="text-xs font-semibold text-[#6B1D2A] hover:text-[#521520] transition-colors cursor-pointer"
                    >
                      {bottle.cellarNotes ? 'Edit' : '+ Add note'}
                    </button>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCellarNotesDraft(bottle.cellarNotes || '');
                          setIsEditingCellarNotes(false);
                        }}
                        className="text-xs font-medium text-[#57534E] hover:text-[#1A1917] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveCellarNotes}
                        className="text-xs font-bold text-[#2B593F] hover:text-[#1E402D] cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>

                {isEditingCellarNotes ? (
                  <div className="space-y-2">
                    <textarea
                      value={cellarNotesDraft}
                      onChange={(e) => setCellarNotesDraft(e.target.value)}
                      placeholder="e.g., Gift from Jason, hold until 2028..."
                      rows={2}
                      autoFocus
                      className="w-full text-base sm:text-sm p-3 bg-[#FDFCFA] border border-[#D1CCC0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6B1D2A] text-[#1A1917]"
                    />
                  </div>
                ) : bottle.cellarNotes ? (
                  <div className="text-xs sm:text-sm text-[#1A1917] bg-[#F5F4F0] p-3 rounded-xl border border-[#E4E1D8] font-medium">
                    {bottle.cellarNotes}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingCellarNotes(true)}
                    className="w-full text-left text-xs text-[#57534E] bg-[#F5F4F0]/70 hover:bg-[#EFECE5] p-3 rounded-xl border border-dashed border-[#D1CCC0] cursor-pointer transition-colors flex items-center justify-between gap-2"
                  >
                    <span>e.g., Gift from Jason, hold until 2028...</span>
                    <span className="text-[11px] font-semibold text-[#6B1D2A] shrink-0">
                      Tap to add
                    </span>
                  </button>
                )}
              </div>
            </>
          )}

          {/* ================================================================= */}
          {/* VIEW B: CONSUMED BOTTLE (CHRONOLOGICAL TASTING ARCHIVE DETAIL)    */}
          {/* ================================================================= */}
          {isConsumed && (
            <div className="space-y-4">
              {/* Prominent User Rating & Personal Tasting Notes */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#57534E]">
                      Personal tasting review
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#66625B]">
                      <Calendar className="w-3 h-3 text-[#66625B]" />
                      {formattedConsumedDate}
                    </span>
                  </div>

                  {!isEditingReview ? (
                    <button
                      type="button"
                      onClick={() => setIsEditingReview(true)}
                      className="text-xs font-semibold text-[#6B1D2A] hover:text-[#521520] cursor-pointer"
                    >
                      Edit review
                    </button>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsEditingReview(false)}
                        className="text-xs font-medium text-[#57534E] hover:text-[#1A1917] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveReviewUpdate}
                        className="text-xs font-bold text-[#2B593F] hover:text-[#1E402D] cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>

                {isEditingReview ? (
                  <div className="space-y-3 pt-1">
                    <HalfStarRating
                      value={reviewRatingDraft}
                      onChange={setReviewRatingDraft}
                      size="md"
                      showSkipButton
                    />
                    <textarea
                      value={reviewNotesDraft}
                      onChange={(e) => setReviewNotesDraft(e.target.value)}
                      placeholder="How was the balance, acidity, finish? What did you pair it with?"
                      rows={3}
                      className="w-full text-base sm:text-sm p-3 bg-[#FDFCFA] border border-[#D1CCC0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6B1D2A] text-[#1A1917]"
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      {consumptionData?.rating !== null &&
                      consumptionData?.rating !== undefined &&
                      consumptionData.rating > 0 ? (
                        <HalfStarRating value={consumptionData.rating} readOnly size="md" />
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#EFECE5] text-[#57534E] text-xs font-mono font-semibold">
                          Unrated
                        </span>
                      )}
                    </div>

                    {consumptionData?.tastingNotes ? (
                      <p className="text-xs sm:text-sm leading-relaxed text-[#1A1917] bg-[#F5F4F0] p-3.5 rounded-xl border border-[#E4E1D8]">
                        &ldquo;{consumptionData.tastingNotes}&rdquo;
                      </p>
                    ) : (
                      <p className="text-xs text-[#57534E] italic">
                        No personal tasting notes recorded when uncorked.
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* Still in your cellar (Remaining Cellar Stock) */}
              <div className="border-t border-[#E4E1D8] pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#57534E]">
                    <Layers className="w-3.5 h-3.5 text-[#57534E]" />
                    <span>Still in your cellar</span>
                  </div>
                  {matchingStock.length > 0 ? (
                    <div className="text-xs font-semibold text-[#1A1917]">
                      <span className="font-mono font-bold text-[#2B593F]">
                        {matchingStock.length} {matchingStock.length === 1 ? 'bottle' : 'bottles'}
                      </span>{' '}
                      remaining ·{' '}
                      <span className="font-mono text-[#57534E]">
                        {matchingStock[0].vintage !== 'NV' ? `${matchingStock[0].vintage} · ` : ''}
                        {matchingStock[0].slotId
                          ? formatSlotLabel(matchingStock[0].slotId, storageUnits)
                          : 'Staging Shelf'}
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs font-medium text-[#57534E]">0 left in cellar</div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {matchingStock.length > 0 && onSelectActiveBottle && (
                    <button
                      type="button"
                      onClick={() => onSelectActiveBottle(matchingStock[0])}
                      className="px-3 min-h-9 rounded-xl bg-[#1A1917] hover:bg-[#33302B] text-[#FDFCFA] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      View cellar slot
                    </button>
                  )}
                  {matchingStock.length <= 1 && (
                    <a
                      href={buildBuyMoreSearchUrl(bottle)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 min-h-9 rounded-xl bg-[#F5F4F0] hover:bg-[#EFECE5] text-[#1A1917] border border-[#E4E1D8] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Find to buy more</span>
                      <ExternalLink className="w-3 h-3 text-[#57534E]" />
                    </a>
                  )}
                </div>
              </div>

              {/* Read-Only Collapsible Reference Tasting Notes at Bottom */}
              {(referenceProfile?.notes || bottle.cellarNotes) && (
                <div className="border-t border-[#E4E1D8] pt-3">
                  <button
                    type="button"
                    onClick={() => setShowReferenceCollapse((prev) => !prev)}
                    className="w-full py-1.5 flex items-center justify-between text-left text-xs font-semibold text-[#57534E] hover:text-[#1A1917] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-[#57534E]" />
                      <span>Reference tasting notes ({referenceProfile?.source || 'Winemaker'})</span>
                    </span>
                    {showReferenceCollapse ? (
                      <ChevronDown className="w-4 h-4 text-[#57534E]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#57534E]" />
                    )}
                  </button>

                  {showReferenceCollapse && (
                    <div className="mt-2 p-3.5 rounded-xl bg-[#F5F4F0] border border-[#E4E1D8] space-y-2.5 text-xs">
                      {referenceProfile?.notes && (
                        <blockquote className="text-xs text-[#1A1917]/85 italic leading-relaxed">
                          &ldquo;{referenceProfile.notes}&rdquo;
                        </blockquote>
                      )}
                      {bottle.cellarNotes && (
                        <div className="pt-2 border-t border-[#E4E1D8]">
                          <span className="text-xs font-medium text-[#57534E] block">
                            Pre-drink cellar note
                          </span>
                          <p className="text-xs text-[#1A1917] mt-0.5">{bottle.cellarNotes}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Quiet Delete Trigger inside Scrollable Body */}
          {!isConfirmingDelete && (
            <div className="border-t border-[#E4E1D8] pt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setIsConfirmingDelete(true)}
                className="text-xs font-medium text-[#66625B] hover:text-red-700 transition-colors py-1 cursor-pointer"
                title="Delete bottle"
              >
                Delete bottle
              </button>
            </div>
          )}
        </div>

        {/* Consolidated Compact Sticky Footer */}
        <div className="sticky bottom-0 bg-[#FDFCFA] border-t border-[#E4E1D8] px-4 pt-3 pb-safe shrink-0">
          {isConfirmingDelete ? (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex flex-col gap-2.5 animate-in fade-in duration-150">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-700 shrink-0" />
                <span className="text-xs font-bold text-red-900">
                  Permanently remove {bottle.vintage === 'NV' ? 'NV' : bottle.vintage}{' '}
                  {bottle.producer} from cellar?
                </span>
              </div>
              <p className="text-[11px] text-red-800 leading-tight">
                This action will delete the bottle record and immediately free up slot{' '}
                {bottle.slotId ? formatSlotLabel(bottle.slotId, storageUnits) : 'Staging'}.
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsConfirmingDelete(false)}
                  className="py-2 px-3 text-xs font-semibold text-[#1A1917] bg-[#FDFCFA] border border-[#E4E1D8] hover:bg-[#EFECE5] rounded-xl transition-colors cursor-pointer min-h-10"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(bottle.id);
                    setIsConfirmingDelete(false);
                    onClose();
                  }}
                  className="py-2 px-4 text-xs font-bold text-white bg-red-700 hover:bg-red-800 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer min-h-10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Yes, delete bottle</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {!isConsumed ? (
                <button
                  type="button"
                  onClick={() => onStartConsume(bottle)}
                  className="flex-1 min-h-11 px-4 rounded-xl bg-[#6B1D2A] hover:bg-[#521520] text-[#FDFCFA] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Open bottle</span>
                </button>
              ) : (
                onUndoConsume && (
                  <button
                    type="button"
                    onClick={() => {
                      onUndoConsume(bottle.id);
                      onClose();
                    }}
                    className="flex-1 min-h-11 px-3.5 rounded-xl bg-[#6B1D2A] hover:bg-[#521520] text-[#FDFCFA] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer truncate"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Undo drink{' '}
                      {bottle.previousSlotId
                        ? `(${formatSlotLabel(bottle.previousSlotId, storageUnits)})`
                        : '(Staging)'}
                    </span>
                  </button>
                )
              )}

              {!isConsumed && onPairBottle && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPairBottle(bottle);
                  }}
                  className="min-h-11 px-2.5 sm:px-3 rounded-xl border border-[#E4E1D8] bg-[#FDFCFA] hover:bg-[#EFECE5] text-[#1A1917] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#6B1D2A] shrink-0" />
                  <span>Pair this</span>
                </button>
              )}

              {!isConsumed && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onMoveSlot(bottle);
                  }}
                  className="min-h-11 px-2.5 sm:px-3 rounded-xl border border-[#E4E1D8] bg-[#FDFCFA] hover:bg-[#EFECE5] text-[#1A1917] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-[#57534E] shrink-0" />
                  <span>Move</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(bottle);
                }}
                className="min-h-11 px-2.5 sm:px-3 rounded-xl border border-[#E4E1D8] bg-[#FDFCFA] hover:bg-[#EFECE5] text-[#1A1917] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#57534E] shrink-0" />
                <span>Edit</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Lightbox Modal for Tap-to-Enlarge Regional Heritage Estate Label Card */}
      {isLightboxOpen && (
        <LabelLightboxModal
          bottle={bottle}
          isOpen={isLightboxOpen}
          onClose={() => setIsLightboxOpen(false)}
          onUpdatePhoto={(newUrl) => {
            if (onUpdatePhoto) {
              onUpdatePhoto(bottle.id, newUrl);
            }
          }}
          onRemovePhoto={() => {
            if (onRemovePhoto) {
              onRemovePhoto(bottle.id);
            }
          }}
        />
      )}

      {/* Label Search & Verification Modal */}
      {isLabelSearchOpen && (
        <LabelSearchModal
          bottle={bottle}
          isOpen={isLabelSearchOpen}
          onClose={() => setIsLabelSearchOpen(false)}
          onSelectImage={(downloadUrl) => {
            if (onUpdatePhoto) {
              onUpdatePhoto(bottle.id, downloadUrl);
            }
          }}
          onRemoveImage={() => {
            if (onRemovePhoto) {
              onRemovePhoto(bottle.id);
            }
          }}
        />
      )}
    </div>
  );
};
