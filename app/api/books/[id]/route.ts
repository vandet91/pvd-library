import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { z } from "zod";
import { can } from "@/lib/rbac";
import { logActivity, actorFromSession, Actions } from "@/lib/activity-log";

const MATERIAL_TYPES  = ["BOOK", "MAGAZINE", "JOURNAL", "NEWSPAPER", "DVD", "AUDIO_CD", "THESIS", "MAP", "OTHER"] as const;
const AUDIENCE_LEVELS = ["CHILDREN", "YOUTH", "ADULTS", "UNSPECIFIED"] as const;

const bookUpdateSchema = z.object({
  title: z.string().min(1).optional(),
  titleKm: z.string().optional(),
  subtitle: z.string().optional(),
  edition: z.string().optional(),
  isbn: z.string().transform((v) => v.trim() || null).optional().nullable(),
  description: z.string().optional(),
  coverImage: z.string().optional(),
  publishYear: z.number().optional(),
  pages: z.number().optional(),
  language: z.string().optional(),
  callNumber: z.string().optional(),
  location: z.string().optional(),
  locationId: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
  totalCopies: z.number().min(1).optional(),
  price: z.number().min(0).optional().nullable(),
  referenceOnly: z.boolean().optional(),
  materialType:  z.enum(MATERIAL_TYPES).optional(),
  audienceLevel: z.enum(AUDIENCE_LEVELS).optional(),
  categoryId: z.string().optional(),
  authorId: z.string().optional(),
  coAuthorIds: z.array(z.string()).optional(),
  publisherId: z.string().optional(),
});

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Public endpoint (the catalogue links to it) — borrowers are staff-only.
  const session = await auth();
  const isStaff = can(session?.user?.role, "STAFF");
  const book = await prisma.book.findUnique({
    where: { id },
    include: {
      category: true, author: true, coAuthors: true, publisher: true,
      shelfLocation: { select: { name: true, description: true } },
      ...(isStaff && {
        loans: {
          include: { member: { select: { id: true, memberId: true, name: true } } },
          orderBy: { createdAt: "desc" as const },
          take: 10,
        },
      }),
    },
  });
  if (!book) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(book);
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || !can(session.user?.role, "LIBRARIAN"))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json();
  const parsed = bookUpdateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map((e) => e.message).join(", ") }, { status: 400 });

  // coAuthorIds is a relation — use `set` so the full list is replaced atomically
  const { coAuthorIds, locationId: locationIdFromForm, branchId: branchIdFromForm, callNumber, ...bookData } = parsed.data;

  // If locationId was sent directly from the form, use it; otherwise fall back to text-match
  let locationUpdate: { locationId: string | null } | object = {};
  if (locationIdFromForm !== undefined) {
    locationUpdate = { locationId: locationIdFromForm ?? null };
  } else if (bookData.location !== undefined) {
    if (!bookData.location.trim()) {
      locationUpdate = { locationId: null };
    } else {
      const found = await prisma.location.findFirst({
        where:  { name: { equals: bookData.location.trim(), mode: "insensitive" } },
        select: { id: true },
      });
      locationUpdate = { locationId: found?.id ?? null };
    }
  }

  const before = await prisma.book.findUnique({ where: { id }, select: { title: true, totalCopies: true, availableCopies: true } });

  let book;
  try {
    book = await prisma.book.update({
      where: { id },
      data: {
        ...bookData,
        ...locationUpdate,
        ...(branchIdFromForm !== undefined && { branchId: branchIdFromForm ?? null }),
        ...(coAuthorIds !== undefined && {
          coAuthors: { set: coAuthorIds.map((cid) => ({ id: cid })) },
        }),
      },
      include: { category: true, author: true, coAuthors: true },
    });
  } catch (err: unknown) {
    // P2002 = unique constraint violation
    if (
      typeof err === "object" && err !== null &&
      "code" in err && (err as { code: string }).code === "P2002"
    ) {
      const target = ((err as { meta?: { target?: string[] } }).meta?.target ?? []).join(", ");
      const field  = target.includes("isbn") ? "ISBN" : target || "a field";
      return NextResponse.json(
        { error: `Another book already uses this ${field}. Please use a unique value.` },
        { status: 409 }
      );
    }
    throw err;
  }

  if (callNumber !== undefined) {
    await prisma.$executeRawUnsafe(`UPDATE "Book" SET "callNumber" = $1 WHERE id = $2`, callNumber || null, id);
  }

  await logActivity(actorFromSession(session), Actions.BOOK_UPDATED, {
    entityType: "Book",
    entityId:   id,
    entityName: book.title,
    detail:     { before, after: { title: book.title, totalCopies: book.totalCopies } },
  });
  return NextResponse.json(book);
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || !can(session.user?.role, "LIBRARIAN"))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const book = await prisma.book.findUnique({ where: { id }, select: { title: true, isbn: true } });
  await prisma.book.delete({ where: { id } });
  await logActivity(actorFromSession(session), Actions.BOOK_DELETED, {
    entityType: "Book",
    entityId:   id,
    entityName: book?.title,
    detail:     { isbn: book?.isbn },
  });
  return NextResponse.json({ success: true });
}
