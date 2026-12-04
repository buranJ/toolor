import { uploadedCoverUrl, type HomepageCovers } from "@/data/homepage-cover-slots";
import { getDictionary, localePath, type Locale } from "@/i18n";

import { HeroScrollVideo } from "./hero-scroll-video";

export interface HeroSectionContent {
  kicker: string;
  /** Brand wordmark — never translated. */
  title: string;
  description: string;
  primaryCta: { href: string; label: string };
  secondaryCta: { href: string; label: string };
}

export function HeroSection({ locale, covers }: { locale: Locale; covers: HomepageCovers }) {
  const d = getDictionary(locale);

  // The first visit immediately shows the poster. Motion is enabled only
  // after compressed samples are buffered and a native frame draws correctly.

  const content: HeroSectionContent = {
    kicker: d.home.hero.kicker,
    title: "Modern nomads",
    description: d.home.hero.description,
    primaryCta: {
      href: localePath(locale, "/catalog"),
      label: d.home.hero.primaryCta,
    },
    secondaryCta: {
      href: localePath(locale, "/about"),
      label: d.home.hero.secondaryCta,
    },
  };

  return (
    <section
      aria-label={d.home.hero.sectionAria}
      className="relative"
      data-scroll-anchor="hero"
    >
      {/* Responsive full-bleed scroll scene. Mobile receives a dedicated
          portrait encode; desktop receives the wide master. */}
      <HeroScrollVideo
        content={content}
        className="-mt-[var(--header-height)]"
        desktopPoster={uploadedCoverUrl(covers, "heroDesktop") ?? undefined}
        mobilePoster={uploadedCoverUrl(covers, "heroMobile") ?? undefined}
      />
    </section>
  );
}
