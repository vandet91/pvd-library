"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { BookCover, type BookCoverStyle } from "@/components/BookCover";

interface MinimalBook { id: string; title: string; coverImage?: string | null; author: { name: string } | null }

/** "You may also like" strip. Render with key={bookId} so it resets per book. */
export default function SimilarBooks<T extends MinimalBook>({ bookId, coverStyle, onSelect }: {
  bookId: string; coverStyle: BookCoverStyle; onSelect: (book: T) => void;
}) {
  const t = useTranslations("opac");
  const [books, setBooks] = useState<T[]>([]);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/books/${bookId}/similar`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then(setBooks)
      .catch(() => {}); // optional extra — stay hidden if it fails
    return () => ctrl.abort();
  }, [bookId]);

  if (books.length === 0) return null;

  return (
    <div className="px-5 py-5 sm:px-7 border-t border-gray-100">
      <h3 className="text-base font-bold text-gray-900 mb-3">{t("similarBooks")}</h3>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
        {books.map((b) => (
          <button key={b.id} onClick={() => onSelect(b)} title={b.title} className="flex flex-col text-left min-w-0">
            <div className="relative w-full aspect-[2/3] rounded-lg overflow-hidden bg-gray-100">
              <BookCover coverImage={b.coverImage} title={b.title} author={b.author?.name} style={coverStyle} />
            </div>
            <p className="mt-1.5 text-xs text-gray-700 line-clamp-2 leading-snug">{b.title}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
