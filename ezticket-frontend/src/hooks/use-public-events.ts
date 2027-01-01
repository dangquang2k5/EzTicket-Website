"use client";

import { useEffect, useState } from "react";
import { preconnect, preload } from "react-dom";
import { ApiError } from "@/lib/api";
import { firstCardsUrl, getPublicEvent, listEventCards, listPublicEvents } from "@/lib/events-api";
import type { EventView } from "@/types/events";

// Only hint on a document request. Client-side navigation already starts the fetch on mount.
export function preloadEventCards() {
  if (typeof window === "undefined") {
    preload(firstCardsUrl, { as: "fetch", crossOrigin: "anonymous" });
    preconnect("https://res.cloudinary.com");
  }
}

export function usePublicEvents() {
  return useCatalog(listPublicEvents);
}

export function useEventCards() {
  return useCatalog(listEventCards, true);
}

const REFRESH_MS = 60_000;
const FOCUS_COOLDOWN_MS = 10_000;
const INITIAL_TIMEOUT_MS = 90_000;
const RETRY_DELAYS = [2_000, 5_000];

async function loadInitialCards<T>(load: (signal: AbortSignal) => Promise<T[]>, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      return await load(signal);
    } catch (error) {
      const transient = error instanceof TypeError ||
        (error instanceof ApiError && [408, 500, 502, 503, 504].includes(error.status));
      if (!transient || signal.aborted || attempt >= RETRY_DELAYS.length || document.hidden) throw error;
      await new Promise<void>((resolve, reject) => {
        const cancel = () => {
          window.clearTimeout(timer);
          reject(signal.reason);
        };
        const timer = window.setTimeout(() => {
          signal.removeEventListener("abort", cancel);
          resolve();
        }, RETRY_DELAYS[attempt]);
        signal.addEventListener("abort", cancel, { once: true });
      });
      if (document.hidden) throw error;
    }
  }
}

function useCatalog<T>(load: (signal: AbortSignal) => Promise<T[]>, autoRefresh = false) {
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);
  const [state, setState] = useState<{ events: T[]; loading: boolean; error: string | null; stale: boolean }>({
    events: [],
    loading: true,
    error: null,
    stale: false,
  });
  useEffect(() => {
    let active: AbortController | undefined;
    let timer: number | undefined;
    let lastFinished = 0;
    let delay = REFRESH_MS;
    let loaded = false;
    let disconnected = !navigator.onLine;

    function schedule() {
      if (!autoRefresh || !loaded || document.hidden || disconnected || active) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, Math.max(0, lastFinished + delay - Date.now()));
    }

    async function refresh() {
      if (active || (autoRefresh && (document.hidden || disconnected))) return;
      window.clearTimeout(timer);
      const request = new AbortController();
      active = request;
      const initial = autoRefresh && !loaded;
      if (initial) {
        setSlow(false);
        setState(previous => previous.loading ? previous : { ...previous, loading: true, error: null });
      }
      const hint = initial ? window.setTimeout(() => {
        if (active === request) setSlow(true);
      }, 5_000) : undefined;
      const timeout = autoRefresh
        ? window.setTimeout(() => request.abort(), initial ? INITIAL_TIMEOUT_MS : 30_000)
        : undefined;
      try {
        const events = initial ? await loadInitialCards(load, request.signal) : await load(request.signal);
        if (active !== request) return;
        loaded = true;
        delay = REFRESH_MS;
        setState({ events, loading: false, error: null, stale: false });
      } catch (error) {
        if (active !== request) return;
        const message = request.signal.aborted ? "Máy chủ phản hồi quá lâu."
          : error instanceof Error ? error.message : "Không thể tải danh sách sự kiện.";
        setState(previous => ({ ...previous, loading: false, error: loaded ? null : message, stale: loaded }));
        delay = Math.min(delay * 2, 300_000);
      } finally {
        window.clearTimeout(hint);
        window.clearTimeout(timeout);
        if (active === request) {
          active = undefined;
          lastFinished = Date.now();
          schedule();
        }
      }
    }

    function resume() {
      if (document.hidden) {
        window.clearTimeout(timer);
        return;
      }
      if (!lastFinished || (loaded && Date.now() - lastFinished >= FOCUS_COOLDOWN_MS)) void refresh();
      else schedule();
    }
    function offline() {
      disconnected = true;
      window.clearTimeout(timer);
      active?.abort();
      active = undefined;
      setState(previous => ({ ...previous, loading: false, stale: loaded,
        error: loaded ? null : "Không có kết nối mạng." }));
    }
    function online() {
      disconnected = false;
      lastFinished = 0;
      resume();
    }

    if (autoRefresh) {
      document.addEventListener("visibilitychange", resume);
      window.addEventListener("focus", resume);
      window.addEventListener("pageshow", resume);
      window.addEventListener("offline", offline);
      window.addEventListener("online", online);
    }
    if (autoRefresh && disconnected) offline();
    else void refresh();
    return () => {
      window.clearTimeout(timer);
      active?.abort();
      active = undefined;
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, [load, attempt, autoRefresh]);
  function retry() {
    setSlow(false);
    setState({ events: [], loading: true, error: null, stale: false });
    setAttempt(value => value + 1);
  }
  return { ...state, retry, slow: state.loading && slow };
}

export function usePublicEvent(slug: string) {
  const [state, setState] = useState<{ slug: string; event: EventView | null; error: string | null }>({
    slug: "",
    event: null,
    error: null,
  });
  useEffect(() => {
    const request = new AbortController();
    getPublicEvent(slug, request.signal)
      .then((event) => {
        if (!request.signal.aborted) setState({ slug, event, error: null });
      })
      .catch((error) => {
        if (!request.signal.aborted) {
          setState({
            slug,
            event: null,
            error: error instanceof Error ? error.message : "Không thể tải thông tin sự kiện.",
          });
        }
      });
    return () => request.abort();
  }, [slug]);
  return state.slug === slug
    ? { event: state.event, loading: false, error: state.error }
    : { event: null, loading: true, error: null };
}
