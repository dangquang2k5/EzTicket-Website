"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface CountdownTimerProps {
  expiresAt: string;
  onExpire: () => void;
}

export function CountdownTimer({ expiresAt, onExpire }: CountdownTimerProps) {
  const deadline = Date.parse(expiresAt);
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  useEffect(() => {
    let notified = false;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining && !notified) { notified = true; onExpire(); }
    };
    const first = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(interval); };
  }, [deadline, onExpire]);
  return (
    <div className={`flex items-center justify-between rounded-xl border p-4 ${seconds < 60 ? "border-destructive text-destructive" : "border-primary/30 text-primary"}`}>
      <span className="flex items-center gap-2 text-sm"><Clock className="h-4 w-4" />Thời gian giữ chỗ còn lại</span>
      <strong className="font-mono text-xl">{String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</strong>
    </div>
  );
}
