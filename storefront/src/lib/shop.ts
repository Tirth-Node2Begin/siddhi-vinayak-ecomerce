"use client";

import { useSyncExternalStore } from "react";

import { api, Refused } from "./api";
import { type Account, getProfile } from "./auth";
import { type Raw, type Shelves, toShelves } from "./catalogue";
import { type Address, getAddresses, getOrders, type Order } from "./orders";
import { uuid } from "./uuid";

/**
 * Everything the pages show that isn't in the built files: the catalogue, and the account of whoever is logged in.
 * Read from the API once per visit, and again after every change.
 */
type Shop = {
  shelves: Shelves | null;
  /** The catalogue couldn't be read, and there is no earlier one to show. */
  failed: boolean;
  /** Whether it is clear yet if someone is logged in. */
  known: boolean;
  /** Someone may be logged in, but the API didn't answer. */
  accountFailed: boolean;
  user: Account | null;
  /** The newest first. */
  orders: Order[];
  /** The default one first. */
  addresses: Address[];
};
const EMPTY: Shop = { shelves: null, failed: false, known: false, accountFailed: false, user: null, orders: [], addresses: [] };

let shop = EMPTY;
const listeners = new Set<() => void>();
function set(patch: Partial<Shop>) {
  shop = { ...shop, ...patch };
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const useShop = () => useSyncExternalStore(subscribe, () => shop, () => EMPTY);

// ---- the catalogue ----

const SHELF = "sv_catalogue";
/** A tab that comes back after this long reads the catalogue again. */
const OLD = 5 * 60_000;
let readAt = 0;

export async function loadCatalogue() {
  readAt = Date.now();
  try {
    const raw = await api<Raw>("GET", "/store/catalogue");
    set({ shelves: toShelves(raw), failed: false });
    try {
      sessionStorage.setItem(SHELF, JSON.stringify(raw));
    } catch {
      // Storage is full or blocked: the next page waits for the API.
    }
  } catch (e) {
    console.error("The website API did not answer:", e);
    set({ failed: !shop.shelves });
  }
}

/** The catalogue of the page before this one, so a product opens at once. The fresh one follows. */
function lastCatalogue() {
  try {
    const raw = sessionStorage.getItem(SHELF);
    if (raw) set({ shelves: toShelves(JSON.parse(raw)) });
  } catch {
    // Blocked or unreadable: the fresh one takes its place.
  }
}

// ---- the account ----

/**
 * Notes that this browser has logged in, with a new value for every login. The login itself is a cookie that scripts
 * can't read, and asking the API on every visit would get a refusal for everyone who only looks around.
 */
const NOTE = "sv_login";
export function noteLogin(on: boolean) {
  try {
    if (on) localStorage.setItem(NOTE, uuid());
    else localStorage.removeItem(NOTE);
  } catch {
    // Blocked: then the API is always asked.
  }
}
/** Empty when nobody is logged in, `undefined` when the browser blocks storage. */
function readNote() {
  try {
    return localStorage.getItem(NOTE);
  } catch {
    return undefined;
  }
}

/** The login this page was opened with. */
let opened = typeof window === "undefined" ? null : readNote();
/** Someone logged in or out in another tab, or this page came back with the Back button: start again as whoever it is now. */
function checkLogin() {
  if (readNote() !== opened) window.location.reload();
}
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === NOTE || e.key === null) checkLogin();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) checkLogin();
  });
}

/** Only the latest answer counts when two are on their way. */
let turn = 0;
/** Reads the account again. Pages call it after every change. */
export async function loadAccount() {
  const mine = ++turn;
  const stranger = { known: true, accountFailed: false, user: null, orders: [], addresses: [] };
  if (readNote() === null) return set(stranger);
  try {
    const [user, orders, addresses] = await Promise.all([getProfile(), getOrders(), getAddresses()]);
    if (mine === turn) set({ known: true, accountFailed: false, user, orders, addresses });
  } catch (e) {
    if (mine !== turn) return;
    if (e instanceof Refused && (e.status === 401 || e.status === 403)) {
      // Unless another tab has just logged in: then this page is about to start again.
      if (readNote() === opened) {
        noteLogin(false);
        opened = readNote();
      }
      return set(stranger);
    }
    console.error("The website API did not answer:", e);
    // Whoever is logged in isn't shown as a stranger. After a change, what was there stays.
    if (!shop.user) set({ accountFailed: true });
  }
}

let started = false;
/** Called by the frame around every page. Only the first call does something. */
export function startShop() {
  if (started) return;
  started = true;
  lastCatalogue();
  void loadCatalogue();
  void loadAccount();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - readAt > OLD) void loadCatalogue();
  });
}
