<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## EzTicket

Đọc [hướng dẫn chung](../AGENTS.md) và giữ nguyên các khối Next.js tự quản lý ở trên.

- Tìm route trong `src/app`, component trong `src/components` và kiểu trong `src/types`. Dùng hệ thống giao diện hiện có trong `src/app/globals.css`. Giữ nhãn tiếng Việt, trạng thái tải, lỗi, rỗng và khả năng sử dụng trên mobile.
- Xem `src/lib/api.ts`, `src/lib/events-api.ts` và `next.config.ts` trước khi thêm URL. Kiểm tra helper đã ghép tiền tố nào. Giữ cơ chế refresh dùng chung và xử lý đăng xuất trong `src/lib/session.ts` cùng `src/context/auth-context.tsx`.
- Tồn kho theo suất nằm trong `src/hooks/use-event-inventory.ts`. Khi sửa checkout, xem [nghiệp vụ](../docs/ai/BUSINESS_RULES.md) và [hợp đồng API](../docs/ai/API_CONTRACT.md). Xác nhận kết quả thanh toán từ backend, không tin trạng thái do trình duyệt tự gửi.
- Xem `package.json`, `playwright.config.ts` và [lệnh kiểm tra](../docs/ai/CODING_STANDARDS.md) khi cần xác minh.
