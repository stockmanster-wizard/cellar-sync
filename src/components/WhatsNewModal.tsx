/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { X, ArrowRight } from 'lucide-react';
import { ReleaseNote, APP_VERSION_SHORT } from '../data/releases';

interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
  releases: ReleaseNote[];
  unseenVersions: Set<string>;
  onTrySommelier?: () => void;
}

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({
  isOpen,
  onClose,
  releases,
  unseenVersions,
  onTrySommelier,
}) => {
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

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[#1A1917]/55 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="whats-new-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[88vh] flex flex-col bg-[#FDFCFA] border border-[#E4E1D8] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-[#E4E1D8] flex items-start justify-between gap-3">
          <div>
            <h2
              id="whats-new-modal-title"
              className="font-serif text-xl sm:text-2xl font-semibold text-[#1A1917] tracking-tight leading-snug"
            >
              What&apos;s new in CellarSync
            </h2>
            <p className="text-xs text-[#57534E] mt-1">
              Recent improvements to your cellar, through {APP_VERSION_SHORT}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close What's New"
            className="min-h-11 min-w-11 -mr-2 -mt-1 flex items-center justify-center rounded-xl text-[#57534E] hover:text-[#1A1917] hover:bg-[#F5F4F0] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Release Notes List */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-3">
          {releases.map((release) => {
            const isNew = unseenVersions.has(release.version);
            return (
              <article
                key={release.version}
                className="bg-[#F5F4F0] border border-[#E4E1D8] rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-semibold text-[#6B1D2A]">
                      {release.version}
                    </span>
                    {isNew && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#E8EFE7] text-[#2F5233] border border-[#CADAC7]">
                        New
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="font-serif text-base font-semibold text-[#1A1917] leading-snug">
                    {release.title}
                  </h3>
                  <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                    {release.summary}
                  </p>
                </div>

                <ul className="space-y-1.5 pt-0.5">
                  {release.highlights.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-[#1A1917] leading-relaxed"
                    >
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#6B1D2A]/70 mt-1.5 shrink-0"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                {release.actionId === 'open-sommelier' && onTrySommelier && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={onTrySommelier}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#6B1D2A] bg-[#FDFCFA] hover:bg-[#6B1D2A]/5 border border-[#6B1D2A]/35 rounded-xl transition-colors cursor-pointer min-h-10"
                    >
                      <span>{release.actionLabel || 'Try Ask your cellar'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[#E4E1D8] bg-[#FDFCFA] pb-safe flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#6B1D2A] hover:bg-[#521520] rounded-xl transition-colors shadow-xs cursor-pointer min-h-11"
          >
            Back to cellar
          </button>
        </div>
      </div>
    </div>
  );
};
