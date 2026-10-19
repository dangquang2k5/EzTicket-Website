export interface MockTicketType {
  id: number;
  name: string;
  price: number;
  totalQuantity: number;
  soldQuantity: number;
  maxPerOrder: number;
  status: "OPEN" | "SOLD_OUT" | "CLOSED";
  benefits: string[];
  color: string;
  zone: string;
}

export interface MockEvent {
  id: number;
  title: string;
  slug: string;
  category: {
    id: number;
    name: string;
    slug: string;
  };
  description: string;
  longDescription: string;
  bannerUrl: string;
  venue: string;
  city: "Hà Nội" | "TP. Hồ Chí Minh" | "Đà Nẵng" | "Cần Thơ";
  startTime: string; // ISO date string
  endTime: string;
  status: "OPEN" | "SOLD_OUT" | "CLOSED" | "ENDED" | "DRAFT";
  minPrice: number;
  maxPrice: number;
  ticketTypes: MockTicketType[];
  organizer: {
    name: string;
    avatar: string;
    contact: string;
  };
}

export const MOCK_EVENTS: MockEvent[] = [
  {
    id: 1,
    title: "Symphony of the Future: Hòa Nhạc Điện Tử 2026",
    slug: "symphony-of-the-future-2026",
    category: {
      id: 1,
      name: "Âm nhạc & Concert",
      slug: "music",
    },
    description: "Đại nhạc hội giao hưởng kết hợp ánh sáng laser và visual mapping 3D đỉnh cao lớn nhất năm 2026.",
    longDescription: `Symphony of the Future 2026 là sự kết hợp táo bạo giữa dàn nhạc giao hưởng 80 nhạc công tài hoa cùng dàn DJ điện tử hàng đầu thế giới.

Khán giả sẽ được chìm đắm trong không gian âm thanh vòm Dolby Atmos đa chiều, hệ thống đèn laser 360 độ và màn hình LED 8K siêu khủng bao trọn toàn bộ sân khấu.

Quy định sự kiện:
- Sự kiện dành cho khán giả từ 16 tuổi trở lên.
- Vui lòng mang theo vé điện tử (mã QR) và CCCD/Hộ chiếu để check-in tại cổng.
- Không mang theo đồ ăn, thức uống, vật sắc nhọn và chất cấm vào khu vực khán đài.`,
    bannerUrl: "https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?auto=format&fit=crop&w=1200&q=80",
    venue: "Trung tâm Hội nghị Quốc gia",
    city: "Hà Nội",
    startTime: "2026-11-20T19:30:00",
    endTime: "2026-11-20T23:00:00",
    status: "OPEN",
    minPrice: 650000,
    maxPrice: 2500000,
    organizer: {
      name: "EzTicket Entertainment",
      avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
      contact: "hotro@ezticket.vn",
    },
    ticketTypes: [
      {
        id: 101,
        name: "VIP Hoàng Gia (VIP Lounge)",
        price: 2500000,
        totalQuantity: 200,
        soldQuantity: 145,
        maxPerOrder: 4,
        status: "OPEN",
        benefits: ["Vị trí ghế sofa chính diện sân khấu", "Lối đi riêng & Check-in ưu tiên không xếp hàng", "Tiệc Teabreak & Rượu vang cao cấp", "Quà tặng lưu niệm bản giới hạn"],
        color: "amber",
        zone: "Khu VIP A",
      },
      {
        id: 102,
        name: "Standard Tiêu Chuẩn (Khán đài B)",
        price: 1200000,
        totalQuantity: 800,
        soldQuantity: 620,
        maxPerOrder: 6,
        status: "OPEN",
        benefits: ["Ghế ngồi đệm êm ái tầm nhìn trực diện", "Tặng kèm Lightstick cổ vũ chính hãng", "Nước khoáng đóng chai"],
        color: "blue",
        zone: "Khán đài B",
      },
      {
        id: 103,
        name: "Economy Tiết Kiệm (Khán đài C)",
        price: 650000,
        totalQuantity: 500,
        soldQuantity: 480,
        maxPerOrder: 6,
        status: "OPEN",
        benefits: ["Ghế ngồi tầng 2 góc nhìn bao quát toàn cảnh", "Tặng kèm sticker sự kiện"],
        color: "emerald",
        zone: "Khán đài C",
      },
    ],
  },
  {
    id: 2,
    title: "Vietnam Tech Innovators Summit 2026",
    slug: "vietnam-tech-innovators-summit-2026",
    category: {
      id: 2,
      name: "Hội thảo & Workshop",
      slug: "workshop",
    },
    description: "Diễn đàn công nghệ và trí tuệ nhân tạo lớn nhất Đông Nam Á quy tụ hơn 50 chuyên gia quốc tế.",
    longDescription: `Vietnam Tech Innovators Summit 2026 thảo luận về các xu hướng đột phá: Trí tuệ nhân tạo thế hệ mới (Agentic AI), Công nghệ Bán dẫn và An ninh mạng lượng tử.

Chương trình bao gồm:
- 10 Phiên Keynote từ các diễn giả từ Google, Microsoft, OpenAI và các tập đoàn công nghệ hàng đầu.
- Khu triển lãm Expo giới thiệu hơn 100 sản phẩm DeepTech.
- Phiên Networking kết nối đầu tư 1:1 với hơn 30 quỹ đầu tư mạo hiểm.`,
    bannerUrl: "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80",
    venue: "Trung tâm Triển lãm & Hội chợ Sài Gòn (SECC)",
    city: "TP. Hồ Chí Minh",
    startTime: "2026-12-05T08:30:00",
    endTime: "2026-12-06T17:30:00",
    status: "OPEN",
    minPrice: 500000,
    maxPrice: 3200000,
    organizer: {
      name: "TechHub Vietnam",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
      contact: "events@techhub.vn",
    },
    ticketTypes: [
      {
        id: 201,
        name: "All-Access Pass VIP",
        price: 3200000,
        totalQuantity: 150,
        soldQuantity: 110,
        maxPerOrder: 4,
        status: "OPEN",
        benefits: ["Tham dự toàn bộ 2 ngày hội thảo & khu triển lãm", "Bữa trưa Networking 5 sao cùng Diễn giả", "Quyền truy cập thư viện Slide & Video sau hội thảo", "Vé tham dự dạ tiệc VIP Gala Dinner"],
        color: "amber",
        zone: "Khu VIP Bàn tròn",
      },
      {
        id: 202,
        name: "Standard Conference Pass",
        price: 1500000,
        totalQuantity: 600,
        soldQuantity: 340,
        maxPerOrder: 6,
        status: "OPEN",
        benefits: ["Tham dự tất cả phiên thuyết trình chính", "Tea-break giải lao giữa giờ", "Tài liệu hội thảo bản kỹ thuật số"],
        color: "blue",
        zone: "Khu Hội thảo Chính",
      },
      {
        id: 203,
        name: "Student Pass (Dành cho sinh viên)",
        price: 500000,
        totalQuantity: 200,
        soldQuantity: 195,
        maxPerOrder: 2,
        status: "OPEN",
        benefits: ["Tham dự ngày 2 của sự kiện", "Khu vực ghế dành riêng sinh viên (yêu cầu xuất trình thẻ SV)"],
        color: "emerald",
        zone: "Khu vực Sinh viên",
      },
    ],
  },
  {
    id: 3,
    title: "Danang International Marathon 2026",
    slug: "danang-international-marathon-2026",
    category: {
      id: 3,
      name: "Sự kiện Thể thao",
      slug: "sports",
    },
    description: "Giải chạy marathon quốc tế đón bình minh trên cung đường biển đẹp nhất hành tinh tại Đà Nẵng.",
    longDescription: `Cùng chinh phục cung đường chạy ven biển tuyệt đẹp Đà Nẵng, băng qua cầu Rồng và ngắm bình minh trên bán đảo Sơn Trà.

Cự ly thi đấu:
- 42KM Full Marathon
- 21KM Half Marathon
- 10KM & 5KM Chạy phong trào

Toàn bộ VĐV hoàn thành hợp lệ đều nhận huy chương hoàn thành mạ vàng đặc sắc.`,
    bannerUrl: "https://images.unsplash.com/photo-1452626038306-9aae5e071dd3?auto=format&fit=crop&w=1200&q=80",
    venue: "Công viên Biển Đông, Đường Võ Nguyên Giáp",
    city: "Đà Nẵng",
    startTime: "2026-11-28T04:00:00",
    endTime: "2026-11-28T11:00:00",
    status: "OPEN",
    minPrice: 450000,
    maxPrice: 1600000,
    organizer: {
      name: "Danang Marathon Association",
      avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80",
      contact: "marathon@danang.gov.vn",
    },
    ticketTypes: [
      {
        id: 301,
        name: "Bib 42KM Full Marathon",
        price: 1600000,
        totalQuantity: 1000,
        soldQuantity: 850,
        maxPerOrder: 5,
        status: "OPEN",
        benefits: ["Bộ Racekit cao cấp: Áo Finisher, BIB gắn chip tính giờ điện tử", "Huy chương Finisher mạ kim loại cao cấp", "Bảo hiểm thi đấu thể thao chuyên nghiệp"],
        color: "amber",
        zone: "Cổng Xuất Phát 42K",
      },
      {
        id: 302,
        name: "Bib 21KM Half Marathon",
        price: 1200000,
        totalQuantity: 1500,
        soldQuantity: 1420,
        maxPerOrder: 5,
        status: "OPEN",
        benefits: ["Áo thi đấu Singlet, BIB gắn chip", "Huy chương hoàn thành cự ly 21K", "Trạm tiếp nước điện giải dọc đường"],
        color: "blue",
        zone: "Cổng Xuất Phát 21K",
      },
      {
        id: 303,
        name: "Bib 10KM / 5KM Fun Run",
        price: 450000,
        totalQuantity: 2000,
        soldQuantity: 1980,
        maxPerOrder: 10,
        status: "OPEN",
        benefits: ["Áo T-shirt lưu niệm sự kiện", "Huy chương hoàn thành chặng đua"],
        color: "emerald",
        zone: "Cổng Xuất Phát 5K/10K",
      },
    ],
  },
  {
    id: 4,
    title: "Vở Kịch Kinh Điển: Vũ Điệu Hoàng Gia",
    slug: "vu-dieu-hoang-gia-theatre-2026",
    category: {
      id: 4,
      name: "Nghệ thuật & Kịch",
      slug: "arts",
    },
    description: "Vở kịch sân khấu tái hiện bối cảnh cung đình tráng lệ với sự tham gia của các nghệ sĩ gạo cội.",
    longDescription: `Được dàn dựng công phu với hơn 100 bộ trang phục hoàng gia phục dựng tỉ mỉ theo sử liệu, vở kịch đem đến cho khán giả góc nhìn sâu sắc về văn hóa, tình yêu và những thăng trầm lịch sử.`,
    bannerUrl: "https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?auto=format&fit=crop&w=1200&q=80",
    venue: "Nhà hát Lớn Hà Nội",
    city: "Hà Nội",
    startTime: "2026-12-18T20:00:00",
    endTime: "2026-12-18T22:30:00",
    status: "OPEN",
    minPrice: 400000,
    maxPrice: 1800000,
    organizer: {
      name: "Nhà hát Kịch Quốc Gia",
      avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80",
      contact: "ticket@hanoiopera.org",
    },
    ticketTypes: [
      {
        id: 401,
        name: "Hạng Ghế VIP Tầng 1 (Orchestra)",
        price: 1800000,
        totalQuantity: 80,
        soldQuantity: 65,
        maxPerOrder: 4,
        status: "OPEN",
        benefits: ["Ghế nhung trung tâm tầm nhìn cận cảnh biểu cảm diễn viên", "Tập sách ảnh giới thiệu vở diễn có chữ ký đạo diễn"],
        color: "amber",
        zone: "Tầng 1 Hàng A-D",
      },
      {
        id: 402,
        name: "Hạng Ghế Hạng Nhất (First Tier)",
        price: 900000,
        totalQuantity: 200,
        soldQuantity: 150,
        maxPerOrder: 6,
        status: "OPEN",
        benefits: ["Ghế ngồi thoải mái tầng 1 hàng E-L", "Âm thanh mộc trung thực"],
        color: "blue",
        zone: "Tầng 1 Hàng E-L",
      },
      {
        id: 403,
        name: "Hạng Ghế Ban Công (Balcony)",
        price: 400000,
        totalQuantity: 120,
        soldQuantity: 120,
        maxPerOrder: 4,
        status: "SOLD_OUT",
        benefits: ["Góc nhìn toàn cảnh nhà hát từ trên cao"],
        color: "emerald",
        zone: "Tầng 2 Ban công",
      },
    ],
  },
  {
    id: 5,
    title: "Indie Rock Night Live: Những Kẻ Mộng Mơ",
    slug: "indie-rock-night-live-2026",
    category: {
      id: 1,
      name: "Âm nhạc & Concert",
      slug: "music",
    },
    description: "Đêm nhạc Indie Rock mộc mạc và cảm xúc cùng 5 ban nhạc trẻ được yêu thích nhất hiện nay.",
    longDescription: `Một đêm nhạc ngoài trời dưới ánh đèn vàng ấm cúng, nơi bạn cùng người thân yêu ngân nga những giai điệu acoustic và rock ballad sâu lắng.`,
    bannerUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80",
    venue: "Sân vận động Hoa Lư, Quận 1",
    city: "TP. Hồ Chí Minh",
    startTime: "2026-11-15T18:00:00",
    endTime: "2026-11-15T22:30:00",
    status: "OPEN",
    minPrice: 350000,
    maxPrice: 950000,
    organizer: {
      name: "Dreamers Music Lab",
      avatar: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=200&q=80",
      contact: "hello@dreamers.vn",
    },
    ticketTypes: [
      {
        id: 501,
        name: "VIP Fanzone (Đứng sát sân khấu)",
        price: 950000,
        totalQuantity: 300,
        soldQuantity: 280,
        maxPerOrder: 4,
        status: "OPEN",
        benefits: ["Khu vực đứng sát hàng rào sân khấu giao lưu nghệ sĩ", "Tặng kèm áo thun ban nhạc", "Poster có chữ ký"],
        color: "amber",
        zone: "Fanzone Sát Sân Khấu",
      },
      {
        id: 502,
        name: "GA Standing (Khu đứng tự do)",
        price: 350000,
        totalQuantity: 1000,
        soldQuantity: 750,
        maxPerOrder: 6,
        status: "OPEN",
        benefits: ["Khu vực đứng tự do hòa cùng không khí âm nhạc sôi động", "Vòng tay check-in phát sáng"],
        color: "blue",
        zone: "Khu vực Đứng Tự Do",
      },
    ],
  },
];
