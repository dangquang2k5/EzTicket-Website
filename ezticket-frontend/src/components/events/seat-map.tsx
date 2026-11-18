"use client";

import React, { useState } from "react";
import { availableTickets, ticketColor, type TicketTier } from "@/types/events";
import { Sparkles, Plus } from "lucide-react";

interface SeatMapProps {
  ticketTypes: TicketTier[];
  onSelectTier?: (tier: TicketTier) => void;
  selectedQuantities?: Record<number, number>;
}

const TIER_PALETTE = ["#F59E0B", "#10B981", "#0EA5E9", "#8B5CF6", "#EC4899", "#F97316"];

function resolveZoneColor(color: string | null | undefined, idx: number): string {
  if (color && color.trim()) {
    return ticketColor(color);
  }
  return TIER_PALETTE[idx % TIER_PALETTE.length];
}

export function SeatMap({ ticketTypes, onSelectTier, selectedQuantities = {} }: SeatMapProps) {
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  if (!ticketTypes.length) return null;

  // Sort tiers from highest price (closest to stage) to lowest price (rear rows)
  const orderedTiers = [...ticketTypes].sort((a, b) => b.price - a.price || a.id - b.id);
  const activeTierIndex = Math.max(
    0,
    orderedTiers.findIndex((t) => t.id === hoveredId) >= 0
      ? orderedTiers.findIndex((t) => t.id === hoveredId)
      : orderedTiers.findIndex((t) => (selectedQuantities[t.id] ?? 0) > 0) >= 0
        ? orderedTiers.findIndex((t) => (selectedQuantities[t.id] ?? 0) > 0)
        : 0
  );
  const activeTier = orderedTiers[activeTierIndex];

  const rowHeight = Math.min(82, Math.max(54, Math.floor(250 / orderedTiers.length)));
  const svgHeight = 115 + orderedTiers.length * (rowHeight + 14) + 30;

  return (
    <div className="rounded-2xl border border-border bg-[#F7F5F0]/60 dark:bg-[#0B1615]/70 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xs sm:text-sm font-bold text-foreground">
              Sơ đồ Sân khấu &amp; Phân khu Hạng vé
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300">
              <Sparkles className="h-2.5 w-2.5" /> Tương tác
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Nhấn trực tiếp vào khu vực trên sơ đồ để thêm nhanh 1 vé vào đơn
          </p>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
          {orderedTiers.map((t, idx) => (
            <span key={t.id} className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: resolveZoneColor(t.color, idx) }}
              />
              <span className="truncate max-w-[110px]">{t.name}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Interactive Stage SVG */}
      <div className="relative w-full overflow-hidden rounded-xl bg-[#071A18] p-3 sm:p-5 flex flex-col items-center justify-center border border-teal-900/50">
        <svg
          viewBox={`0 0 760 ${svgHeight}`}
          className="w-full max-w-2xl h-auto select-none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="stage-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="rgba(255,255,255,0.04)"
                strokeWidth="1"
              />
            </pattern>
            <linearGradient id="stage-beam" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#0F766E" stopOpacity="0.35" />
            </linearGradient>
          </defs>

          <rect width="760" height={svgHeight} fill="url(#stage-grid)" />

          {/* Curved Stage Arc */}
          <g transform="translate(150, 16)">
            <path
              d="M 0,10 Q 230,-8 460,10 L 440,54 Q 230,40 20,54 Z"
              fill="url(#stage-beam)"
              stroke="#5EEAD4"
              strokeWidth="1.5"
            />
            <text
              x="230"
              y="36"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="13"
              fontWeight="bold"
              letterSpacing="2.5"
            >
              ★ SÂN KHẤU TRUNG TÂM (STAGE) ★
            </text>
          </g>

          {/* Dynamic Tier Zones */}
          {orderedTiers.map((tier, idx) => {
            const y = 96 + idx * (rowHeight + 14);
            // Taper width wider from front VIP zone to rear grandstand
            const width = Math.min(620, 400 + idx * 75);
            const x = (760 - width) / 2;
            const hex = resolveZoneColor(tier.color, idx);
            const avail = availableTickets(tier);
            const soldOut = avail === 0 || tier.status !== "OPEN";
            const selectedCount = selectedQuantities[tier.id] ?? 0;
            const isHighlighted = hoveredId === tier.id || selectedCount > 0;

            return (
              <g
                key={tier.id}
                className={soldOut ? "cursor-not-allowed opacity-55" : "cursor-pointer transition-opacity"}
                onMouseEnter={() => setHoveredId(tier.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => {
                  if (!soldOut) onSelectTier?.(tier);
                }}
              >
                <rect
                  x={x}
                  y={y}
                  width={width}
                  height={rowHeight}
                  rx="12"
                  fill={soldOut ? "#334155" : hex}
                  fillOpacity={isHighlighted ? "0.92" : "0.68"}
                  stroke={isHighlighted ? "#FDE68A" : hex}
                  strokeWidth={isHighlighted ? "2.5" : "1.2"}
                />
                <text
                  x="380"
                  y={y + rowHeight / 2 - 4}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="13"
                  fontWeight="bold"
                >
                  {tier.name.toUpperCase()} {tier.zone && tier.zone !== tier.name ? `· ${tier.zone.toUpperCase()}` : ""}
                </text>
                <text
                  x="380"
                  y={y + rowHeight / 2 + 15}
                  textAnchor="middle"
                  fill="#F1F5F9"
                  fontSize="11"
                  fontWeight="600"
                >
                  {tier.price > 0 ? `${tier.price.toLocaleString("vi-VN")} ₫` : "Miễn phí"} ·{" "}
                  {soldOut ? "Hết vé / Đóng" : `Còn ${avail} vé`}
                  {selectedCount > 0 ? ` • Đang chọn: ${selectedCount}` : ""}
                </text>
              </g>
            );
          })}

          {/* Side Gates */}
          <text x="26" y={svgHeight / 2} fill="#64748B" fontSize="10" fontWeight="bold">
            ◄ CỔNG A
          </text>
          <text x="686" y={svgHeight / 2} fill="#64748B" fontSize="10" fontWeight="bold">
            CỔNG B ►
          </text>
        </svg>

        {/* Active Zone Quick Info Bar */}
        {activeTier && (
          <div className="mt-3 w-full max-w-xl rounded-xl border border-teal-800/70 bg-[#0D2926]/95 px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <span
                className="h-3 w-3 rounded-full shrink-0"
                style={{ backgroundColor: resolveZoneColor(activeTier.color, activeTierIndex) }}
              />
              <div>
                <span className="font-bold">{activeTier.name}</span>
                <span className="text-teal-200/75 ml-2 text-[11px]">
                  ({availableTickets(activeTier)} / {activeTier.totalQuantity} vé khả dụng)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono font-extrabold text-amber-300">
                {activeTier.price > 0
                  ? `${activeTier.price.toLocaleString("vi-VN")} ₫`
                  : "Miễn phí"}
              </span>
              {availableTickets(activeTier) > 0 && activeTier.status === "OPEN" && onSelectTier && (
                <button
                  type="button"
                  onClick={() => onSelectTier(activeTier)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Thêm vé
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
