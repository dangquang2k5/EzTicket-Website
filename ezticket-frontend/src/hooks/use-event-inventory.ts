"use client";

import { Client } from "@stomp/stompjs";
import { useCallback, useEffect, useState } from "react";
import { getApiBaseUrl } from "@/lib/api";
import { publicGet } from "@/lib/events-api";
import { isInventorySnapshot, type InventorySnapshot } from "@/types/events";

export function useEventInventory(eventId?: number) {
  const [snapshot, setSnapshot] = useState<InventorySnapshot | null>(null);
  const [liveEventId, setLiveEventId] = useState<number | null>(null);
  const accept = useCallback((payload: unknown) => {
    if (!eventId || !isInventorySnapshot(payload, eventId)) return;
    setSnapshot(current => current?.eventId === payload.eventId && current.streamId === payload.streamId
      && current.revision >= payload.revision ? current : payload);
  }, [eventId]);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (!eventId) return;
    const payload = await publicGet<InventorySnapshot>("/api/events/" + eventId + "/inventory", signal);
    if (!signal?.aborted) accept(payload);
  }, [eventId, accept]);

  useEffect(() => {
    if (!eventId) return;
    let disposed = false;
    let client: Client | undefined;
    let pending = new AbortController();
    const resync = () => {
      pending.abort();
      pending = new AbortController();
      void refresh(pending.signal).catch(() => { /* Reconnect/fallback will refresh again. */ });
    };
    resync();
    // Import in the browser: SockJS depends on browser globals during module initialization.
    import("sockjs-client").then(({ default: SockJS }) => {
      if (disposed) return;
      client = new Client({
        webSocketFactory: () => new SockJS(getApiBaseUrl() + "/ws-ezticket"),
        reconnectDelay: 3000,
        connectionTimeout: 10000,
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,
        onConnect: () => {
          if (disposed || !client) return;
          client.subscribe("/topic/events/" + eventId, message => {
            if (disposed) return;
            try { accept(JSON.parse(message.body)); } catch { /* Ignore malformed frames. */ }
          });
          client.subscribe("/app/events/" + eventId, message => {
            if (disposed) return;
            try { accept(JSON.parse(message.body)); } catch { /* Ignore malformed frames. */ }
          });
          setLiveEventId(eventId);
          // Subscribe first, then REST: revision prevents a slower HTTP response
          // from overwriting a newer frame delivered during the request.
          resync();
        },
        onWebSocketClose: () => { if (!disposed) { setLiveEventId(null); pending.abort(); } },
        onStompError: () => { if (!disposed) setLiveEventId(null); },
      });
      client.activate();
    }).catch(() => { /* REST fallback still keeps the page usable. */ });

    const fallback = window.setInterval(() => { if (!client?.connected) resync(); }, 15000);
    return () => {
      disposed = true;
      pending.abort();
      window.clearInterval(fallback);
      void client?.deactivate();
    };
  }, [eventId, accept, refresh]);

  return {
    snapshot: snapshot?.eventId === eventId ? snapshot : null,
    live: !!eventId && liveEventId === eventId,
    refresh,
  };
}
