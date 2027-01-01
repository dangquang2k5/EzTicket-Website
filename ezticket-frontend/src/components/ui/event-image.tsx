"use client";

import React, { useState } from "react";
import Image from "next/image";
import { catalogImage } from "@/lib/catalog-image";

const DEFAULT_FALLBACK = "/event-placeholder.svg";

interface EventImageProps {
  src?: string | null;
  alt: string;
  fallbackSrc?: string;
  fill?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
  className?: string;
  priority?: boolean;
  catalog?: boolean;
  fetchPriority?: "low" | "auto" | "high";
}

/**
 * Hiển thị ảnh sự kiện/ban tổ chức qua next/image (unoptimized) kèm nền dự phòng nội bộ
 * để không nhấp nháy nền đen khi mạng chậm hoặc lỗi CDN.
 */
export function EventImage({
  src,
  alt,
  fallbackSrc = DEFAULT_FALLBACK,
  fill = true,
  width,
  height,
  sizes,
  className,
  priority = false,
  catalog = false,
  fetchPriority,
}: EventImageProps) {
  const cleanSrc = src && src.trim() ? src.trim() : fallbackSrc;
  const preview = catalog ? catalogImage(cleanSrc) : cleanSrc;
  const [failed, setFailed] = useState<string | null>(null);
  const resolvedSrc = failed === cleanSrc ? fallbackSrc : failed === preview ? cleanSrc : preview;

  return (
    <Image
      src={resolvedSrc}
      alt={alt}
      unoptimized
      fill={fill}
      width={fill ? undefined : width}
      height={fill ? undefined : height}
      sizes={sizes}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : fetchPriority}
      className={className}
      onError={() => {
        if (resolvedSrc !== fallbackSrc) {
          setFailed(resolvedSrc);
        }
      }}
    />
  );
}
