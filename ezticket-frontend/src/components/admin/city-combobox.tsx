"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { normalizeProvinceSearch, VIETNAM_PROVINCES_63 } from "@/data/vietnam-provinces";

interface CityComboboxProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

/**
 * Editable province/city selector allowing free text entry or picking from all 63 Vietnam provinces.
 */
export function CityCombobox({
  id = "evt-city",
  value,
  onChange,
  placeholder = "Chọn từ 63 tỉnh/thành hoặc tự nhập...",
  className,
}: CityComboboxProps) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  const filteredProvinces = useMemo(() => {
    if (showAll || !value.trim()) {
      return VIETNAM_PROVINCES_63;
    }
    const query = normalizeProvinceSearch(value);
    const matches = VIETNAM_PROVINCES_63.filter((p) =>
      normalizeProvinceSearch(p).includes(query)
    );
    return matches.length > 0 ? matches : VIETNAM_PROVINCES_63;
  }, [showAll, value]);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <Input
        id={id}
        type="text"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onFocus={() => {
          setShowAll(!value.trim());
          setOpen(true);
        }}
        onChange={(e) => {
          setShowAll(false);
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className="h-11 pr-16 text-sm rounded-xl font-medium"
      />

      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
        {value && (
          <button
            type="button"
            aria-label="Xóa tỉnh thành"
            onClick={() => {
              onChange("");
              setShowAll(true);
              setOpen(true);
            }}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          aria-label="Mở danh sách 63 tỉnh thành"
          onClick={() => {
            setShowAll(true);
            setOpen((prev) => !prev);
          }}
          className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
        >
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </button>
      </div>

      {open && (
        <div
          role="listbox"
          aria-label="Danh sách 63 tỉnh thành Việt Nam"
          className="absolute z-50 mt-1.5 w-full max-h-60 overflow-y-auto rounded-xl border border-border bg-card shadow-lg py-1 text-xs"
        >
          {filteredProvinces.map((province) => {
            const isSelected = normalizeProvinceSearch(province) === normalizeProvinceSearch(value);
            return (
              <button
                key={province}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(province);
                  setShowAll(false);
                  setOpen(false);
                }}
                className={cn(
                  "w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-muted/70 transition-colors cursor-pointer",
                  isSelected && "bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-300 font-semibold"
                )}
              >
                <span>{province}</span>
                {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
