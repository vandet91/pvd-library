import AdminShell from "@/components/admin/AdminShell";
import AdminBookSearchChat from "@/components/admin/AdminBookSearchChat";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await auth();

  const staffRoles = ["ADMIN", "LIBRARIAN", "STAFF"];
  if (!session || !staffRoles.includes(session.user?.role ?? "")) {
    redirect(`/${locale}/auth/login`);
  }

  const [libNameRow, aiAdminRow] = await Promise.all([
    prisma.settings.findUnique({ where: { key: "LIBRARY_NAME" } }),
    prisma.settings.findUnique({ where: { key: "AI_SEARCH_ADMIN" } }),
  ]);
  const libraryName   = libNameRow?.value ?? "PVD Library";
  const aiAdminEnabled = aiAdminRow?.value !== "false"; // default true

  return (
    <>
      <AdminShell
        role={session.user?.role ?? "STAFF"}
        libraryName={libraryName}
        adminName={session.user?.name ?? "Admin"}
        adminEmail={session.user?.email ?? ""}
        aiEnabled={aiAdminEnabled}
      >
        {children}
      </AdminShell>
      {aiAdminEnabled && <AdminBookSearchChat />}
    </>
  );
}
