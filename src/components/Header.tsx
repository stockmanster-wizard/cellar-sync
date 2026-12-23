/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { Plus, Wine, Download, Upload, Trash2, CheckCircle2, SlidersHorizontal, Layers, LogOut, Copy, Check, BookOpen } from 'lucide-react';
import { AuthUser } from '../types/auth';
import { APP_VERSION } from '../data/releases';

interface HeaderProps {
  currentTab: 'map' | 'inventory' | 'history' | 'audit';
  onSelectTab: (tab: 'map' | 'inventory' | 'history' | 'audit') => void;
  onOpenAddBottle: () => void;
  onLoadSeedData: () => void;
  onClearCellar: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonStr: string) => void;
  onOpenStorageManager?: () => void;
  onOpenSommelier?: () => void;
  hasUnreadUpdates?: boolean;
  onOpenWhatsNew?: () => void;
  currentUser?: AuthUser | null;
  onLogOut?: () => void;
  activeCount: number;
  consumedCount: number;
  stagingCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  onOpenAddBottle,
  onLoadSeedData,
  onClearCellar,
  onExportBackup,
  onImportBackup,
  onOpenStorageManager,
  onOpenSommelier,
  hasUnreadUpdates,
  onOpenWhatsNew,
  currentUser,
  onLogOut,
  activeCount,
  consumedCount,
  stagingCount,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [showClearConfirmModal, setShowClearConfirmModal] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        onImportBackup(content);
        setMenuOpen(false);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyUid = () => {
    if (!currentUser?.uid) return;
    navigator.clipboard?.writeText(currentUser.uid).catch(() => {});
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 1800);
  };

  const showValidPhoto = Boolean(currentUser?.photoURL && !avatarFailed);
  const providerLabel = currentUser?.provider === 'password' ? 'Account User ID' : 'Google User ID';

  const getMonogramInitials = (name?: string, email?: string): string => {
    if (name && name.trim()) {
      const parts = name.trim().split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      }
      if (parts.length === 1 && parts[0].length >= 2) {
        return parts[0].slice(0, 2).toUpperCase();
      }
      if (parts.length === 1) {
        return parts[0][0].toUpperCase();
      }
    }
    if (email && email.trim()) {
      const local = email.split('@')[0].replace(/[^a-zA-Z]/g, '');
      if (local.length >= 2) return local.slice(0, 2).toUpperCase();
      if (local.length === 1) return local.toUpperCase();
    }
    return 'CS';
  };

  const monogram = getMonogramInitials(currentUser?.displayName, currentUser?.email);

  return (
    <header className="sticky top-0 z-30 w-full bg-[#FDFCFA] border-b border-[#E4E1D8]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4 md:gap-6">
        
        {/* Zone 1: Brand Wordmark & Cellar Indicator */}
        <div className="flex items-center gap-2.5 min-w-0 shrink">
          <div className="w-8 h-8 rounded-xl bg-[#6B1D2A] flex items-center justify-center text-white shadow-xs shrink-0">
            <Wine className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center">
              <span className="font-serif text-lg sm:text-xl font-semibold tracking-tight text-[#1A1917] truncate leading-none">
                CellarSync
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#57534E] whitespace-nowrap leading-none mt-1">
              <span className="tabular-nums font-semibold text-[#1A1917]">{activeCount}</span> in racks
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-semibold text-[#1A1917]">{stagingCount}</span> staging
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-semibold text-[#1A1917]">{consumedCount}</span> drunk
            </div>
          </div>
        </div>

        {/* Zone 2: Navigation Links (Desktop >= 1024px lg breakpoint; Mobile & Tablet use bottom tab bar) */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 p-1 bg-[#F5F4F0] border border-[#E4E1D8] rounded-xl shrink-0">
          <button
            onClick={() => onSelectTab('map')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentTab === 'map'
                ? 'bg-[#FDFCFA] text-[#1A1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1A1917]'
            }`}
          >
            Cellar Map
          </button>
          <button
            onClick={() => onSelectTab('inventory')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentTab === 'inventory'
                ? 'bg-[#FDFCFA] text-[#1A1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1A1917]'
            }`}
          >
            Inventory (<span className="tabular-nums">{activeCount + stagingCount}</span>)
          </button>
          <button
            onClick={() => onSelectTab('history')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentTab === 'history'
                ? 'bg-[#FDFCFA] text-[#1A1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1A1917]'
            }`}
          >
            Tasting Log (<span className="tabular-nums">{consumedCount}</span>)
          </button>
        </nav>

        {/* Zone 3: Primary Action, Cellar Tools & Compact Profile Avatar */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onOpenSommelier && (
            <button
              type="button"
              onClick={onOpenSommelier}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1A1917] bg-[#FDFCFA] hover:bg-[#F5F4F0] border border-[#E4E1D8] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-10 cursor-pointer"
              title="Open Cellar Pull Sheet (⌘K)"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#6B1D2A] shrink-0" />
              <span>Ask your cellar…</span>
              <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#57534E] bg-[#F5F4F0] border border-[#E4E1D8] rounded">
                ⌘K
              </kbd>
            </button>
          )}

          <button
            onClick={onOpenAddBottle}
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white bg-[#6B1D2A] hover:bg-[#521520] rounded-xl transition-colors shadow-xs active:scale-95 whitespace-nowrap shrink-0 min-h-11 sm:min-h-10 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-white shrink-0" />
            <span>Add Bottle</span>
          </button>

          {/* Options Dropdown Menu */}
          <div className="relative shrink-0">
            <button
              onClick={() => {
                setMenuOpen(!menuOpen);
                setProfileOpen(false);
              }}
              className="p-2 text-[#57534E] hover:text-[#1A1917] hover:bg-[#F5F4F0] rounded-xl transition-colors min-h-11 min-w-11 sm:min-h-10 sm:min-w-10 flex items-center justify-center border border-[#E4E1D8] bg-[#FDFCFA] cursor-pointer"
              title="Cellar Tools & Settings"
              aria-label="Cellar Tools"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 mt-2 w-60 max-w-[calc(100vw-1.5rem)] bg-[#FDFCFA] rounded-2xl shadow-xl border border-[#E4E1D8] py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-3.5 py-2 text-[11px] font-semibold text-[#57534E] tracking-wider uppercase border-b border-[#E4E1D8]">
                    Cellar Tools
                  </div>
                  
                  <button
                    onClick={() => {
                      onLoadSeedData();
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[#1A1917] hover:bg-[#F5F4F0] transition-colors text-left cursor-pointer"
                  >
                    <Wine className="w-4 h-4 text-[#6B1D2A] shrink-0" />
                    <div>
                      <div className="font-medium">Load Sample Cellar</div>
                      <div className="text-[11px] text-[#57534E]">Add sample bottles & notes</div>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      onSelectTab('audit');
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[#1A1917] hover:bg-[#F5F4F0] transition-colors text-left cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div>
                      <div className="font-medium">Cellar check</div>
                      <div className="text-[11px] text-[#57534E]">Match physical rack to app</div>
                    </div>
                  </button>

                  {onOpenStorageManager && (
                    <button
                      onClick={() => {
                        onOpenStorageManager();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[#1A1917] hover:bg-[#F5F4F0] transition-colors text-left cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-[#57534E] shrink-0" />
                      <div>
                        <div className="font-medium">Manage Storage Units</div>
                        <div className="text-[11px] text-[#57534E]">Add, resize, or organize racks</div>
                      </div>
                    </button>
                  )}

                  <div className="my-1 border-t border-[#E4E1D8]" />

                  <button
                    onClick={() => {
                      onExportBackup();
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[#1A1917] hover:bg-[#F5F4F0] transition-colors text-left cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#57534E] shrink-0" />
                    <span>Export JSON Backup</span>
                  </button>

                  <button
                    onClick={() => {
                      fileInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-[#1A1917] hover:bg-[#F5F4F0] transition-colors text-left cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-[#57534E] shrink-0" />
                    <span>Import JSON Backup</span>
                  </button>

                  <div className="my-1 border-t border-[#E4E1D8]" />

                  <button
                    onClick={() => {
                      setShowClearConfirmModal(true);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-red-700 hover:bg-red-50 transition-colors text-left cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 text-red-600 shrink-0" />
                    <span>Clear Cellar to Empty</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* User Profile Avatar & Dropdown */}
          <div className="relative shrink-0">
            <button
              onClick={() => {
                setProfileOpen(!profileOpen);
                setMenuOpen(false);
              }}
              className="relative p-1 text-[#1A1917] rounded-xl transition-colors cursor-pointer border border-[#E4E1D8] hover:border-[#CFCAC0] bg-[#FDFCFA] hover:bg-[#F5F4F0] flex items-center justify-center min-h-11 min-w-11 sm:min-h-10 sm:min-w-10"
              title={currentUser ? `${currentUser.displayName} (${currentUser.email})` : 'User Profile'}
              aria-label="User Profile"
            >
              {showValidPhoto ? (
                <img
                  src={currentUser!.photoURL}
                  alt={currentUser!.displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-7 h-7 rounded-lg object-cover border border-[#E4E1D8]"
                />
              ) : (
                <div className="w-7 h-7 rounded-lg bg-[#1A1917] text-[#FDFCFA] font-serif font-semibold text-xs flex items-center justify-center tracking-tight shadow-xs select-none">
                  {monogram}
                </div>
              )}
              {hasUnreadUpdates && (
                <span
                  aria-label="Unread updates"
                  className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#6B1D2A] ring-2 ring-[#FDFCFA]"
                />
              )}
            </button>

            {profileOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setProfileOpen(false)}
                />
                <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-[#FDFCFA] rounded-2xl shadow-xl border border-[#E4E1D8] p-3.5 z-50 animate-in fade-in zoom-in-95 duration-150 space-y-3">
                  {/* Name & Email Header */}
                  <div className="flex items-center gap-3 pb-3 border-b border-[#E4E1D8]">
                    {showValidPhoto ? (
                      <img
                        src={currentUser!.photoURL}
                        alt={currentUser!.displayName}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="w-10 h-10 rounded-xl object-cover border border-[#E4E1D8] shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-[#1A1917] text-[#FDFCFA] font-serif font-semibold text-sm flex items-center justify-center shrink-0 tracking-tight shadow-xs select-none">
                        {monogram}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#1A1917] truncate">
                        {currentUser?.displayName || 'Cellar Sommelier'}
                      </div>
                      <div className="text-[11px] text-[#57534E] font-mono truncate">
                        {currentUser?.email || 'authenticated'}
                      </div>
                      <div className="text-[11px] text-[#57534E] mt-0.5">
                        {currentUser?.provider === 'password' ? 'Signed in with Email' : 'Signed in with Google'}
                      </div>
                    </div>
                  </div>

                  {/* User ID Section */}
                  <div className="bg-[#F5F4F0] border border-[#E4E1D8] rounded-xl p-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#57534E] uppercase tracking-wider">
                        {providerLabel}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyUid}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#57534E] hover:text-[#1A1917] transition-colors cursor-pointer"
                        title="Copy User ID"
                      >
                        {copiedUid ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-700" />
                            <span className="text-emerald-800">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#1A1917] break-all select-all leading-snug">
                      {currentUser?.uid || '—'}
                    </div>
                  </div>

                  {/* Cellar Summary */}
                  <div className="text-xs text-[#57534E] px-1 space-y-1">
                    <div className="flex justify-between">
                      <span>Account Name:</span>
                      <span className="font-semibold text-[#1A1917] truncate max-w-[140px]">
                        {currentUser?.displayName || '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total In Cellar:</span>
                      <span className="font-semibold text-[#1A1917] font-mono tabular-nums">
                        {activeCount + stagingCount} bottles
                      </span>
                    </div>
                  </div>

                  {onLogOut && (
                    <div className="pt-2 border-t border-[#E4E1D8]">
                      <button
                        onClick={() => {
                          setProfileOpen(false);
                          onLogOut();
                        }}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-xl transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-red-600" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  )}

                  {/* Release Version Footer */}
                  <div className="pt-2 border-t border-[#E4E1D8]">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenWhatsNew?.();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-[11px] text-[#57534E] hover:text-[#1A1917] hover:bg-[#F5F4F0] transition-colors cursor-pointer"
                      title={`Live Build Version: Live Cloud Sync — Single Source of Truth (${APP_VERSION})`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#1A1917]">
                        <span>What&apos;s new</span>
                        <span aria-hidden="true" className="text-[#57534E]">·</span>
                        <span className="font-mono font-semibold text-[#6B1D2A]">
                          {APP_VERSION}
                        </span>
                      </span>
                      {hasUnreadUpdates && (
                        <span className="w-2 h-2 rounded-full bg-[#6B1D2A] shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".json,application/json"
            className="hidden"
          />
        </div>
      </div>

      {/* Clear Cellar Confirmation Modal */}
      {showClearConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1917]/60 animate-in fade-in duration-200">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-cellar-modal-title"
            className="bg-[#FDFCFA] rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-[#E4E1D8] space-y-4"
          >
            <div className="w-10 h-10 rounded-2xl bg-red-100 flex items-center justify-center text-red-700">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h3 id="clear-cellar-modal-title" className="font-serif text-lg font-semibold text-[#1A1917]">
                Clear Entire Cellar?
              </h3>
              <p className="text-xs text-[#57534E] mt-1.5 leading-relaxed">
                This will permanently delete all bottles from your cellar inventory. Your racks will be completely empty.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClearConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[#1A1917] bg-[#F5F4F0] hover:bg-[#EAE7DF] border border-[#E4E1D8] rounded-xl transition-colors cursor-pointer min-h-10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearCellar();
                  setShowClearConfirmModal(false);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-red-700 hover:bg-red-800 rounded-xl shadow-xs transition-colors cursor-pointer min-h-10"
              >
                Yes, Clear Cellar
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
