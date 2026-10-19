import React from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { buttonVariants } from "@/components/ui/button";
import { Ticket, ArrowLeft, Home } from "lucide-react";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-5">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-primary/10 text-primary">
            <Ticket className="h-10 w-10" />
          </div>
          <div className="space-y-2">
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">404</h1>
            <h2 className="text-xl font-bold">Không tìm thấy trang yêu cầu</h2>
            <p className="text-sm text-muted-foreground">
              Trang bạn đang tìm kiếm có thể đã bị đổi tên, xóa hoặc tạm thời không khả dụng.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link href="/" className={cn(buttonVariants(), "gap-2")}>
              <Home className="h-4 w-4" /> Về trang chủ
            </Link>
            <Link href="/events" className={cn(buttonVariants({ variant: "outline" }), "gap-2")}>
              <ArrowLeft className="h-4 w-4" /> Khám phá sự kiện
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
