export const SHARE_PLATFORMS = [
  "email",
  "linkedin",
  "instagram",
  "facebook",
  "x",
  "whatsapp",
  "tiktok",
  "telegram",
  "discord",
  "reddit",
] as const;

export type SharePlatform = (typeof SHARE_PLATFORMS)[number];

export type ShareChannel = SharePlatform | "copyLink";

export type ShareLink = { href: string; copyUrl: string | null };

export const SHARE_CAMPAIGN = "confirmation_page";

const UTM_SOURCE_OVERRIDES: Partial<Record<ShareChannel, string>> = {
  email: "mail",
  copyLink: "share_link",
};

const COPY_AND_OPEN_HOMES = {
  instagram: "https://www.instagram.com/",
  tiktok: "https://www.tiktok.com/",
  discord: "https://discord.com/app",
} as const;

type ShareTarget = { taggedUrl: string; title: string };

const SHARE_INTENTS: Record<
  Exclude<SharePlatform, keyof typeof COPY_AND_OPEN_HOMES>,
  (target: ShareTarget) => string
> = {
  email: ({ taggedUrl, title }) =>
    `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${title}\n${taggedUrl}`)}`,
  linkedin: ({ taggedUrl }) =>
    `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(taggedUrl)}`,
  facebook: ({ taggedUrl }) =>
    `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(taggedUrl)}`,
  x: ({ taggedUrl, title }) =>
    `https://x.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(taggedUrl)}`,
  whatsapp: ({ taggedUrl, title }) =>
    `https://wa.me/?text=${encodeURIComponent(`${title} ${taggedUrl}`)}`,
  telegram: ({ taggedUrl, title }) =>
    `https://t.me/share/url?url=${encodeURIComponent(taggedUrl)}&text=${encodeURIComponent(title)}`,
  reddit: ({ taggedUrl, title }) =>
    `https://www.reddit.com/submit?url=${encodeURIComponent(taggedUrl)}&title=${encodeURIComponent(title)}`,
};

export function withShareUtm({
  url,
  channel,
}: {
  url: string;
  channel: ShareChannel;
}): string {
  const taggedUrl = new URL(url);
  taggedUrl.searchParams.set(
    "utm_source",
    UTM_SOURCE_OVERRIDES[channel] ?? channel,
  );
  taggedUrl.searchParams.set("utm_campaign", SHARE_CAMPAIGN);
  return taggedUrl.toString();
}

export function buildShareLink({
  platform,
  url,
  title,
}: {
  platform: SharePlatform;
  url: string;
  title: string;
}): ShareLink {
  const taggedUrl = withShareUtm({ url, channel: platform });

  if (isCopyAndOpenPlatform(platform)) {
    return { href: COPY_AND_OPEN_HOMES[platform], copyUrl: taggedUrl };
  }

  return { href: SHARE_INTENTS[platform]({ taggedUrl, title }), copyUrl: null };
}

export function displayShareUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function isCopyAndOpenPlatform(
  platform: SharePlatform,
): platform is keyof typeof COPY_AND_OPEN_HOMES {
  return platform in COPY_AND_OPEN_HOMES;
}
