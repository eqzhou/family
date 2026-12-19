"""SQLite persistence store for multi-page illustrated storybooks."""

from __future__ import annotations

import sqlite3
from contextlib import AbstractContextManager
from pathlib import Path

from qinzi_hub.domain.models import IllustratedStorybook
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection


class StorybookRepository:
    """Focused repository managing the family's saved illustrated storybooks."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    def save_book(self, user_id: str, book: IllustratedStorybook) -> None:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if not conn.execute(
                "SELECT 1 FROM children WHERE user_id = ? AND id = ?", (user_id, book.child_id)
            ).fetchone():
                raise KeyError("未找到孩子档案")
            conn.execute(
                """
                INSERT INTO storybooks (user_id, id, child_id, created_at, payload_json)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json
                WHERE storybooks.user_id = excluded.user_id AND storybooks.child_id = excluded.child_id
                """,
                (user_id, book.id, book.child_id, book.created_at, book.model_dump_json()),
            )

    def list_books(self, user_id: str, child_id: str) -> list[IllustratedStorybook]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT payload_json FROM storybooks
                WHERE user_id = ? AND child_id = ?
                ORDER BY created_at DESC, rowid DESC
                """,
                (
                    user_id,
                    child_id,
                ),
            ).fetchall()
            return [IllustratedStorybook.model_validate_json(r["payload_json"]) for r in rows]

    def get_book(self, user_id: str, child_id: str, book_id: str) -> IllustratedStorybook | None:
        with self._connect() as conn:
            return self._read_book(conn, user_id, child_id, book_id)

    def get_book_by_id(self, user_id: str, book_id: str) -> IllustratedStorybook | None:
        """Load a single storybook strictly scoped by authenticated ``user_id``."""
        with self._connect() as conn:
            row = conn.execute(
                "SELECT payload_json FROM storybooks WHERE user_id = ? AND id = ?",
                (user_id, book_id),
            ).fetchone()
            return IllustratedStorybook.model_validate_json(row["payload_json"]) if row else None

    def replace_book(self, user_id: str, book: IllustratedStorybook) -> IllustratedStorybook:
        """Persist an atomically modified book strictly owned by ``user_id``."""
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            cur = conn.execute(
                "UPDATE storybooks SET payload_json = ? WHERE user_id = ? AND child_id = ? AND id = ?",
                (book.model_dump_json(), user_id, book.child_id, book.id),
            )
            if cur.rowcount == 0:
                raise KeyError("未找到该绘本")
        return book

    def patch_book_atomic(
        self,
        user_id: str,
        book_id: str,
        patch_fn,
    ) -> tuple[IllustratedStorybook, list[str]]:
        """Read, reject illustrating concurrency, patch, and write inside one BEGIN IMMEDIATE txn."""
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT payload_json FROM storybooks WHERE user_id = ? AND id = ?",
                (user_id, book_id),
            ).fetchone()
            if row is None:
                raise KeyError("未找到该绘本")
            existing = IllustratedStorybook.model_validate_json(row["payload_json"])
            if existing.status == "illustrating":
                raise RuntimeError("绘本正在绘制插画中，请完成后再编辑")
            updated, removed_urls = patch_fn(existing)
            conn.execute(
                "UPDATE storybooks SET payload_json = ? WHERE user_id = ? AND child_id = ? AND id = ?",
                (updated.model_dump_json(), user_id, existing.child_id, book_id),
            )
            return updated, removed_urls

    @staticmethod
    def _read_book(
        conn: sqlite3.Connection, user_id: str, child_id: str, book_id: str
    ) -> IllustratedStorybook | None:
        row = conn.execute(
            "SELECT payload_json FROM storybooks WHERE user_id = ? AND child_id = ? AND id = ?",
            (user_id, child_id, book_id),
        ).fetchone()
        return IllustratedStorybook.model_validate_json(row["payload_json"]) if row else None

    @staticmethod
    def _update_book(conn: sqlite3.Connection, user_id: str, book: IllustratedStorybook) -> None:
        conn.execute(
            "UPDATE storybooks SET payload_json = ? WHERE user_id = ? AND child_id = ? AND id = ?",
            (book.model_dump_json(), user_id, book.child_id, book.id),
        )

    def set_page_image(
        self,
        user_id: str,
        child_id: str,
        book_id: str,
        page_number: int,
        image_url: str,
        *,
        model: str = "",
        only_if_empty: bool = False,
    ) -> tuple[IllustratedStorybook, str | None]:
        """Merge one page atomically and return the file this write made obsolete."""
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            book = self._read_book(conn, user_id, child_id, book_id)
            if book is None or not 1 <= page_number <= len(book.pages):
                raise KeyError("绘本或画页已不存在")
            page = book.pages[page_number - 1]
            if only_if_empty and page.image_url:
                # A manual repaint took precedence over the initial render.
                return book, image_url if image_url != page.image_url else None
            old_url = page.image_url
            page.image_url = image_url
            if model:
                book.model_used = model
            if all(p.image_url for p in book.pages):
                book.status = "ready"
                book.partial_reason = ""
            self._update_book(conn, user_id, book)
            return book, old_url if old_url != image_url else None

    def recover_interrupted_books(self) -> None:
        """The single-worker application lost its rendering threads on restart."""
        with self._connect() as conn:
            conn.execute(
                """UPDATE storybooks
                   SET payload_json = json_set(payload_json, '$.status',
                       CASE WHEN EXISTS (
                           SELECT 1 FROM json_each(payload_json, '$.pages') p
                           WHERE COALESCE(json_extract(p.value, '$.image_url'), '') = ''
                       ) THEN 'partial' ELSE 'ready' END)
                   WHERE json_extract(payload_json, '$.status') = 'illustrating'"""
            )

    def mark_illustrating(
        self, user_id: str, child_id: str, book_id: str
    ) -> IllustratedStorybook | None:
        """Atomically transition a book back to illustrating state (e.g. for fill-missing)."""
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            book = self._read_book(conn, user_id, child_id, book_id)
            if book:
                book.status = "illustrating"
                book.partial_reason = ""
                self._update_book(conn, user_id, book)
            return book

    def finish_illustrating(
        self,
        user_id: str,
        child_id: str,
        book_id: str,
        *,
        partial_reason: str = "",
    ) -> IllustratedStorybook | None:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            book = self._read_book(conn, user_id, child_id, book_id)
            if book:
                if all(p.image_url for p in book.pages):
                    book.status = "ready"
                    book.partial_reason = ""
                else:
                    book.status = "partial"
                    cleaned_reason = partial_reason.strip()
                    if cleaned_reason:
                        book.partial_reason = cleaned_reason
                self._update_book(conn, user_id, book)
            return book

    def delete_book(self, user_id: str, child_id: str, book_id: str) -> IllustratedStorybook | None:
        with self._connect() as conn:
            row = conn.execute(
                "DELETE FROM storybooks WHERE user_id = ? AND child_id = ? AND id = ? RETURNING payload_json",
                (user_id, child_id, book_id),
            ).fetchone()
            return IllustratedStorybook.model_validate_json(row["payload_json"]) if row else None
