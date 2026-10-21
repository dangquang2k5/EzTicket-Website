"use client";

import React, { useState } from "react";
import { MockTicketType } from "@/data/mock-events";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Info, Users, CheckCircle2 } from "lucide-react";

interface SeatMapProps {
  ticketTypes: MockTicketType[];
  onSelectTier?: (tier: MockTicketType) => void;
  selectedTierId?: number;
}

export function SeatMap({ ticketTypes, onSelectTier, selectedTierId }: SeatMapProps) {
  const [hoveredZone, setHoveredZone] = useState<string | null>(null);

  const vipTier = ticketTypes.find((t) => t.color === "amber");
  const standardTier = ticketTypes.find((t) => t.color === "blue");
  const economyTier = ticketTypes.find((t) => t.color === "emerald");

  const activeZone = hoveredZone || (selectedTierId ? ticketTypes.find((t) => t.id === selectedTierId)?.name : null);
  const activeTier = ticketTypes.find((t) => t.name === activeZone || (vipTier && activeZone?.includes("VIP")));

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-md space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-foreground">Sơ đồ phân khu khán đài & Hạng vé</h3>
            <Badge variant="outline" className="text-[11px] border-primary/30 text-primary">
              Interactive Map
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Di chuột hoặc nhấn vào các khu vực trên sơ đồ để xem thông tin chi tiết và giá vé
          </p>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-amber-500 shadow-sm" />
            <span className="font-medium">Khu VIP</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-blue-500 shadow-sm" />
            <span className="font-medium">Khu Standard</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-emerald-500 shadow-sm" />
            <span className="font-medium">Khu Phổ thông</span>
          </div>
        </div>
      </div>

      {/* SVG Diagram */}
      <div className="relative w-full overflow-hidden rounded-xl bg-slate-950 p-4 sm:p-8 flex flex-col items-center justify-center border border-slate-800">
        <svg
          viewBox="0 0 800 480"
          className="w-full max-w-2xl h-auto select-none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Background Grid */}
          <defs>
            <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
            </pattern>
            <linearGradient id="stageGlow" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#818cf8" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.4" />
            </linearGradient>
          </defs>
          <rect width="800" height="480" fill="url(#grid)" />

          {/* STAGE AREA */}
          <g transform="translate(150, 20)">
            <rect
              x="0"
              y="0"
              width="500"
              height="55"
              rx="12"
              fill="url(#stageGlow)"
              stroke="#a5b4fc"
              strokeWidth="2"
            />
            <text
              x="250"
              y="34"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="16"
              fontWeight="bold"
              letterSpacing="2"
            >
              ★ SÂN KHẤU TRUNG TÂM (STAGE) ★
            </text>
          </g>

          {/* ZONE VIP (Gold/Amber) */}
          <g
            className="cursor-pointer transition-all duration-300 hover:opacity-90"
            onMouseEnter={() => setHoveredZone(vipTier?.name || "VIP")}
            onMouseLeave={() => setHoveredZone(null)}
            onClick={() => vipTier && onSelectTier?.(vipTier)}
          >
            <rect
              x="200"
              y="95"
              width="400"
              height="95"
              rx="10"
              fill="#f59e0b"
              fillOpacity={hoveredZone === vipTier?.name || selectedTierId === vipTier?.id ? "0.9" : "0.65"}
              stroke="#fbbf24"
              strokeWidth={hoveredZone === vipTier?.name || selectedTierId === vipTier?.id ? "3" : "1.5"}
            />
            <text x="400" y="138" textAnchor="middle" fill="#0f172a" fontSize="15" fontWeight="bold">
              👑 KHU VỰC VIP LOUNGE / FANZONE
            </text>
            <text x="400" y="160" textAnchor="middle" fill="#1e293b" fontSize="12" fontWeight="600">
              {vipTier ? `${vipTier.price.toLocaleString("vi-VN")} ₫` : "VIP Tier"}
            </text>
          </g>

          {/* FOH SOUND BOARD */}
          <rect x="360" y="205" width="80" height="28" rx="4" fill="#334155" stroke="#475569" />
          <text x="400" y="223" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="bold">
            FOH Sound
          </text>

          {/* ZONE STANDARD A & B (Blue) */}
          {/* Standard Left */}
          <g
            className="cursor-pointer transition-all duration-300 hover:opacity-90"
            onMouseEnter={() => setHoveredZone(standardTier?.name || "Standard")}
            onMouseLeave={() => setHoveredZone(null)}
            onClick={() => standardTier && onSelectTier?.(standardTier)}
          >
            <rect
              x="100"
              y="205"
              width="240"
              height="115"
              rx="10"
              fill="#3b82f6"
              fillOpacity={hoveredZone === standardTier?.name || selectedTierId === standardTier?.id ? "0.9" : "0.65"}
              stroke="#60a5fa"
              strokeWidth={hoveredZone === standardTier?.name || selectedTierId === standardTier?.id ? "3" : "1.5"}
            />
            <text x="220" y="255" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="bold">
              KHÁN ĐÀI STANDARD A
            </text>
            <text x="220" y="278" textAnchor="middle" fill="#dbeafe" fontSize="12">
              {standardTier ? `${standardTier.price.toLocaleString("vi-VN")} ₫` : "Standard Tier"}
            </text>
          </g>

          {/* Standard Right */}
          <g
            className="cursor-pointer transition-all duration-300 hover:opacity-90"
            onMouseEnter={() => setHoveredZone(standardTier?.name || "Standard")}
            onMouseLeave={() => setHoveredZone(null)}
            onClick={() => standardTier && onSelectTier?.(standardTier)}
          >
            <rect
              x="460"
              y="205"
              width="240"
              height="115"
              rx="10"
              fill="#3b82f6"
              fillOpacity={hoveredZone === standardTier?.name || selectedTierId === standardTier?.id ? "0.9" : "0.65"}
              stroke="#60a5fa"
              strokeWidth={hoveredZone === standardTier?.name || selectedTierId === standardTier?.id ? "3" : "1.5"}
            />
            <text x="580" y="255" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="bold">
              KHÁN ĐÀI STANDARD B
            </text>
            <text x="580" y="278" textAnchor="middle" fill="#dbeafe" fontSize="12">
              {standardTier ? `${standardTier.price.toLocaleString("vi-VN")} ₫` : "Standard Tier"}
            </text>
          </g>

          {/* ZONE ECONOMY (Emerald) */}
          <g
            className="cursor-pointer transition-all duration-300 hover:opacity-90"
            onMouseEnter={() => setHoveredZone(economyTier?.name || "Economy")}
            onMouseLeave={() => setHoveredZone(null)}
            onClick={() => economyTier && onSelectTier?.(economyTier)}
          >
            <rect
              x="100"
              y="340"
              width="600"
              height="95"
              rx="10"
              fill="#10b981"
              fillOpacity={hoveredZone === economyTier?.name || selectedTierId === economyTier?.id ? "0.9" : "0.65"}
              stroke="#34d399"
              strokeWidth={hoveredZone === economyTier?.name || selectedTierId === economyTier?.id ? "3" : "1.5"}
            />
            <text x="400" y="382" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="bold">
              KHU VỰC PHỔ THÔNG (ECONOMY / GA TẦNG 2)
            </text>
            <text x="400" y="405" textAnchor="middle" fill="#d1fae5" fontSize="12">
              {economyTier ? `${economyTier.price.toLocaleString("vi-VN")} ₫` : "Economy Tier"}
            </text>
          </g>

          {/* ENTRANCE GATES */}
          <text x="60" y="265" fill="#64748b" fontSize="11" fontWeight="bold">
            ◄ CỔNG 01
          </text>
          <text x="710" y="265" fill="#64748b" fontSize="11" fontWeight="bold">
            CỔNG 02 ►
          </text>
        </svg>

        {/* Hover Highlight Overlay Card */}
        {activeTier && (
          <div className="mt-4 w-full max-w-md rounded-xl border border-slate-700 bg-slate-900/90 backdrop-blur-md p-3.5 text-white flex items-center justify-between gap-3 animate-in fade-in-50 duration-200">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm">{activeTier.name}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/20 text-indigo-300 font-mono">
                  {activeTier.zone}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Còn lại: {activeTier.totalQuantity - activeTier.soldQuantity} / {activeTier.totalQuantity} vé
              </p>
            </div>
            <div className="text-right">
              <span className="font-mono text-base font-bold text-amber-400">
                {activeTier.price.toLocaleString("vi-VN")} ₫
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
