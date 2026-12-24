import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { ArrowLeft, Lock, LogIn } from "lucide-react";
import EbookViewer from "@/components/shared/EbookViewer";

export default async function EbookViewPage({
  params,
}: {
  params: Promise<{ id: string; locale: string }>;
}) {
  const { id } = await params;
  const locale  = await getLocale();

  const ebook = await prisma.ebook.findUnique({
    where:   { id },
    include: { category: true, author: true },
  });
  if (!ebook) notFound();

  const t = await getTranslations("reader");
  const backHref     = `/${locale}/ebooks`;
  const displayTitle = locale === "km" && ebook.titleKm ? ebook.titleKm : ebook.title;

  const session = await auth();
  const isAdmin = session?.user?.role === "ADMIN";

  /* ── Protected ebook: require login ──────────────────────────────────── */
  if (!ebook.isPublic && !session) {
    // Show a login wall instead of 404 so users know the resource exists
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-gray-100 p-6 text-center">
        <Lock aria-hidden className="mb-4 h-8 w-8 text-gray-500" />
        <h1 className="text-2xl font-bold text-gray-900">{t("membersOnly")}</h1>
        <p className="mt-2 max-w-md text-base leading-relaxed text-gray-600">{t("membersOnlyHint", { title: displayTitle })}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={`/${locale}/member/login`}
            className="flex min-h-11 items-center gap-2 rounded-lg bg-gray-900 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-gray-700">
            <LogIn className="h-4 w-4" />{t("signIn")}
          </Link>
          <Link href={backHref}
            className="flex min-h-11 items-center gap-2 rounded-lg border border-gray-300 bg-white px-5 py-2 text-sm font-semibold text-gray-800 transition-colors hover:border-gray-500">
            <ArrowLeft className="h-4 w-4" />{t("back")}
          </Link>
        </div>
      </main>
    );
  }

  // Increment view (only for the viewer, not the login-wall)
  await prisma.ebook.update({ where: { id }, data: { views: { increment: 1 } } });

  /* ── Access URL: route through the secure download endpoint ─────────── */
  // For protected ebooks the direct fileUrl is never sent to the browser;
  // we always use the /api/ebooks/[id]/download proxy which re-checks auth.
  const accessUrl = !ebook.isPublic
    ? `/api/ebooks/${id}/download`
    : ebook.fileUrl;

  return (
    <EbookViewer
      id={id} type={ebook.ebookType} url={accessUrl} title={displayTitle}
      author={ebook.author?.name} coverImage={ebook.coverImage}
      membersOnly={!ebook.isPublic} backHref={backHref}
      // For protected e-books only admins may open the file outside the reader
      originalUrl={ebook.isPublic || isAdmin ? accessUrl : undefined}
    />
  );
}
