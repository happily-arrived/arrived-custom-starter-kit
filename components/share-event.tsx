"use client";

import { CheckIcon, CopyIcon, LinkIcon, SendIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { SocialIcon } from "react-social-icons";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  buildShareLink,
  displayShareUrl,
  SHARE_PLATFORMS,
  type SharePlatform,
  withShareUtm,
} from "@/lib/happily/share-links";

type ShareEventProps = {
  url: string;
  title: string;
};

const PLATFORM_LABELS: Record<SharePlatform, string> = {
  email: "Email",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X",
  whatsapp: "WhatsApp",
  tiktok: "TikTok",
  telegram: "Telegram",
  discord: "Discord",
  reddit: "Reddit",
};

const COPY_FAILED_MESSAGE =
  "Couldn't copy the link. Copy it from the field below.";
const COPIED_STATE_DURATION_MILLISECONDS = 2000;

export function ShareEvent({ url, title }: ShareEventProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-12 items-center gap-2.5 rounded-(--event-border-radius) border border-(--event-base-text)/20 px-5 py-[11px] text-base font-semibold text-(--event-base-text) transition hover:bg-(--event-base-text)/5"
        >
          <SendIcon aria-hidden className="size-5" />
          Share Event
        </button>
      </DialogTrigger>
      <DialogContent className="p-4 sm:p-6">
        <DialogTitle className="text-lg">Share Event</DialogTitle>
        <DialogDescription className="sr-only">
          Share this event or copy its link.
        </DialogDescription>
        <ShareEventBody url={url} title={title} />
      </DialogContent>
    </Dialog>
  );
}

function ShareEventBody({ url, title }: ShareEventProps) {
  const [statusMessage, setStatusMessage] = useState("");

  return (
    <div className="grid min-w-0 gap-4">
      <SharePlatformGrid
        url={url}
        title={title}
        onStatusChange={setStatusMessage}
      />
      <p
        role="status"
        aria-live="polite"
        className="min-h-5 text-center text-sm"
      >
        {statusMessage}
      </p>
      <div className="flex items-center gap-4">
        <div className="h-px flex-1 bg-(--event-base-text)/20" />
        <span className="text-sm font-semibold text-(--event-base-text)/60">
          OR
        </span>
        <div className="h-px flex-1 bg-(--event-base-text)/20" />
      </div>
      <CopyLinkField url={url} onStatusChange={setStatusMessage} />
    </div>
  );
}

function SharePlatformGrid({
  url,
  title,
  onStatusChange,
}: ShareEventProps & { onStatusChange: (message: string) => void }) {
  return (
    <ul className="grid grid-cols-4 gap-x-1 gap-y-4 sm:grid-cols-5">
      {SHARE_PLATFORMS.map((platform) => {
        const label = PLATFORM_LABELS[platform];
        const { href, copyUrl } = buildShareLink({ platform, url, title });

        return (
          <li key={platform} className="min-w-0">
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              // The copy starts inside the click and is not awaited, and the
              // default is not prevented, so the browser follows the link in
              // the same user gesture and the new tab is not treated as a pop-up.
              onClick={() => {
                if (copyUrl === null) return;

                void copyToClipboard(copyUrl).then((wasCopied) =>
                  onStatusChange(
                    wasCopied
                      ? `Link copied. Paste it in ${label}.`
                      : COPY_FAILED_MESSAGE,
                  ),
                );
              }}
              className="group flex flex-col items-center gap-2"
            >
              <span className="inline-flex rounded-full border border-(--event-base-text)/15 transition group-hover:bg-(--event-base-text)/5 group-focus-visible:bg-(--event-base-text)/5">
                <SocialIcon
                  as="span"
                  network={platform}
                  bgColor="transparent"
                  fgColor="currentColor"
                  aria-hidden
                  style={{ width: 40, height: 40 }}
                />
              </span>
              <span className="text-xs font-semibold">{label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function CopyLinkField({
  url,
  onStatusChange,
}: {
  url: string;
  onStatusChange: (message: string) => void;
}) {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;

    const timeout = setTimeout(
      () => setIsCopied(false),
      COPIED_STATE_DURATION_MILLISECONDS,
    );
    return () => clearTimeout(timeout);
  }, [isCopied]);

  async function handleCopy() {
    if (isCopied) return;

    const wasCopied = await copyToClipboard(
      withShareUtm({ url, channel: "copyLink" }),
    );
    setIsCopied(wasCopied);
    onStatusChange(wasCopied ? "" : COPY_FAILED_MESSAGE);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-(--event-border-radius) border border-(--event-base-text)/15 bg-(--event-base-text)/5 px-3 py-2.5">
        <LinkIcon aria-hidden className="size-5 shrink-0 opacity-60" />
        <span className="truncate text-base select-all">
          {displayShareUrl(url)}
        </span>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-(--event-border-radius) bg-(--event-primary-bg) px-4 text-sm font-semibold text-(--event-primary-text) transition hover:bg-(--event-primary-bg)/85 sm:w-auto"
      >
        {isCopied ? (
          <CheckIcon aria-hidden className="size-4" />
        ) : (
          <CopyIcon aria-hidden className="size-4" />
        )}
        {isCopied ? "Copied Link!" : "Copy Link"}
      </button>
    </div>
  );
}

async function copyToClipboard(value: string): Promise<boolean> {
  if (!navigator.clipboard) {
    return false;
  }

  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
