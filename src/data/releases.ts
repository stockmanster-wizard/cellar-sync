/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const APP_VERSION = 'v1.4.7-ask-cta-refresh';
export const APP_VERSION_SHORT = 'v1.4.7';
export const LAST_SEEN_VERSION_KEY = 'cellarsync_last_seen_version';

export interface ReleaseNote {
  version: string;
  fullVersion: string;
  title: string;
  summary: string;
  highlights: string[];
  actionId?: 'open-sommelier';
  actionLabel?: string;
}

export const RELEASES: ReleaseNote[] = [
  {
    version: 'v1.4.7',
    fullVersion: 'v1.4.7-ask-cta-refresh',
    title: 'Clearer "Ask" CTA & Pairing Header',
    summary: 'Retired the "Pull" button in favor of a cleaner responsive "Ask" CTA and mode-aware drawer header.',
    highlights: [
      'Replaced "Pull →" with plain "Ask" on desktop and a compact 44×44px ↑ button on mobile for wider prompt typing.',
      'Aligned drawer headings to "Ask Your Cellar" (and "Pairing Guide" when pairing a specific bottle) with "Try asking" quick prompts.',
    ],
  },
  {
    version: 'v1.4.6',
    fullVersion: 'v1.4.6-focus-bottle-pairing',
    title: 'Focused Food Pairings on "Pair This"',
    summary: 'Clicking Pair This on a bottle now shows tailored food pairing ideas and serving advice for that specific wine without listing other bottles below.',
    highlights: [
      'Dedicated dish pairing cards and serving guidance when pairing a specific bottle.',
      'Removed unrelated cellar wine picks from the Pair This view, while keeping full cellar pulls in Ask Your Cellar.',
    ],
  },
  {
    version: 'v1.4.5',
    fullVersion: 'v1.4.5-minimap-fullwidth',
    title: 'Full-Width Mobile Minimap',
    summary: 'Minimap racks now fill the full screen width on phones with taller, easier-to-read tiles.',
    highlights: [
      'Fixed Minimap rack grids to stretch to 100% width on phone screens while preserving horizontal scroll for wide units.',
      'Increased mobile Minimap tile height, wine style dots, and Peak star readability.',
    ],
  },
  {
    version: 'v1.4.4',
    fullVersion: 'v1.4.4-quota-safe-sync',
    title: 'Smarter, Lighter Cloud Sync',
    summary: 'Uses a single live cloud listener to dramatically cut background reads, with honest status notices if cloud sync is ever offline or paused.',
    highlights: [
      'Switched to a single live listener so CellarSync only reads changes instead of re-downloading your full cellar on every tab switch.',
      'Added a clear sync status banner if the cloud database is ever offline or paused.',
    ],
  },
  {
    version: 'v1.4.3',
    fullVersion: 'v1.4.3-cloud-truth-sync',
    title: 'Live Cloud Sync — Single Source of Truth',
    summary: 'Firestore is now the authoritative source of truth across all of your devices so deleted bottles stay deleted everywhere.',
    highlights: [
      'Deleting a bottle or storage rack on one device permanently removes it across every phone, tablet, and computer without stale browser caches bringing it back.',
      'Offline changes created on a device still queue safely and sync to the cloud automatically as soon as you reconnect.',
    ],
  },
  {
    version: 'v1.4.2',
    fullVersion: 'v1.4.2-live-cloud-sync',
    title: 'Live Cross-Device Sync',
    summary: 'Your cellar now stays effortlessly up to date across every phone, tablet, and computer.',
    highlights: [
      'Your phone and laptop now stay in sync automatically in real time as you add, move, uncork, or delete bottles.',
      'Always fetches your latest cellar directly from the cloud on load so stale offline caches never hide newer bottles.',
    ],
  },
  {
    version: 'v1.4.1',
    fullVersion: 'v1.4.1-whats-new',
    title: "What's New & Live Update Alerts",
    summary: 'Stay current effortlessly whenever fresh cellar improvements arrive.',
    highlights: [
      'Automatic refresh prompt if you leave a tab open across updates, so you never miss a fix.',
      "On-demand What's New sheet inside your profile menu whenever you want to catch up.",
    ],
  },
  {
    version: 'v1.4.0',
    fullVersion: 'v1.4.0-editorial-redesign',
    title: 'Warm Editorial Redesign',
    summary: 'A calmer paper-and-limestone cellar designed to keep focus on your bottles.',
    highlights: [
      'Calmer limestone and paper palette with Playfair Display headings and quieter empty rack slots.',
      'Dense, sortable Inventory ledger so you can scan vintages, windows, and slots at a glance.',
      'Plain, everyday cellar language throughout every menu, filter, and shelf.',
    ],
  },
  {
    version: 'v1.3.1',
    fullVersion: 'v1.3.1-drink-sheet',
    title: 'Faster Single-Step Drink Sheet & Smarter Tasting Log',
    summary: 'Log an uncorked bottle in seconds and keep closer track of cellar favorites.',
    highlights: [
      '5-second uncork flow with touch-safe stars, 1-tap quick chips, and an always-visible note box.',
      'Local-time date fix plus accurate Worth Revisiting and Favorites Running Low alerts.',
    ],
  },
  {
    version: 'v1.3.0',
    fullVersion: 'v1.3.0-ask-cellar',
    title: 'Ask Your Cellar — Built-In Sommelier',
    summary: 'Instant pairing ideas and bottle pulls grounded strictly in your live racks.',
    highlights: [
      'Non-blocking Cellar Pull Sheet (⌘K on desktop, Ask tab on mobile) with Claret rack highlighting.',
      '1-tap Pair this from any bottle sheet for tailored food pairings and serving advice.',
    ],
    actionId: 'open-sommelier',
    actionLabel: 'Try Ask your cellar',
  },
];

export function getReleasesSince(lastSeenVersion: string | null): ReleaseNote[] {
  if (lastSeenVersion === APP_VERSION) {
    return [];
  }

  if (!lastSeenVersion || !lastSeenVersion.trim()) {
    return RELEASES.slice(0, 4);
  }

  const normalized = lastSeenVersion.trim();
  if (normalized === APP_VERSION || normalized === APP_VERSION_SHORT) {
    return [];
  }

  const matchedIndex = RELEASES.findIndex(
    (release) =>
      normalized === release.fullVersion ||
      normalized === release.version ||
      normalized.startsWith(`${release.version}-`)
  );

  if (matchedIndex === 0) {
    return [];
  }

  if (matchedIndex > 0) {
    return RELEASES.slice(0, Math.min(matchedIndex, 4));
  }

  // Older unrecognized version (e.g. v1.2.10): return latest 3 so returning users catch up cleanly
  return RELEASES.slice(0, 3);
}
