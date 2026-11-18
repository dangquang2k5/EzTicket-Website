"use client";

import { useEffect, useState } from "react";
import { getPublicEvent, listPublicEvents } from "@/lib/events-api";
import type { EventView } from "@/types/events";

export function usePublicEvents() {
  const [state, setState] = useState<{ events: EventView[]; loading: boolean; error: string | null }>({
    events: [],
    loading: true,
    error: null,
  });
  useEffect(() => {
    const request = new AbortController();
    listPublicEvents(request.signal)
      .then((events) => {
        if (!request.signal.aborted) {
          setState({ events, loading: false, error: null });
        }
      })
      .catch((error) => {
        if (!request.signal.aborted) {
          setState({
            events: [],
            loading: false,
            error: error instanceof Error ? error.message : "Không thể tải danh sách sự kiện.",
          });
        }
      });
    return () => request.abort();
  }, []);
  return state;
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
