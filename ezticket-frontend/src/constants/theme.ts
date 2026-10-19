export const EZ_THEME = {
  brand: {
    name: "EzTicket",
    tagline: "Nền tảng đặt vé sự kiện trực tuyến",
    primary: "oklch(0.52 0.24 275)",
  },
  ticketTiers: {
    VIP: {
      label: "Hạng VIP",
      badgeColor: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
      accentBorder: "border-amber-500",
      gradient: "from-amber-500/20 via-transparent to-transparent",
    },
    STANDARD: {
      label: "Tiêu chuẩn (Standard)",
      badgeColor: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
      accentBorder: "border-blue-500",
      gradient: "from-blue-500/20 via-transparent to-transparent",
    },
    ECONOMY: {
      label: "Phổ thông (Economy)",
      badgeColor: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
      accentBorder: "border-emerald-500",
      gradient: "from-emerald-500/20 via-transparent to-transparent",
    },
  },
  eventCategories: [
    { id: "1", name: "Âm nhạc & Concert", slug: "music", icon: "Music" },
    { id: "2", name: "Hội thảo & Workshop", slug: "workshop", icon: "GraduationCap" },
    { id: "3", name: "Sự kiện Thể thao", slug: "sports", icon: "Trophy" },
    { id: "4", name: "Nghệ thuật & Kịch", slug: "arts", icon: "Palette" },
    { id: "5", name: "Công nghệ & Triển lãm", slug: "technology", icon: "Cpu" },
  ],
};
