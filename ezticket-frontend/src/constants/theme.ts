export const EZ_THEME = {
  brand: {
    name: "EzTicket",
    tagline: "Hệ thống đặt vé sự kiện trực tuyến",
    primary: "#0F766E",
    primaryDark: "#134E4A",
    background: "#F7F5F0",
  },
  ticketTiers: {
    VIP: {
      label: "Vé VIP",
      badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-200",
      accentBorder: "border-teal-600",
      gradient: "from-teal-600/20 via-transparent to-transparent",
    },
    STANDARD: {
      label: "Vé Standard",
      badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-200",
      accentBorder: "border-teal-600",
      gradient: "from-teal-600/20 via-transparent to-transparent",
    },
    EARLY_BIRD: {
      label: "Vé Early Bird",
      badgeColor: "bg-rose-50 text-rose-700 border-rose-200",
      accentBorder: "border-rose-400",
      gradient: "from-rose-500/20 via-transparent to-transparent",
    },
    STUDENT: {
      label: "Vé Sinh viên",
      badgeColor: "bg-amber-50 text-amber-800 border-amber-200",
      accentBorder: "border-amber-400",
      gradient: "from-amber-500/20 via-transparent to-transparent",
    },
  },
  eventCategories: [
    { id: "1", name: "Tất cả", slug: "ALL" },
    { id: "2", name: "Âm nhạc", slug: "am-nhac" },
    { id: "3", name: "Công nghệ", slug: "cong-nghe" },
    { id: "4", name: "Thể thao", slug: "the-thao" },
    { id: "5", name: "Workshop", slug: "workshop" },
    { id: "6", name: "Nghệ thuật", slug: "nghe-thuat" },
  ],
};
