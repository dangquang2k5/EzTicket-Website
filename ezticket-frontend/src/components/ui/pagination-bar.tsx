"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PageToken = number | "ellipsis-left" | "ellipsis-right";

export function getVisiblePages(currentPage: number, totalPages: number): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: PageToken[] = [1];
  let windowStart = Math.max(2, currentPage - 1);
  let windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (currentPage <= 3) {
    windowStart = 2;
    windowEnd = 4;
  } else if (currentPage >= totalPages - 2) {
    windowStart = totalPages - 3;
    windowEnd = totalPages - 1;
  }

  if (windowStart > 2) {
    pages.push(windowStart === 3 ? 2 : "ellipsis-left");
  }
  for (let p = windowStart; p <= windowEnd; p += 1) {
    pages.push(p);
  }
  if (windowEnd < totalPages - 1) {
    pages.push(windowEnd === totalPages - 2 ? totalPages - 1 : "ellipsis-right");
  }

  pages.push(totalPages);
  return pages;
}

interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  displayedCount?: number;
  itemLabel: string;
  ariaLabel?: string;
  disabled?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: readonly number[];
  showRangeSummary?: boolean;
  className?: string;
}

/**
 * Shared numbered pagination control for customer list and catalog pages.
 */
export function PaginationBar({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  displayedCount,
  itemLabel,
  ariaLabel = "Phân trang",
  disabled = false,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [6, 12, 24],
  showRangeSummary = true,
  className,
}: PaginationBarProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const safeCurrentPage = Math.max(1, Math.min(safeTotalPages, currentPage));
  const startItem = totalItems === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endItem =
    totalItems === 0
      ? 0
      : displayedCount !== undefined && safeCurrentPage === 1 && totalItems > 0 && displayedCount > pageSize
        ? displayedCount
        : Math.min(
            displayedCount !== undefined
              ? startItem + Math.max(0, displayedCount - 1)
              : safeCurrentPage * pageSize,
            totalItems
          );
  const visiblePages = getVisiblePages(safeCurrentPage, safeTotalPages);

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 pt-5 mt-6 border-t border-border text-xs",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
        {showRangeSummary ? (
          <span>
            Hiển thị{" "}
            <strong className="text-foreground font-semibold">
              {startItem}–{endItem}
            </strong>{" "}
            / <strong className="text-foreground font-semibold">{totalItems}</strong> {itemLabel}
          </span>
        ) : (
          <span>
            Hiển thị <strong className="text-foreground font-semibold">{displayedCount ?? 0}</strong> /{" "}
            {totalItems} {itemLabel}
          </span>
        )}
        <span className="text-border">•</span>
        <span className="font-semibold text-foreground">
          Trang {safeCurrentPage} / {safeTotalPages}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {onPageSizeChange && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="hidden sm:inline">Hiển thị</span>
            <select
              aria-label={`Số ${itemLabel} mỗi trang`}
              value={pageSize}
              disabled={disabled}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-9 sm:h-8 rounded-xl border border-border bg-card px-2.5 text-base sm:text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 cursor-pointer"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size} / trang
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || safeCurrentPage <= 1}
            aria-label="Trang trước"
            onClick={() => onPageChange(safeCurrentPage - 1)}
            className="h-9 sm:h-8 px-2.5 rounded-xl text-xs gap-1 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Trước</span>
          </Button>

          {visiblePages.map((token) =>
            typeof token === "number" ? (
              <button
                key={token}
                type="button"
                disabled={disabled}
                aria-label={`Trang ${token}`}
                aria-current={token === safeCurrentPage ? "page" : undefined}
                onClick={() => onPageChange(token)}
                className={cn(
                  "h-9 min-w-9 sm:h-8 sm:min-w-8 px-2 text-xs rounded-xl font-semibold transition-all cursor-pointer disabled:cursor-not-allowed",
                  token === safeCurrentPage
                    ? "bg-[#0F766E] text-white shadow-xs"
                    : "text-muted-foreground hover:bg-muted border border-border bg-card"
                )}
              >
                {token}
              </button>
            ) : (
              <span
                key={token}
                aria-hidden="true"
                className="px-1 text-xs text-muted-foreground select-none"
              >
                …
              </span>
            )
          )}

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || safeCurrentPage >= safeTotalPages}
            aria-label="Trang sau"
            onClick={() => onPageChange(safeCurrentPage + 1)}
            className="h-9 sm:h-8 px-2.5 rounded-xl text-xs gap-1 cursor-pointer disabled:cursor-not-allowed"
          >
            <span className="hidden sm:inline">Sau</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </nav>
  );
}
