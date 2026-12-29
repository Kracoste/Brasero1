'use client';

import { useSyncExternalStore } from 'react';

/** Choix du visiteur sur la mesure d'audience. Aucun traceur ne démarre sans « accepted ». */
export type ConsentChoice = 'accepted' | 'refused';
type ConsentState = ConsentChoice | 'pending' | 'unknown';

const STORAGE_KEY = 'lbf_cookie_consent';
// Le choix est redemandé au bout de 6 mois
const MAX_AGE_MS = 182 * 24 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
let memoryChoice: ConsentChoice | null = null;
let reopened = false;

function readChoice(): ConsentChoice | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return memoryChoice;
    const { choice, date } = JSON.parse(raw);
    if (Date.now() - date > MAX_AGE_MS) return null;
    return choice === 'accepted' || choice === 'refused' ? choice : null;
  } catch {
    return memoryChoice;
  }
}

const getSnapshot = (): ConsentState => readChoice() ?? 'pending';
const getServerSnapshot = (): ConsentState => 'unknown';

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

const notify = () => listeners.forEach((listener) => listener());

/** Efface les identifiants de mesure d'audience déjà posés */
function clearTrackers() {
  try {
    localStorage.removeItem('analytics_visitor_id');
    localStorage.removeItem('analytics_fingerprint');
    sessionStorage.removeItem('analytics_session');
  } catch {
    // Stockage indisponible : rien à effacer
  }
  const host = window.location.hostname;
  const root = host.split('.').slice(-2).join('.');
  document.cookie.split(';').forEach((cookie) => {
    const name = cookie.split('=')[0].trim();
    if (!/^_(ga|gid|gat|gcl)/.test(name)) return;
    ['', `; domain=${host}`, `; domain=.${root}`].forEach((domain) => {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    });
  });
}

export function setConsent(choice: ConsentChoice) {
  const previous = readChoice();
  memoryChoice = choice;
  reopened = false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ choice, date: Date.now() }));
  } catch {
    // Navigation privée stricte : le choix vaut pour la page en cours
  }
  // Nouvel accord (premier ou renouvelé) : on repart d'un identifiant neuf
  if (choice === 'refused' || previous === null) clearTrackers();
  if (choice === 'refused') {
    // Un script déjà chargé ne s'arrête qu'au rechargement
    if (previous === 'accepted') {
      window.location.reload();
      return;
    }
  }
  notify();
}

export function openConsentBanner() {
  reopened = true;
  notify();
}

export function useConsent(): ConsentState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useConsentBannerOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => reopened || getSnapshot() === 'pending',
    () => false,
  );
}
