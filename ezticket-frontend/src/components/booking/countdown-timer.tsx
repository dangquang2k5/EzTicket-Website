"use client";

import React, { useEffect, useState } from "react";
import { Clock, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface CountdownTimerProps {
  initialSeconds?: number; // default 600 seconds (10 minutes)
  onExpire: () => void;
  isPaused?: boolean;
}

export function CountdownTimer({
  initialSeconds = 600,
  onExpire,
  isPaused = false,
}: CountdownTimerProps) {
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);

  useEffect(() => {
    if (isPaused) return;

    if (secondsLeft <= 0) {
      onExpire();
      return;
    }

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onExpire();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [secondsLeft, isPaused, onExpire]);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const formattedTime = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  // Urgency styling thresholds
  // Normal: > 3 minutes (180s)
  // Warning: 1 - 3 minutes (60s - 180s)
  // Urgent: < 1 minute (0 - 59s)
  const isUrgent = secondsLeft < 60;
  const isWarning = secondsLeft < 180 && !isUrgent;

  let bgClass = "bg-primary/10 border-primary/30 text-primary";
  let pulseClass = "";
  let statusText = "Thời gian giữ chỗ còn lại";

  if (isUrgent) {
    bgClass = "bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-400";
    pulseClass = "animate-pulse";
    statusText = "Khẩn cấp: Sắp hết hạn giữ chỗ!";
  } else if (isWarning) {
    bgClass = "bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400";
    statusText = "Lưu ý: Thời gian giữ chỗ sắp kết thúc";
  }

  return (
    <div
      className={`flex items-center justify-between rounded-xl border p-3.5 transition-colors duration-300 shadow-sm ${bgClass}`}
    >
      <div className="flex items-center gap-2.5">
        <div className={`p-1.5 rounded-lg bg-background/80 ${pulseClass}`}>
          {isUrgent ? (
            <AlertTriangle className="h-5 w-5 text-rose-500" />
          ) : (
            <Clock className="h-5 w-5 text-current" />
          )}
        </div>
        <div>
          <span className="text-xs font-bold block leading-none">{statusText}</span>
          <span className="text-[11px] text-muted-foreground">
            Vé của bạn đang được khóa tạm thời trên hệ thống
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Badge
          variant="outline"
          className={`font-mono text-lg font-black tracking-wider px-3 py-1 border-current bg-background/90 ${pulseClass}`}
        >
          {formattedTime}
        </Badge>
      </div>
    </div>
  );
}
