/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import { useCellarStore, CellarStore, SYNC_STATUS_EVENT, SyncStatus } from './services/cellarStore';
import { Bottle, SlotId, WineStyle, WINE_STYLES, SOMMELIER_WINE_STYLE_ORDER, formatSlotLabel, normalizeWineStyle, isSlotInUnit, getUnitSlotPrefix, parseSlotCoordinates, getBottleMaturity, getMatchingCellarStock, DrinkingWindowMaturityStatus } from './types/cellar';
import { Header } from './components/Header';
import { RackGrid } from './components/RackGrid';
import { StagingShelf } from './components/StagingShelf';
import { BottleActionSheet } from './components/BottleActionSheet';
import { InventoryView } from './components/InventoryView';
import { HistoryView } from './components/HistoryView';
import { SplashScreen } from './components/SplashScreen';
import { SommelierDrawer } from './components/SommelierDrawer';
import { WhatsNewModal } from './components/WhatsNewModal';
import { APP_VERSION, LAST_SEEN_VERSION_KEY, RELEASES, ReleaseNote, getReleasesSince } from './data/releases';

const LogConsumptionModal = lazy(() => import('./components/LogConsumptionModal').then((m) => ({ default: m.LogConsumptionModal })));
const AddBottleModal = lazy(() => import('./components/AddBottleModal').then((m) => ({ default: m.AddBottleModal })));
const MoveBottleModal = lazy(() => import('./components/MoveBottleModal').then((m) => ({ default: m.MoveBottleModal })));
const EditBottleModal = lazy(() => import('./components/EditBottleModal').then((m) => ({ default: m.EditBottleModal })));
const AuditModal = lazy(() => import('./components/AuditModal').then((m) => ({ default: m.AuditModal })));
const StorageManagerModal = lazy(() => import('./components/StorageManagerModal').then((m) => ({ default: m.StorageManagerModal })));
import { CellarHeaderShell } from './components/cellar/CellarHeaderShell';
import { StorageSegmentedTabs } from './components/cellar/StorageSegmentedTabs';
import { SlideDownLegendDrawer } from './components/cellar/SlideDownLegendDrawer';
import { FilterTrack, FilterDropdownPill } from './components/ui/WineCellarDesignSystem';
import { authService, AUTH_CHANGE_EVENT } from './services/authService';
import { AuthUser } from './types/auth';
import { 
  Wine, 
  Plus, 
  CheckCircle, 
  Layers, 
  Search, 
  LayoutGrid, 
  ListFilter, 
  History, 
  CheckCheck,
  MessageSquareText,
  ChevronRight,
  Info,
  SlidersHorizontal,
  RotateCcw,
  RefreshCw,
  X
} from 'lucide-react';

export interface PlacementQueue {
  wineData: Omit<Bottle, 'id' | 'addedAt' | 'status'>;
  total: number;
  placedCoordinates: Array<{ rackId: string; row: number; col: number; slotId: SlotId }>;
}

export default function App() {
  const {
    bottles,
    activeBottles,
    consumedBottles,
    rackABottles,
    rackBBottles,
    stagingBottles,
    storageUnits,
    activeRacks,
    stagingUnit,
    isHydrating,
    addBottle,
    addBottlesBatch,
    consumeBottle,
    unconsumeBottle,
    moveBottle,
    updateBottle,
    deleteBottle,
    seedSampleInventory,
    clearCellar,
    exportJSON,
    importJSON,
    addStorageUnit,
    updateStorageUnit,
    deleteStorageUnit,
  } = useCellarStore();

  // Authentication session state
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => authService.getCurrentUser());

  useEffect(() => {
    const handleAuth = (e: any) => {
      setCurrentUser(e.detail || null);
    };
    window.addEventListener(AUTH_CHANGE_EVENT, handleAuth);
    return () => window.removeEventListener(AUTH_CHANGE_EVENT, handleAuth);
  }, []);

  const handleLogOut = async () => {
    await authService.signOut();
    setCurrentUser(null);
    showToast('Logged out of cellar session');
  };

  // Navigation state
  const [currentTab, setCurrentTab] = useState<'map' | 'inventory' | 'history' | 'audit'>('map');
  const [selectedRackId, setSelectedRackId] = useState<string>('all');

  // Search & Filter state for map view
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWindow, setSelectedWindow] = useState<DrinkingWindowMaturityStatus | 'all'>('all');
  const [selectedStyle, setSelectedStyle] = useState<WineStyle | 'all'>('all');
  const [selectedVarietal, setSelectedVarietal] = useState<string>('all');
  const [isLegendOpen, setIsLegendOpen] = useState(false);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [initialSlotForAdd, setInitialSlotForAdd] = useState<SlotId | null>(null);

  const [inspectingBottle, setInspectingBottle] = useState<Bottle | null>(null);
  const [consumingBottle, setConsumingBottle] = useState<Bottle | null>(null);
  const [movingBottle, setMovingBottle] = useState<Bottle | null>(null);
  const [editingBottle, setEditingBottle] = useState<Bottle | null>(null);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [isStorageModalOpen, setIsStorageModalOpen] = useState(false);
  const [editingStorageUnitId, setEditingStorageUnitId] = useState<string | null>(null);

  // Built-in Cellar Sommelier ("Cellar Pull Sheet") state
  const [isSommelierOpen, setIsSommelierOpen] = useState(false);
  const [sommelierInitialQuery, setSommelierInitialQuery] = useState('');
  const [sommelierFocusBottleId, setSommelierFocusBottleId] = useState<string | null>(null);
  const [sommelierRequestNonce, setSommelierRequestNonce] = useState(0);
  const [highlightedBottleIds, setHighlightedBottleIds] = useState<Set<string>>(() => new Set());

  // What's New catch-up & live stale-tab update detector state
  const [unseenReleases, setUnseenReleases] = useState<ReleaseNote[]>([]);
  const [hasUnreadUpdates, setHasUnreadUpdates] = useState(false);
  const [isWhatsNewOpen, setIsWhatsNewOpen] = useState(false);
  const [whatsNewModalReleases, setWhatsNewModalReleases] = useState<ReleaseNote[]>(() => RELEASES.slice(0, 4));
  const [whatsNewModalUnseenVersions, setWhatsNewModalUnseenVersions] = useState<Set<string>>(() => new Set());
  const evaluatedUpdatesUidRef = useRef<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const lastHealthCheckRef = useRef<number>(0);

  useEffect(() => {
    if (!currentUser) {
      evaluatedUpdatesUidRef.current = null;
      setHasUnreadUpdates(false);
      setUnseenReleases([]);
      return;
    }
    if (isHydrating) return;
    if (evaluatedUpdatesUidRef.current === currentUser.uid) return;
    evaluatedUpdatesUidRef.current = currentUser.uid;

    let lastSeen: string | null = null;
    try {
      lastSeen = localStorage.getItem(LAST_SEEN_VERSION_KEY);
    } catch {
      lastSeen = null;
    }

    if (lastSeen === null) {
      if (bottles.length > 0) {
        const pending = getReleasesSince(null);
        setUnseenReleases(pending);
        setHasUnreadUpdates(pending.length > 0);
      } else {
        try {
          localStorage.setItem(LAST_SEEN_VERSION_KEY, APP_VERSION);
        } catch {
          // Ignore storage errors in restricted contexts
        }
        setUnseenReleases([]);
        setHasUnreadUpdates(false);
      }
      return;
    }

    const pending = getReleasesSince(lastSeen);
    setUnseenReleases(pending);
    setHasUnreadUpdates(pending.length > 0);
  }, [currentUser, isHydrating, bottles.length]);

  useEffect(() => {
    if (!currentUser || updateAvailable) return;

    const checkForUpdate = async () => {
      const now = Date.now();
      if (now - lastHealthCheckRef.current < 60_000) return;
      lastHealthCheckRef.current = now;

      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.appVersion && data.appVersion !== APP_VERSION) {
          setUpdateAvailable(true);
        }
      } catch {
        // Ignore transient network failures
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate();
      }
    };

    const handleFocus = () => {
      void checkForUpdate();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [currentUser, updateAvailable]);

  const markUpdatesSeen = () => {
    try {
      localStorage.setItem(LAST_SEEN_VERSION_KEY, APP_VERSION);
    } catch {
      // Ignore storage errors
    }
    setHasUnreadUpdates(false);
    setUnseenReleases([]);
  };

  const handleOpenWhatsNewFromPill = () => {
    const toShow = unseenReleases.length > 0 ? unseenReleases : RELEASES.slice(0, 4);
    setWhatsNewModalReleases(toShow);
    setWhatsNewModalUnseenVersions(new Set(unseenReleases.map((r) => r.version)));
    markUpdatesSeen();
    setIsWhatsNewOpen(true);
  };

  const handleOpenWhatsNewFromMenu = () => {
    setWhatsNewModalReleases(RELEASES.slice(0, 4));
    setWhatsNewModalUnseenVersions(new Set(unseenReleases.map((r) => r.version)));
    markUpdatesSeen();
    setIsWhatsNewOpen(true);
  };

  const handleDismissWhatsNewPill = () => {
    markUpdatesSeen();
  };

  const handleTrySommelierFromWhatsNew = () => {
    setIsWhatsNewOpen(false);
    handleOpenSommelier();
  };

  const handleOpenSommelier = () => {
    setSommelierInitialQuery('');
    setSommelierFocusBottleId(null);
    setIsSommelierOpen(true);
  };

  const handleCloseSommelier = () => {
    setIsSommelierOpen(false);
    setHighlightedBottleIds(new Set());
  };

  // Cmd+K / Ctrl+K shortcut to toggle Cellar Pull Sheet
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isSommelierOpen) {
          handleCloseSommelier();
        } else {
          handleOpenSommelier();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSommelierOpen]);

  const handlePairBottle = (bottle: Bottle) => {
    const vintageStr = bottle.vintage === 'NV' ? 'NV' : String(bottle.vintage);
    const label = `${vintageStr} ${bottle.producer}${bottle.wineName ? ` ${bottle.wineName}` : ''}`;
    setSommelierInitialQuery(`Best food pairings and serving advice for my ${label}`);
    setSommelierFocusBottleId(bottle.id);
    setSommelierRequestNonce((n) => n + 1);
    setIsSommelierOpen(true);
  };

  const handleLocateBottleFromSommelier = (bottle: Bottle) => {
    setCurrentTab('map');
    if (bottle.slotId) {
      const matchUnit = activeRacks.find((r) => isSlotInUnit(bottle.slotId, r));
      if (matchUnit && selectedRackId !== 'all' && selectedRackId !== matchUnit.id) {
        setSelectedRackId(matchUnit.id);
      } else if (bottle.slotId.startsWith('S-') && selectedRackId !== 'all' && selectedRackId !== 'staging') {
        setSelectedRackId('staging');
      }
    }
    setHighlightedBottleIds(new Set([bottle.id]));
  };

  // Toast notification state (with optional interactive Undo action)
  const [toastState, setToastState] = useState<{
    message: string;
    undoBottleId?: string;
  } | null>(null);

  const showToast = (msg: string, undoBottleId?: string) => {
    setToastState({ message: msg, undoBottleId });
    const duration = undoBottleId ? 5000 : 3200;
    setTimeout(() => {
      setToastState((prev) => (prev?.message === msg ? null : prev));
    }, duration);
  };

  // Cloud sync status state (quota-exceeded / offline banner)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => CellarStore.getSyncStatus());
  const [syncBannerDismissed, setSyncBannerDismissed] = useState(false);
  const lastSyncStateRef = useRef<SyncStatus['state']>(syncStatus.state);

  useEffect(() => {
    const handleSyncStatus = (e: Event) => {
      const next = (e as CustomEvent<SyncStatus>).detail || CellarStore.getSyncStatus();
      if (next.state === 'synced' || next.state !== lastSyncStateRef.current) {
        setSyncBannerDismissed(false);
      }
      lastSyncStateRef.current = next.state;
      setSyncStatus(next);
    };
    window.addEventListener(SYNC_STATUS_EVENT, handleSyncStatus);
    return () => window.removeEventListener(SYNC_STATUS_EVENT, handleSyncStatus);
  }, []);

  useEffect(() => {
    const handleSyncError = () => {
      showToast('Saved locally, but cloud sync failed. Check connection or photo size.');
    };
    window.addEventListener('cellarsync_sync_error', handleSyncError);
    return () => window.removeEventListener('cellarsync_sync_error', handleSyncError);
  }, []);

  // Sequential Multi-Bottle Placement Queue state
  const [placementQueue, setPlacementQueue] = useState<PlacementQueue | null>(null);

  // Map of slots currently reserved/queued in active placement mode
  const queuedSlotsMap = useMemo(() => {
    if (!placementQueue) return undefined;
    const map = new Map<SlotId, { bottle: Omit<Bottle, 'id' | 'addedAt' | 'status'>; queueIndex: number }>();
    placementQueue.placedCoordinates.forEach((coord, idx) => {
      map.set(coord.slotId, {
        bottle: placementQueue.wineData,
        queueIndex: idx + 1,
      });
    });
    return map;
  }, [placementQueue]);

  // Occupied slot IDs set for fast checking (including currently queued placement slots)
  const occupiedSlotIds = useMemo(() => {
    const set = new Set<SlotId>();
    activeBottles.forEach((b) => {
      if (b.slotId) set.add(b.slotId);
    });
    if (placementQueue) {
      placementQueue.placedCoordinates.forEach((c) => set.add(c.slotId));
    }
    return set;
  }, [activeBottles, placementQueue]);

  // Only styles currently present in the active cellar inventory, sorted in sommelier tasting order
  const inventoryStyles = useMemo(() => {
    const styleCountMap = new Map<WineStyle, number>();
    activeBottles.forEach((b) => {
      const normalized = normalizeWineStyle(b.style);
      styleCountMap.set(normalized, (styleCountMap.get(normalized) || 0) + 1);
    });

    return SOMMELIER_WINE_STYLE_ORDER
      .filter((style) => (styleCountMap.get(style) || 0) > 0)
      .map((style) => {
        const meta = WINE_STYLES[style] || WINE_STYLES['Medium-Bodied Red Wine'];
        return {
          style,
          count: styleCountMap.get(style) || 0,
          label: meta.label,
          shortLabel: meta.shortLabel,
          dotColor: meta.dotColor,
          sublabel: meta.sublabel,
        };
      });
  }, [activeBottles]);

  // Dynamically compute varietals in active cellar inventory
  const uniqueVarietalsInCellar = useMemo(() => {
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

  const varietalOptions = useMemo(() => {
    return [
      { value: 'all', label: 'All', count: activeBottles.length },
      ...uniqueVarietalsInCellar.map((iv) => ({
        value: iv.varietal,
        label: iv.varietal,
        count: iv.count,
      })),
    ];
  }, [activeBottles.length, uniqueVarietalsInCellar]);

  const windowCount = selectedWindow === 'all' ? activeBottles.length : maturityCounts[selectedWindow] || 0;
  const styleCount =
    selectedStyle === 'all'
      ? activeBottles.length
      : inventoryStyles.find((s) => s.style === selectedStyle)?.count || 0;
  const varietalCount =
    selectedVarietal === 'all'
      ? activeBottles.length
      : uniqueVarietalsInCellar.find((v) => v.varietal === selectedVarietal)?.count || 0;

  // If selected style filter is no longer in inventory, reset to 'all'
  useEffect(() => {
    if (selectedStyle !== 'all' && !inventoryStyles.some((item) => item.style === selectedStyle)) {
      setSelectedStyle('all');
    }
  }, [inventoryStyles, selectedStyle]);

  // If selected varietal filter is no longer in inventory, reset to 'all'
  useEffect(() => {
    if (selectedVarietal !== 'all' && !uniqueVarietalsInCellar.some((v) => v.varietal === selectedVarietal)) {
      setSelectedVarietal('all');
    }
  }, [uniqueVarietalsInCellar, selectedVarietal]);

  // Multi-bottle batch commit
  const commitPlacementBatch = (
    wineData: Omit<Bottle, 'id' | 'addedAt' | 'status'>,
    placed: Array<{ rackId: string; row: number; col: number; slotId: SlotId }>,
    stagingCount = 0
  ) => {
    const itemsToSave: Array<Omit<Bottle, 'id' | 'addedAt' | 'status'> & { slotId?: SlotId }> = [];

    // Cellar placed bottles
    placed.forEach((p) => {
      itemsToSave.push({
        ...wineData,
        slotId: p.slotId,
      });
    });

    // Overflow bottles sent to Staging Shelf
    for (let i = 0; i < stagingCount; i++) {
      itemsToSave.push({
        ...wineData,
        slotId: undefined,
      });
    }

    addBottlesBatch(itemsToSave);
    setPlacementQueue(null);

    const wineTitle = `${wineData.vintage === 'NV' ? 'NV' : wineData.vintage} ${wineData.producer}${wineData.wineName ? ` · ${wineData.wineName}` : ''}`;
    if (stagingCount > 0 && placed.length > 0) {
      showToast(`Placed ${placed.length} bottle${placed.length > 1 ? 's' : ''} in cellar and sent ${stagingCount} to Staging Shelf (${wineTitle})`);
    } else if (stagingCount > 0) {
      showToast(`Sent ${stagingCount} bottle${stagingCount > 1 ? 's' : ''} to Staging Shelf (${wineTitle})`);
    } else {
      showToast(`Successfully placed all ${placed.length} bottles in cellar (${wineTitle})`);
    }
  };

  const handleAutoFillContiguous = () => {
    if (!placementQueue) return;
    const remaining = placementQueue.total - placementQueue.placedCoordinates.length;
    if (remaining <= 0) return;

    const alreadyPlacedSlotIds = new Set(placementQueue.placedCoordinates.map((c) => c.slotId));
    const newPlacements: Array<{ rackId: string; row: number; col: number; slotId: SlotId }> = [];

    // Search active racks: prioritize selected rack, then other active racks
    const targetRacks = selectedRackId !== 'all'
      ? [
          ...activeRacks.filter((r) => r.id === selectedRackId),
          ...activeRacks.filter((r) => r.id !== selectedRackId),
        ]
      : [...activeRacks];

    for (const rack of targetRacks) {
      if (newPlacements.length >= remaining) break;
      const rackPrefix = getUnitSlotPrefix(rack);

      for (let r = 1; r <= rack.rows; r++) {
        if (newPlacements.length >= remaining) break;
        const rowStr = r < 10 ? `0${r}` : `${r}`;

        for (let c = 1; c <= rack.columns; c++) {
          if (newPlacements.length >= remaining) break;
          const colStr = c < 10 ? `0${c}` : `${c}`;
          const slotId = `${rackPrefix}-R${rowStr}-C${colStr}`;

          const isOccupied = occupiedSlotIds.has(slotId) || alreadyPlacedSlotIds.has(slotId);
          if (!isOccupied) {
            newPlacements.push({
              rackId: rack.id,
              row: r,
              col: c,
              slotId,
            });
            alreadyPlacedSlotIds.add(slotId);
          }
        }
      }
    }

    const allPlaced = [...placementQueue.placedCoordinates, ...newPlacements];
    const stillNeeded = placementQueue.total - allPlaced.length;

    commitPlacementBatch(placementQueue.wineData, allPlaced, stillNeeded > 0 ? stillNeeded : 0);
  };

  const handleSendRestToStaging = () => {
    if (!placementQueue) return;
    const remaining = placementQueue.total - placementQueue.placedCoordinates.length;
    commitPlacementBatch(placementQueue.wineData, placementQueue.placedCoordinates, Math.max(0, remaining));
  };

  // Handlers
  const handleSlotClick = (slotId: SlotId, existingBottle?: Bottle) => {
    if (placementQueue) {
      // 1. Deselect if slot was selected in current queue (Undo)
      const queuedIdx = placementQueue.placedCoordinates.findIndex((c) => c.slotId === slotId);
      if (queuedIdx !== -1) {
        const updated = placementQueue.placedCoordinates.filter((_, idx) => idx !== queuedIdx);
        setPlacementQueue({
          ...placementQueue,
          placedCoordinates: updated,
        });
        showToast(`Deselected slot ${formatSlotLabel(slotId, storageUnits)} (Undo)`);
        return;
      }

      // 2. Alert if target slot has an existing bottle
      if (existingBottle) {
        showToast(`Slot ${formatSlotLabel(slotId, storageUnits)} is already occupied`);
        return;
      }

      // 3. Append to placementQueue
      const parsed = parseSlotCoordinates(slotId);
      const matchedUnit = activeRacks.find((r) => isSlotInUnit(slotId, r));
      if (!parsed || !matchedUnit) {
        showToast('Please select an open slot within a storage rack');
        return;
      }

      const newCoord = {
        rackId: matchedUnit.id,
        row: parsed.row,
        col: parsed.col,
        slotId,
      };
      const nextPlaced = [...placementQueue.placedCoordinates, newCoord];

      if (nextPlaced.length >= placementQueue.total) {
        commitPlacementBatch(placementQueue.wineData, nextPlaced, 0);
      } else {
        setPlacementQueue({
          ...placementQueue,
          placedCoordinates: nextPlaced,
        });
        const remaining = placementQueue.total - nextPlaced.length;
        showToast(`Placed bottle #${nextPlaced.length} in ${formatSlotLabel(slotId, storageUnits)} (${remaining} remaining)`);
      }
      return;
    }

    if (existingBottle) {
      setInspectingBottle(existingBottle);
    } else {
      setInitialSlotForAdd(slotId);
      setIsAddModalOpen(true);
    }
  };

  const handleEmptySlotAdd = (slotId: SlotId) => {
    if (placementQueue) {
      handleSlotClick(slotId);
      return;
    }
    setInitialSlotForAdd(slotId);
    setIsAddModalOpen(true);
  };

  const handleAddBottleSave = (data: any, quantity = 1) => {
    if (quantity <= 1) {
      const created = addBottle(data);
      showToast(`Added ${created.producer} to ${created.slotId ? formatSlotLabel(created.slotId, storageUnits) : 'Staging Shelf'}`);
      if (created.slotId) {
        const matchUnit = activeRacks.find((r) => isSlotInUnit(created.slotId, r));
        if (matchUnit && selectedRackId !== 'all' && selectedRackId !== matchUnit.id) {
          setSelectedRackId(matchUnit.id);
        }
      }
      return;
    }

    // Multi-bottle placement mode
    const placedCoords: Array<{ rackId: string; row: number; col: number; slotId: SlotId }> = [];
    if (data.slotId) {
      const parsed = parseSlotCoordinates(data.slotId);
      const matchedUnit = activeRacks.find((r) => isSlotInUnit(data.slotId, r));
      if (parsed && matchedUnit) {
        placedCoords.push({
          rackId: matchedUnit.id,
          row: parsed.row,
          col: parsed.col,
          slotId: data.slotId,
        });
        if (selectedRackId !== 'all' && selectedRackId !== matchedUnit.id) {
          setSelectedRackId(matchedUnit.id);
        }
      }
    }

    setCurrentTab('map');
    setPlacementQueue({
      wineData: data,
      total: quantity,
      placedCoordinates: placedCoords,
    });

    const wineTitle = `${data.vintage === 'NV' ? 'NV' : data.vintage} ${data.producer}${data.wineName ? ` · ${data.wineName}` : ''}`;
    const remaining = quantity - placedCoords.length;
    showToast(`Placing bottle ${placedCoords.length + 1} of ${quantity}: ${wineTitle} (${remaining} remaining)`);
  };

  const handleConfirmConsumption = (
    bottleId: string,
    evaluation: { date: string; rating: number | null; tastingNotes: string }
  ) => {
    const consumed = consumeBottle(bottleId, evaluation);
    setConsumingBottle(null);
    if (consumed) {
      showToast('Logged to Tasting Archive. Slot cleared.', consumed.id);
    }
  };

  const handleAuditMarkDrunk = (bottleId: string) => {
    const consumed = consumeBottle(bottleId, {
      date: new Date().toISOString().slice(0, 10),
      rating: null,
      tastingNotes: '',
    });
    if (consumed) {
      showToast('Logged to Tasting Archive. Slot cleared.', consumed.id);
    }
  };

  const handleRestore = (bottleId: string) => {
    // Smart restore: returns to original rack slot if free, else first open Staging Shelf slot
    const restored = unconsumeBottle(bottleId);
    if (restored) {
      setToastState(null);
      showToast(
        `Restored ${restored.producer} to ${
          restored.slotId ? formatSlotLabel(restored.slotId, storageUnits) : 'Staging Shelf'
        }`
      );
    }
  };

  const handleMoveConfirm = (bottleId: string, newSlotId: SlotId) => {
    const result = moveBottle(bottleId, newSlotId);
    if (result.success) {
      if (result.displacedBottle) {
        showToast(`Moved bottle and swapped with ${result.displacedBottle.producer}`);
      } else {
        showToast(`Bottle relocated to ${formatSlotLabel(newSlotId)}`);
      }
    }
  };

  const handleEditConfirm = (bottleId: string, updates: Partial<Bottle>) => {
    const updated = updateBottle(bottleId, updates);
    if (!updated) {
      showToast('Could not save bottle changes — please try again');
      return;
    }
    showToast('Bottle details updated successfully');
  };

  const handleUpdateCellarNotes = (bottleId: string, cellarNotes: string) => {
    const updated = updateBottle(bottleId, {
      cellarNotes: cellarNotes.trim() || undefined,
    });
    if (!updated) {
      showToast('Could not save cellar notes — please try again');
      return;
    }
    if (inspectingBottle && inspectingBottle.id === bottleId) {
      setInspectingBottle(updated);
    }
    showToast('Cellar notes saved');
  };

  const handleUpdateConsumptionReview = (
    bottleId: string,
    review: { date: string; rating: number | null; tastingNotes: string }
  ) => {
    const updated = updateBottle(bottleId, {
      consumption: review,
      rating: review.rating ?? undefined,
      tastingNotes: review.tastingNotes || undefined,
    });
    if (!updated) {
      showToast('Could not update tasting review — please try again');
      return;
    }
    if (inspectingBottle && inspectingBottle.id === bottleId) {
      setInspectingBottle(updated);
    }
    showToast('Tasting review updated');
  };

  const handleUpdateBottlePhoto = (bottleId: string, newImageUrl: string) => {
    const updated = updateBottle(bottleId, { visualMode: 'photo', imageUrl: newImageUrl });
    if (!updated) {
      showToast('Could not update label photo — please try again');
      return;
    }
    if (inspectingBottle && inspectingBottle.id === bottleId) {
      setInspectingBottle(updated);
    }
    showToast('Wine label photo updated');
  };

  const handleRemoveBottlePhoto = (bottleId: string) => {
    const updated = updateBottle(bottleId, { visualMode: 'card', imageUrl: undefined });
    if (!updated) {
      showToast('Could not remove label photo — please try again');
      return;
    }
    if (inspectingBottle && inspectingBottle.id === bottleId) {
      setInspectingBottle(updated);
    }
    showToast('Switched to classic label card');
  };

  const handleDeleteBottle = (bottleId: string) => {
    deleteBottle(bottleId);
    showToast('Bottle removed from cellar');
  };

  const handleLoadSeedData = () => {
    seedSampleInventory();
    showToast('Loaded curated collection (15 bottles across racks and staging)');
  };

  const handleClearCellar = () => {
    clearCellar();
    showToast('Cellar cleared to empty state');
  };

  const handleExportBackup = () => {
    const jsonStr = exportJSON();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cellarsync-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON exported');
  };

  const handleImportBackup = (jsonStr: string) => {
    const ok = importJSON(jsonStr);
    if (ok) {
      showToast('Cellar inventory restored from backup');
    } else {
      showToast('Invalid cellar backup JSON format');
    }
  };

  const isCellarEmpty = activeBottles.length === 0;

  if (!currentUser) {
    return (
      <SplashScreen
        onAuthenticated={(user) => {
          setCurrentUser(user);
          showToast(`Welcome back, ${user.displayName}!`);
        }}
      />
    );
  }

  if (isHydrating) {
    return (
      <div className="min-h-screen w-full bg-[#F5F4F0] flex flex-col items-center justify-center text-[#1A1917]">
        <div className="w-8 h-8 rounded-full border-2 border-[#6B1D2A]/25 border-t-[#6B1D2A] animate-spin mb-3" />
        <p className="text-sm font-medium text-[#57534E]">Loading your cellar...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F5F4F0] flex flex-col text-[#1A1917] pb-24 sm:pb-28 lg:pb-12 selection:bg-[#6B1D2A]/15 selection:text-[#6B1D2A]">
      {/* 3-Zone Top Navigation Bar */}
      <Header
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (tab === 'audit') {
            setIsAuditModalOpen(true);
          } else {
            setCurrentTab(tab);
          }
        }}
        onOpenAddBottle={() => {
          setInitialSlotForAdd(null);
          setIsAddModalOpen(true);
        }}
        onLoadSeedData={handleLoadSeedData}
        onClearCellar={handleClearCellar}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onOpenStorageManager={() => {
          setEditingStorageUnitId(null);
          setIsStorageModalOpen(true);
        }}
        onOpenSommelier={handleOpenSommelier}
        hasUnreadUpdates={hasUnreadUpdates}
        onOpenWhatsNew={handleOpenWhatsNewFromMenu}
        currentUser={currentUser}
        onLogOut={handleLogOut}
        activeCount={activeBottles.length - stagingBottles.length}
        consumedCount={consumedBottles.length}
        stagingCount={stagingBottles.length}
      />

      {/* Main Responsive Canvas */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-1.5 sm:px-6 pt-1.5 pb-4 sm:py-5 space-y-2.5 sm:space-y-6">
        
        {/* Honest Cloud Sync Status Banner (Quota Exceeded / Offline) */}
        {(syncStatus.state === 'quota-exceeded' || syncStatus.state === 'offline') &&
          !syncBannerDismissed &&
          syncStatus.message && (
            <div
              role="status"
              aria-live="polite"
              className="bg-[#F8F3E8] border border-[#E6D6B5] text-[#5C4418] rounded-xl px-3.5 py-2 text-xs sm:text-sm flex items-center justify-between gap-2.5 shadow-2xs"
            >
              <p className="leading-snug min-w-0">{syncStatus.message}</p>
              <button
                type="button"
                onClick={() => setSyncBannerDismissed(true)}
                aria-label="Dismiss sync status banner"
                title="Dismiss"
                className="min-h-8 min-w-8 flex items-center justify-center text-[#5C4418]/75 hover:text-[#5C4418] hover:bg-[#E6D6B5]/40 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>
          )}

        {/* Quiet Dismissible What's New Catch-Up Strip */}
        {hasUnreadUpdates && !isWhatsNewOpen && (
          <div className="bg-[#FDFCFA] border border-[#E4E1D8] rounded-xl px-3.5 py-2 flex items-center justify-between gap-2.5 shadow-2xs">
            <p className="text-xs text-[#1A1917] leading-snug min-w-0">
              <span className="font-semibold">What&apos;s new in CellarSync</span>
              <span className="text-[#57534E]"> — Ask your cellar, Warm Editorial design &amp; more</span>
            </p>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleOpenWhatsNewFromPill}
                className="px-2.5 py-1.5 text-xs font-semibold text-[#6B1D2A] hover:bg-[#6B1D2A]/5 rounded-lg transition-colors whitespace-nowrap cursor-pointer min-h-9"
              >
                See what&apos;s new
              </button>
              <button
                type="button"
                onClick={handleDismissWhatsNewPill}
                aria-label="Dismiss what's new"
                title="Dismiss"
                className="min-h-9 min-w-9 flex items-center justify-center text-[#57534E] hover:text-[#1A1917] hover:bg-[#F5F4F0] rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Empty State Onboarding Hero (When First Loaded / Cleared) */}
        {isCellarEmpty && currentTab === 'map' && (
          <div className="bg-[#FDFCFA] rounded-3xl border border-[#E4E1D8] p-6 sm:p-8 shadow-xs relative overflow-hidden">
            <div className="max-w-2xl">
              <h1 className="text-2xl sm:text-3xl font-serif font-semibold text-[#1A1917] tracking-tight text-balance">
                Your cellar is empty
              </h1>
              <p className="text-sm text-[#57534E] mt-2 leading-relaxed">
                Scan a label or enter a bottle to place it on your rack.
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-5">
                <button
                  onClick={() => {
                    setInitialSlotForAdd(null);
                    setIsAddModalOpen(true);
                  }}
                  className="px-5 py-2.5 bg-[#6B1D2A] hover:bg-[#521520] text-white font-semibold text-xs rounded-xl shadow-xs flex items-center gap-2 transition-colors min-h-11 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-white" />
                  <span>Add First Bottle</span>
                </button>

                <button
                  onClick={handleLoadSeedData}
                  className="px-4 py-2.5 bg-[#F5F4F0] hover:bg-[#EAE7DF] border border-[#E4E1D8] text-[#1A1917] font-semibold text-xs rounded-xl flex items-center gap-2 transition-colors min-h-11 cursor-pointer"
                >
                  <Wine className="w-4 h-4 text-[#6B1D2A]" />
                  <span>Load Sample Cellar (15 Bottles)</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: CELLAR MAP VIEW (Dual 4x12 Racks + Staging Shelf) */}
        {currentTab === 'map' && (
          <div className="space-y-2.5 sm:space-y-6">

            {/* Sticky Multi-Bottle Placement Banner */}
            {placementQueue && placementQueue.placedCoordinates.length < placementQueue.total && (
              <div className="sticky top-2 z-40 bg-[#1A1917] text-[#FDFCFA] rounded-2xl shadow-xl border border-[#33302B] p-3 sm:p-4 animate-in slide-in-from-top-2 duration-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#6B1D2A] border border-[#8A2B3B] flex items-center justify-center shrink-0">
                      <Wine className="w-5 h-5 text-[#FDFCFA]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-[#F3D5D9] uppercase tracking-wider">
                          Placing bottle {placementQueue.placedCoordinates.length + 1} of {placementQueue.total}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#2C2A26] text-[#E4E1D8] border border-[#3D3A34] font-mono">
                          {placementQueue.total - placementQueue.placedCoordinates.length} remaining
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-[#FDFCFA] truncate max-w-md">
                        {placementQueue.wineData.vintage === 'NV' ? 'NV' : placementQueue.wineData.vintage} {placementQueue.wineData.producer}
                        {placementQueue.wineData.wineName ? ` · ${placementQueue.wineData.wineName}` : ''}
                        <span className="text-xs font-normal text-[#D6D3CD] ml-1.5">
                          ({placementQueue.wineData.varietal || placementQueue.wineData.style})
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAutoFillContiguous}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#6B1D2A] hover:bg-[#521520] text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Place in next open slots</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSendRestToStaging}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#2C2A26] hover:bg-[#3A3732] text-[#FDFCFA] border border-[#3D3A34] rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Send Rest to Staging</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPlacementQueue(null);
                        showToast('Placement cancelled');
                      }}
                      className="p-1.5 text-[#D6D3CD] hover:text-white hover:bg-[#2C2A26] rounded-lg transition-colors cursor-pointer"
                      title="Cancel placement"
                      aria-label="Cancel placement"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
            
            {/* 3-Tier Standardized Cellar Map Header */}
            <CellarHeaderShell
              searchInput={
                <div className="relative w-full">
                  <Search className="w-4 h-4 text-[#57534E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Highlight by wine, varietal, producer..."
                    aria-label="Search cellar"
                    className="w-full pl-9 pr-8 py-1.5 sm:py-2 text-base sm:text-sm bg-[#FDFCFA] border border-[#E4E1D8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6B1D2A] text-[#1A1917] placeholder:text-[#57534E] font-medium"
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
                  selectedId={selectedRackId}
                  onSelect={(id) => setSelectedRackId(id)}
                  showCapacity
                />
              }
              filterRibbon={
                <FilterTrack>
                  <FilterDropdownPill
                    label="Window"
                    value={selectedWindow}
                    count={windowCount}
                    options={windowOptions}
                    onSelect={(val) => setSelectedWindow(val as DrinkingWindowMaturityStatus | 'all')}
                  />
                  <FilterDropdownPill
                    label="Style"
                    value={selectedStyle}
                    count={styleCount}
                    options={wineFollyStyles}
                    onSelect={(val) => setSelectedStyle(val as WineStyle | 'all')}
                  />
                  <FilterDropdownPill
                    label="Varietal"
                    value={selectedVarietal}
                    count={varietalCount}
                    options={varietalOptions}
                    onSelect={(val) => setSelectedVarietal(val)}
                  />
                </FilterTrack>
              }
            />

            {/* Dynamic Storage Racks Display */}
            {selectedRackId === 'all' ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {activeRacks.map((rack) => (
                  <RackGrid
                    key={rack.id}
                    unit={rack}
                    bottles={activeBottles}
                    selectedSlotId={inspectingBottle?.slotId}
                    highlightStyle={selectedStyle}
                    highlightWindow={selectedWindow}
                    highlightVarietal={selectedVarietal}
                    searchQuery={searchQuery}
                    highlightedBottleIds={highlightedBottleIds}
                    queuedSlotsMap={queuedSlotsMap}
                    onSlotClick={handleSlotClick}
                    onEmptySlotTapToAdd={handleEmptySlotAdd}
                    onManageRack={(unit) => {
                      setEditingStorageUnitId(unit.id);
                      setIsStorageModalOpen(true);
                    }}
                  />
                ))}
              </div>
            ) : selectedRackId === 'staging' ? (
              null
            ) : (
              (() => {
                const targetUnit = activeRacks.find((r) => r.id === selectedRackId) || activeRacks[0];
                if (!targetUnit) return null;
                return (
                  <RackGrid
                    unit={targetUnit}
                    bottles={activeBottles}
                    selectedSlotId={inspectingBottle?.slotId}
                    highlightStyle={selectedStyle}
                    highlightWindow={selectedWindow}
                    highlightVarietal={selectedVarietal}
                    searchQuery={searchQuery}
                    highlightedBottleIds={highlightedBottleIds}
                    queuedSlotsMap={queuedSlotsMap}
                    onSlotClick={handleSlotClick}
                    onEmptySlotTapToAdd={handleEmptySlotAdd}
                    onManageRack={(unit) => {
                      setEditingStorageUnitId(unit.id);
                      setIsStorageModalOpen(true);
                    }}
                  />
                );
              })()
            )}

            {/* Staging Shelf Component */}
            <StagingShelf
              bottles={activeBottles}
              selectedSlotId={inspectingBottle?.slotId}
              onSlotClick={handleSlotClick}
              onEmptySlotClick={handleEmptySlotAdd}
            />
          </div>
        )}

        {/* TAB 2: INVENTORY LIST VIEW */}
        {currentTab === 'inventory' && (
          <InventoryView
            bottles={activeBottles}
            storageUnits={storageUnits}
            onSelectBottle={(b) => setInspectingBottle(b)}
            onQuickConsume={(b) => setConsumingBottle(b)}
            onOpenAddBottle={() => {
              setInitialSlotForAdd(null);
              setIsAddModalOpen(true);
            }}
          />
        )}

        {/* TAB 3: CONSUMED LOG & JOURNAL */}
        {currentTab === 'history' && (
          <HistoryView
            consumedBottles={consumedBottles}
            activeBottles={activeBottles}
            storageUnits={storageUnits}
            onRestoreBottle={handleRestore}
            onSelectBottle={(b) => setInspectingBottle(b)}
            onInspectActiveBottle={(activeBottle) => {
              setCurrentTab('map');
              if (activeBottle.slotId) {
                const matchUnit = activeRacks.find((r) => isSlotInUnit(activeBottle.slotId, r));
                if (matchUnit && selectedRackId !== 'all' && selectedRackId !== matchUnit.id) {
                  setSelectedRackId(matchUnit.id);
                }
              }
              setInspectingBottle(activeBottle);
            }}
            onOpenAddBottle={() => {
              setInitialSlotForAdd(null);
              setIsAddModalOpen(true);
            }}
          />
        )}
      </main>

      {/* Mobile & Tablet Bottom Tab Bar (< 1024px lg breakpoint, Compact Thumb Zone) */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FDFCFA] border-t border-[#E4E1D8] pb-safe"
      >
        <div className="max-w-xl mx-auto grid grid-cols-4 items-center h-13 px-1">
          <button
            onClick={() => setCurrentTab('map')}
            className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors cursor-pointer whitespace-nowrap ${
              currentTab === 'map' ? 'text-[#6B1D2A] font-semibold' : 'text-[#57534E] hover:text-[#1A1917]'
            }`}
          >
            <LayoutGrid className="w-4 h-4 shrink-0" />
            <span className="text-[11px] leading-tight tracking-tight">Cellar Map</span>
          </button>

          <button
            onClick={() => setCurrentTab('inventory')}
            className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors cursor-pointer whitespace-nowrap ${
              currentTab === 'inventory' ? 'text-[#6B1D2A] font-semibold' : 'text-[#57534E] hover:text-[#1A1917]'
            }`}
          >
            <ListFilter className="w-4 h-4 shrink-0" />
            <span className="text-[11px] leading-tight tracking-tight">Inventory ({activeBottles.length})</span>
          </button>

          <button
            onClick={() => setCurrentTab('history')}
            className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors cursor-pointer whitespace-nowrap ${
              currentTab === 'history' ? 'text-[#6B1D2A] font-semibold' : 'text-[#57534E] hover:text-[#1A1917]'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span className="text-[11px] leading-tight tracking-tight">Tasting Log ({consumedBottles.length})</span>
          </button>

          <button
            onClick={() => {
              if (isSommelierOpen) {
                handleCloseSommelier();
              } else {
                handleOpenSommelier();
              }
            }}
            className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors cursor-pointer whitespace-nowrap ${
              isSommelierOpen ? 'text-[#6B1D2A] font-semibold' : 'text-[#57534E] hover:text-[#1A1917]'
            }`}
          >
            <MessageSquareText className="w-4 h-4 shrink-0" />
            <span className="text-[11px] leading-tight tracking-tight">Ask</span>
          </button>
        </div>
      </nav>

      {/* Floating Toast Notification with Optional Immediate [Undo] Action */}
      {toastState && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 lg:bottom-8 left-1/2 -translate-x-1/2 z-50 bg-[#1A1917] text-[#FDFCFA] px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-3 text-xs font-semibold animate-in fade-in slide-in-from-bottom duration-200 max-w-md"
        >
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastState.message}</span>
          {toastState.undoBottleId && (
            <button
              type="button"
              onClick={() => handleRestore(toastState.undoBottleId!)}
              className="ml-1 px-2.5 py-1 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Undo</span>
            </button>
          )}
        </div>
      )}

      {/* MODAL: Add Bottle Flow (Camera / Upload / Sample Labels / Gemini AI Parse) */}
      <Suspense fallback={null}>
      {isAddModalOpen && (
        <AddBottleModal
          key={`add-modal-${initialSlotForAdd || 'new'}`}
          isOpen={isAddModalOpen}
          initialSlotId={initialSlotForAdd}
          onClose={() => {
            setIsAddModalOpen(false);
            setInitialSlotForAdd(null);
          }}
          onSave={handleAddBottleSave}
          occupiedSlotIds={occupiedSlotIds}
          storageUnits={storageUnits}
        />
      )}

      {/* MODAL: Bottle Detail Sheet (Stored Tasting Profile & Cellar Notes / Consumed Archive View) */}
      {inspectingBottle && (
        <BottleActionSheet
          bottle={inspectingBottle}
          activeBottles={activeBottles}
          storageUnits={storageUnits}
          isOpen={Boolean(inspectingBottle)}
          onClose={() => setInspectingBottle(null)}
          onStartConsume={(b) => {
            setInspectingBottle(null);
            setConsumingBottle(b);
          }}
          onUndoConsume={(id) => {
            handleRestore(id);
            setInspectingBottle(null);
          }}
          onSelectActiveBottle={(activeBottle) => {
            setCurrentTab('map');
            if (activeBottle.slotId) {
              const matchUnit = activeRacks.find((r) => isSlotInUnit(activeBottle.slotId, r));
              if (matchUnit && selectedRackId !== 'all' && selectedRackId !== matchUnit.id) {
                setSelectedRackId(matchUnit.id);
              }
            }
            setInspectingBottle(activeBottle);
          }}
          onUpdateCellarNotes={handleUpdateCellarNotes}
          onUpdateConsumptionReview={handleUpdateConsumptionReview}
          onMoveSlot={(b) => {
            setMovingBottle(b);
            setInspectingBottle(null);
          }}
          onEdit={(b) => {
            setEditingBottle(b);
            setInspectingBottle(null);
          }}
          onDelete={(id) => {
            handleDeleteBottle(id);
            setInspectingBottle(null);
          }}
          onPairBottle={handlePairBottle}
          onUpdatePhoto={handleUpdateBottlePhoto}
          onRemovePhoto={handleRemoveBottlePhoto}
        />
      )}

      {/* MODAL: Log Bottle Consumption (Step 2 Deliberate Uncorking & Evaluation Flow) */}
      <LogConsumptionModal
        bottle={consumingBottle}
        isOpen={Boolean(consumingBottle)}
        onClose={() => setConsumingBottle(null)}
        onConfirmConsume={handleConfirmConsumption}
        storageUnits={storageUnits}
        remainingStockCount={
          consumingBottle
            ? Math.max(
                0,
                getMatchingCellarStock(consumingBottle, activeBottles).filter(
                  (b) => b.id !== consumingBottle.id
                ).length
              )
            : 0
        }
      />

      {/* MODAL: Move Bottle Slot Reassignment */}
      {movingBottle && (
        <MoveBottleModal
          bottle={movingBottle}
          isOpen={Boolean(movingBottle)}
          onClose={() => setMovingBottle(null)}
          onMove={handleMoveConfirm}
          allBottles={activeBottles}
          storageUnits={storageUnits}
        />
      )}

      {/* MODAL: Edit Bottle Details */}
      {editingBottle && (
        <EditBottleModal
          bottle={editingBottle}
          isOpen={Boolean(editingBottle)}
          onClose={() => setEditingBottle(null)}
          onSave={handleEditConfirm}
          onDelete={(id) => {
            handleDeleteBottle(id);
            setEditingBottle(null);
          }}
        />
      )}

      {/* MODAL: Cellar Reconciliation Audit */}
      <AuditModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        bottles={activeBottles}
        onMarkDrunk={handleAuditMarkDrunk}
      />

      {/* MODAL: Dynamic Storage Units Manager (Add / Manage / Resize Racks) */}
      <StorageManagerModal
        isOpen={isStorageModalOpen}
        onClose={() => {
          setIsStorageModalOpen(false);
          setEditingStorageUnitId(null);
        }}
        storageUnits={storageUnits}
        bottles={bottles}
        onAddUnit={(data) => {
          const newUnit = addStorageUnit(data);
          showToast(`Created ${newUnit.name} (${newUnit.columns}×${newUnit.rows})`);
          setSelectedRackId(newUnit.id);
          return newUnit;
        }}
        onUpdateUnit={(id, patch) => {
          const res = updateStorageUnit(id, patch);
          if (res.success) {
            showToast('Storage rack updated successfully');
          }
          return res;
        }}
        onDeleteUnit={(id) => {
          const res = deleteStorageUnit(id);
          if (res.success) {
            showToast('Storage rack deleted');
            if (selectedRackId === id) {
              setSelectedRackId('all');
            }
          }
          return res;
        }}
        initialEditingUnitId={editingStorageUnitId}
      />
      </Suspense>

      {/* Live Stale-Tab Update Banner */}
      {updateAvailable && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 lg:bottom-6 right-3 left-3 sm:left-auto sm:right-6 z-50 bg-[#FDFCFA] border border-[#E4E1D8] text-[#1A1917] px-4 py-2.5 rounded-2xl shadow-xl flex items-center justify-between gap-3 text-xs animate-in fade-in slide-in-from-bottom duration-200 sm:max-w-sm"
        >
          <div className="flex items-center gap-2 min-w-0">
            <RefreshCw className="w-3.5 h-3.5 text-[#6B1D2A] shrink-0" />
            <span className="font-medium leading-snug">
              A newer version of CellarSync is ready.
            </span>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-3 py-1.5 rounded-xl bg-[#6B1D2A] hover:bg-[#521520] text-white font-semibold text-xs transition-colors cursor-pointer shrink-0 min-h-9"
          >
            Refresh
          </button>
        </div>
      )}

      {/* MODAL: What's New Catch-Up Sheet */}
      <WhatsNewModal
        isOpen={isWhatsNewOpen}
        onClose={() => setIsWhatsNewOpen(false)}
        releases={whatsNewModalReleases}
        unseenVersions={whatsNewModalUnseenVersions}
        onTrySommelier={handleTrySommelierFromWhatsNew}
      />

      {/* DRAWER: Built-In Cellar Sommelier ("Cellar Pull Sheet") */}
      <SommelierDrawer
        isOpen={isSommelierOpen}
        onClose={handleCloseSommelier}
        bottles={activeBottles}
        storageUnits={storageUnits}
        initialQuery={sommelierInitialQuery}
        focusBottleId={sommelierFocusBottleId}
        requestNonce={sommelierRequestNonce}
        onLocateBottle={handleLocateBottleFromSommelier}
        onOpenBottle={(bottle) => setInspectingBottle(bottle)}
        onHighlightedIdsChange={setHighlightedBottleIds}
      />
    </div>
  );
}
