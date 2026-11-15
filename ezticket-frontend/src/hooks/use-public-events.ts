"use client";

import { useEffect, useState } from "react";
import { getPublicEvent, listPublicEvents } from "@/lib/events-api";
import { MOCK_EVENTS, type MockEvent } from "@/data/mock-events";
import type { EventView, TicketTier } from "@/types/events";

function mockToEventView(m: MockEvent): EventView {
  const showingId = m.id * 10;
  const salesOpen = m.status === "OPEN";
  const tiers: TicketTier[] = m.ticketTypes.map((t) => ({
    id: t.id,
    showingId,
    name: t.name,
    price: t.price,
    totalQuantity: t.totalQuantity,
    soldQuantity: t.soldQuantity,
    heldQuantity: 0,
    availableQuantity: Math.max(0, t.totalQuantity - t.soldQuantity),
    maxPerOrder: t.maxPerOrder,
    status: t.status,
    benefits: t.benefits,
    color: t.color,
    zone: t.zone,
    description: t.benefits.join(" • "),
  }));
  const showingStatus =
    m.status === "OPEN" ? "OPEN" : m.status === "SOLD_OUT" ? "SOLD_OUT" : "CLOSED";

  return {
    id: m.id,
    title: m.title,
    slug: m.slug,
    category: m.category,
    description: m.description,
    longDescription: `<p>${m.longDescription.replace(/\n\n/g, "</p><p>").replace(/\n/g, "<br/>")}</p>`,
    bannerUrl: m.bannerUrl || "/event-placeholder.svg",
    venue: m.venue,
    address: m.venue,
    city: m.city,
    startTime: m.startTime,
    endTime: m.endTime,
    status: m.status,
    salesOpen,
    minPrice: m.minPrice,
    maxPrice: m.maxPrice,
    ticketTypes: tiers,
    organizer: {
      id: m.id,
      name: m.organizer.name,
      logoUrl: m.organizer.avatar,
      description: `Đơn vị tổ chức sự kiện ${m.title}`,
      contactEmail: m.organizer.contact,
      contactPhone: "1900 6868",
    },
    showings: [
      {
        id: showingId,
        startTime: m.startTime,
        endTime: m.endTime,
        status: showingStatus,
        salesOpen,
        ticketTypes: tiers,
      },
    ],
  };
}

export function usePublicEvents() {
  const [state, setState] = useState<{ events: EventView[]; loading: boolean; error: string | null }>({
    events: [], loading: true, error: null,
  });
  useEffect(() => {
    const request = new AbortController();
    listPublicEvents(request.signal).then(events => {
      if (!request.signal.aborted) {
        const existingSlugs = new Set(events.map(e => e.slug));
        const extraMocks = MOCK_EVENTS
          .filter(m => !existingSlugs.has(m.slug))
          .map(m => mockToEventView({ ...m, id: 1000 + m.id }));
        const combined = events.length > 0 ? [...events, ...extraMocks] : MOCK_EVENTS.map(mockToEventView);
        setState({ events: combined, loading: false, error: null });
      }
    })
      .catch(() => {
        if (!request.signal.aborted) {
          setState({ events: MOCK_EVENTS.map(mockToEventView), loading: false, error: null });
        }
      });
    return () => request.abort();
  }, []);
  return state;
}

export function usePublicEvent(slug: string) {
  const [state, setState] = useState<{ slug: string; event: EventView | null; error: string | null }>({
    slug: "", event: null, error: null,
  });
  useEffect(() => {
    const request = new AbortController();
    getPublicEvent(slug, request.signal).then(event => {
      if (!request.signal.aborted) setState({ slug, event, error: null });
    }).catch(error => {
      if (!request.signal.aborted) {
        const fallback = MOCK_EVENTS.find(e => e.slug === slug);
        if (fallback) {
          setState({ slug, event: mockToEventView(fallback), error: null });
        } else {
          setState({ slug, event: null, error: error.message });
        }
      }
    });
    return () => request.abort();
  }, [slug]);
  return state.slug === slug
    ? { event: state.event, loading: false, error: state.error }
    : { event: null, loading: true, error: null };
}
