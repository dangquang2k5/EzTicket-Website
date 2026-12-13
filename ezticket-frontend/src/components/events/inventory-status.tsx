export function InventoryStatus({ live }: { live: boolean }) {
  return (
    <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className={`h-2 w-2 rounded-full ${live ? "bg-emerald-500" : "bg-amber-500 animate-pulse"}`} />
      {live ? "Số vé đang được cập nhật trực tiếp" : "Đang kết nối cập nhật số vé…"}
    </p>
  );
}
