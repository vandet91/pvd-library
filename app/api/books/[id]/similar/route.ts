import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const LIMIT = 6;

/** GET /api/books/[id]/similar — public "you may also like" (same author first, then category). */
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const book = await prisma.book.findUnique({
    where:  { id },
    select: { authorId: true, categoryId: true },
  });
  if (!book) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const include = {
    category: true, author: true, coAuthors: true,
    shelfLocation: { select: { name: true, description: true } },
  };
  const orderBy = [{ availableCopies: "desc" as const }, { createdAt: "desc" as const }];
  const base    = { withdrawnAt: null, totalCopies: { gt: 0 } };

  const byAuthor = book.authorId
    ? await prisma.book.findMany({
        where: { ...base, id: { not: id }, authorId: book.authorId },
        include, orderBy, take: LIMIT,
      })
    : [];

  const remaining  = LIMIT - byAuthor.length;
  const byCategory = remaining > 0 && book.categoryId
    ? await prisma.book.findMany({
        where: { ...base, id: { notIn: [id, ...byAuthor.map((b) => b.id)] }, categoryId: book.categoryId },
        include, orderBy, take: remaining,
      })
    : [];

  return NextResponse.json([...byAuthor, ...byCategory]);
}
