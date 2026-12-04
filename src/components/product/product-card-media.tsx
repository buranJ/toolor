"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { ResilientEditorialImage } from "@/components/media/resilient-editorial-image";
import { ProductPhotoPending } from "@/components/media/product-photo-pending";
import type { ProductImage } from "@/types";

/** Fetch the alternate photo on real interaction, not for every off-screen card. */
export function ProductCardMedia({
  href,
  images,
  priority,
  sizes,
  fallbackLabel,
  photoSoon,
  allowAlternate = true,
}: {
  href: string;
  images: ProductImage[];
  priority: boolean;
  sizes: string;
  fallbackLabel: string;
  photoSoon: string;
  allowAlternate?: boolean;
}) {
  const [requested, setRequested] = useState(false);
  const [active, setActive] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const alternate = allowAlternate ? images[1] : undefined;
  function activate() {
    setRequested(true);
    setActive(true);
  }
  return (
    <Link
      className="block"
      href={href}
      onFocus={activate}
      onBlur={() => setActive(false)}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") activate();
      }}
      onPointerLeave={() => setActive(false)}
    >
      <div className="bg-stone relative aspect-[3/4] overflow-hidden">
        {images.length ? (
          <ResilientEditorialImage
            className="product-card-media object-cover"
            images={images}
            priority={priority}
            sizes={sizes}
            fallbackLabel={fallbackLabel}
            fallback={
              <ProductPhotoPending
                className="absolute inset-0"
                label={photoSoon}
              />
            }
          />
        ) : (
          <ProductPhotoPending className="absolute inset-0" label={photoSoon} />
        )}
        {requested && alternate && !failed ? (
          <Image
            alt=""
            aria-hidden="true"
            fill
            sizes={sizes}
            src={alternate.url}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={`product-card-media object-cover ${active && loaded ? "opacity-100" : "opacity-0"}`}
          />
        ) : null}
      </div>
    </Link>
  );
}
