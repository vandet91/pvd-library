"use client";

import { Download, ExternalLink, Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { CoverFrame } from "@/components/discover/BookCard";
import { ReaderBar, readerVars } from "@/components/shared/ReaderShell";

// Lazy-load the heavy PDF reader (pdf.js) only when needed
const PdfReader = dynamic(() => import("@/components/shared/PdfReader"), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center bg-gray-100 text-gray-500">
      <Loader2 className="h-7 w-7 animate-spin" />
    </div>
  ),
});

interface EbookViewerProps {
  id: string;
  type: string;
  url: string;
  title: string;
  author?: string;
  coverImage?: string | null;
  membersOnly?: boolean;
  backHref: string;
  /** Set when the visitor may open the file outside the reader. */
  originalUrl?: string;
}

export default function EbookViewer({ id, type, url, title, author, coverImage, membersOnly, backHref, originalUrl }: EbookViewerProps) {
  const t = useTranslations("reader");
  const bar = { title, author, membersOnly, backHref };

  if (type === "PDF") return <PdfReader bookId={id} url={url} originalUrl={originalUrl} {...bar} />;

  const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-85";
  const cover = (
    <div className="mx-auto mb-7 w-40 sm:w-48">
      <CoverFrame book={{ title, coverImage, author: author ? { name: author } : null }} coverStyle="spine" coverFrame="shadow" />
    </div>
  );

  let content: React.ReactNode;
  if (type === "VIDEO") {
    // YouTube and Vimeo pages only play inside a frame through their embed addresses
    const yt    = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    const vimeo = url.match(/vimeo\.com\/(\d+)/);
    const embed = yt ? `https://www.youtube.com/embed/${yt[1]}?autoplay=0&rel=0` : vimeo ? `https://player.vimeo.com/video/${vimeo[1]}` : url;
    content = /\.(mp4|webm|ogg)(\?.*)?$/i.test(url) ? (
      <video controls className="max-h-[calc(100dvh-6rem)] max-w-full rounded-lg"><source src={url} />{t("noVideo")}</video>
    ) : (
      <iframe src={embed} title={title} allowFullScreen className="aspect-video max-h-[calc(100dvh-6rem)] w-full max-w-5xl rounded-lg bg-black"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" />
    );
  } else if (type === "AUDIO") {
    content = (
      <div className="w-full max-w-md text-center">
        {cover}
        <h2 className="text-xl font-bold leading-snug">{title}</h2>
        {author && <p className="mt-1 text-sm text-[var(--r-muted)]">{author}</p>}
        <audio controls className="mt-6 w-full"><source src={url} />{t("noAudio")}</audio>
        <a href={url} download className="mt-4 inline-flex h-11 items-center gap-2 text-sm text-[var(--r-muted)] underline-offset-4 hover:underline">
          <Download className="h-4 w-4" />{t("downloadAudio")}
        </a>
      </div>
    );
  } else {
    const epub = type === "EPUB";
    content = (
      <div className="w-full max-w-md text-center">
        {cover}
        <h2 className="text-xl font-bold leading-snug">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--r-muted)]">{epub ? t("epubHint") : t("linkHint")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {epub ? (
            <>
              <a href={url} download className={`${button} bg-[var(--r-ink)] text-[var(--r-bar)]`}><Download className="h-4 w-4" />{t("downloadEpub")}</a>
              <a href="https://www.amazon.com/sendtokindle" target="_blank" rel="noopener noreferrer" className={`${button} border border-[var(--r-line)]`}>
                <ExternalLink className="h-4 w-4" />{t("sendToKindle")}
              </a>
            </>
          ) : (
            <a href={url} target="_blank" rel="noopener noreferrer" className={`${button} bg-[var(--r-ink)] text-[var(--r-bar)]`}>
              <ExternalLink className="h-4 w-4" />{t("openLink")}
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={readerVars(type === "VIDEO" ? "night" : "light")} className="flex min-h-dvh flex-col bg-[var(--r-bg)] text-[var(--r-ink)]">
      <ReaderBar {...bar} />
      <main className="flex flex-1 items-center justify-center p-5">{content}</main>
    </div>
  );
}
