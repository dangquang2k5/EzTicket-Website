/** The data index starts at zero. The page number displayed in the UI starts at one. */
export function paginate<T>(items: readonly T[], pageIndex: number, pageSize: number) {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.max(1, Math.min(pageIndex + 1, totalPages));
  const start = (currentPage - 1) * pageSize;
  return { totalItems, totalPages, currentPage, paginatedItems: items.slice(start, start + pageSize) };
}
