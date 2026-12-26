"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { publicGet } from "@/lib/events-api";

type Category = { slug: string; name: string };

export function FooterCategories() {
  const pathname = usePathname();
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    publicGet<Category[]>("/api/categories", controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setCategories(Array.isArray(data) ? data.slice(0, 5) : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCategories([]);
      });
    return () => controller.abort();
  }, [pathname]);

  if (!categories.length) return <li><Link href="/events">Tất cả sự kiện</Link></li>;
  return categories.map(cat => (
    <li key={cat.slug}>
      <Link href={{ pathname: "/events", query: { category: cat.slug } }} className="hover:text-amber-300 transition-colors">
        {cat.name}
      </Link>
    </li>
  ));
}
