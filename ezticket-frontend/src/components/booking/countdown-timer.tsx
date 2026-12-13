"use client";

import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { normalizeVietnamIso } from "@/lib/utils";

interface CountdownTimerProps {
  expiresAt: string;
  onExpire: () => void;
}

export function CountdownTimer({ expiresAt, onExpire }: CountdownTimerProps) {
  const deadline = Date.parse(normalizeVietnamIso(expiresAt));
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);
  useEffect(() => {
    let notified = false;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining && !notified) { notified = true; onExpireRef.current(); }
    };
    const first = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(interval); };
  }, [deadline]);

  const isUrgent = seconds < 60;

  return (
    <div
      className={`inline-flex items-center gap-3 rounded-xl border px-4 py-2.5 shadow-xs transition-colors ${
        isUrgent
          ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300"
          : "bg-white dark:bg-[#0B1615] border-teal-200/80 dark:border-teal-800/70 text-slate-700 dark:text-teal-100"
      }`}
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <Clock className={`h-4 w-4 ${isUrgent ? "text-rose-500 animate-pulse" : "text-[#0F766E] dark:text-teal-400"}`} />
        <span>Thời gian giữ chỗ còn lại</span>
      </span>
      <strong
        className={`font-mono text-base font-extrabold tracking-wider px-2 py-0.5 rounded-md ${
          isUrgent
            ? "bg-rose-100/80 dark:bg-rose-900/50 text-rose-700 dark:text-rose-200"
            : "bg-teal-50 dark:bg-teal-900/40 text-[#0F766E] dark:text-teal-300"
        }`}
      >
        {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
      </strong>
    </div>
  );
}
