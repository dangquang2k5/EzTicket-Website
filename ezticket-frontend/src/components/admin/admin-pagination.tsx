"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ADMIN_PAGE_SIZE_OPTIONS } from "@/hooks/use-client-pagination";
import { getVisiblePages } from "@/components/ui/pagination-bar";

interface AdminPaginationProps {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  itemLabel: string;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: readonly number[];
}

/**
 * Shared table footer pagination bar for EzTicket Admin list views.
 */
export function AdminPagination({
  currentPage,
  pageSize,
  totalItems,
  totalPages,
  itemLabel,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = ADMIN_PAGE_SIZE_OPTIONS,
}: AdminPaginationProps) {
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const visiblePages = getVisiblePages(currentPage, totalPages);

  return (
    <div className="border-t border-border px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-muted/30">
      <p className="text-xs text-muted-foreground">
        Hiển thị {startItem}–{endItem} /{" "}
        <span className="font-semibold text-foreground">{totalItems}</span> {itemLabel}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="hidden sm:inline">Hiển thị</span>
          <select
            aria-label={`Số ${itemLabel} mỗi trang`}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-7 rounded-lg border border-border bg-card px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 cursor-pointer"
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size} / trang
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={currentPage <= 1}
            aria-label="Trang trước"
            onClick={() => onPageChange(currentPage - 1)}
            className="h-7 w-7 p-0 rounded-lg cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          {visiblePages.map((token) =>
            typeof token === "number" ? (
              <button
                key={token}
                type="button"
                aria-label={`Trang ${token}`}
                aria-current={token === currentPage ? "page" : undefined}
                onClick={() => onPageChange(token)}
                className={cn(
                  "h-7 min-w-7 px-1.5 text-xs rounded-lg font-semibold transition-all cursor-pointer",
                  token === currentPage
                    ? "bg-[#0F766E] text-white"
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
            disabled={currentPage >= totalPages}
            aria-label="Trang sau"
            onClick={() => onPageChange(currentPage + 1)}
            className="h-7 w-7 p-0 rounded-lg cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
