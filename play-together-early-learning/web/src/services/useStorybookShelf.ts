import { useEffect, useRef, useState } from "react";
import type { IllustratedStorybook } from "../types/api";
import { apiClient } from "./apiClient";

export function useStorybookShelf(childId: string) {
  const [shelf, setShelf] = useState<IllustratedStorybook[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [syncDelayed, setSyncDelayed] = useState(false);
  const [reloadSeq, setReloadSeq] = useState(0);
  const revision = useRef(0);
  const painting = shelf.some((book) => book.status === "illustrating");

  useEffect(() => {
    let cancelled = false;
    const before = revision.current;
    setLoading(true);
    setLoadError("");
    apiClient.listStorybooks(childId)
      .then((books) => {
        if (cancelled) return;
        if (before === revision.current) setShelf(books);
        else {
          // A book can finish generating while the initial shelf request is in flight.
          setShelf((current) => [...current, ...books.filter((book) => !current.some((b) => b.id === book.id))]);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "绘本书架加载失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [childId, reloadSeq]);

  useEffect(() => {
    if (!painting) {
      setSyncDelayed(false);
      return;
    }
    let cancelled = false;
    let inFlight = false;
    const timer = window.setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      const before = revision.current;
      try {
        const books = await apiClient.listStorybooks(childId);
        if (!cancelled && before === revision.current) {
          setShelf(books);
          setSyncDelayed(false);
        }
      } catch {
        if (!cancelled) setSyncDelayed(true);
      } finally {
        inFlight = false;
      }
    }, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [childId, painting]);

  function addBook(book: IllustratedStorybook) {
    revision.current += 1;
    setShelf((books) => [book, ...books.filter((b) => b.id !== book.id)]);
  }

  function updateBook(book: IllustratedStorybook) {
    revision.current += 1;
    setShelf((books) => books.map((b) => b.id === book.id ? book : b));
  }

  function removeBook(id: string) {
    revision.current += 1;
    setShelf((books) => books.filter((book) => book.id !== id));
  }

  return {
    shelf, loading, loadError, syncDelayed,
    retry: () => setReloadSeq((n) => n + 1),
    addBook, updateBook, removeBook,
  };
}
