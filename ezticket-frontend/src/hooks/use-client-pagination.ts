"use client";

import { useCallback, useMemo, useState } from "react";
import { paginate } from "../lib/pagination";

export const ADMIN_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
export const DEFAULT_ADMIN_PAGE_SIZE = 10;

/**
 * Manages client-side pagination state and clamps the active page during render
 * so filter changes or row deletions never leave an empty out-of-range page.
 */
export function useClientPagination<T>(
  items: T[],
  initialPageSize: number = DEFAULT_ADMIN_PAGE_SIZE
) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const { totalItems, totalPages, currentPage, paginatedItems } = useMemo(
    () => paginate(items, page - 1, pageSize),
    [items, page, pageSize]
  );

  const handlePageChange = useCallback(
    (nextPage: number) => {
      setPage(Math.max(1, Math.min(totalPages, nextPage)));
    },
    [totalPages]
  );

  const handlePageSizeChange = useCallback((nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
  }, []);

  const resetPage = useCallback(() => {
    setPage(1);
  }, []);

  return {
    currentPage,
    pageSize,
    totalItems,
    totalPages,
    paginatedItems,
    setPage: handlePageChange,
    setPageSize: handlePageSizeChange,
    resetPage,
  };
}
