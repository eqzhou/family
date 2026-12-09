"""SQLite persistence store for multi-page illustrated storybooks."""

from __future__ import annotations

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

    def _connect(self):
        return open_sqlite_connection(self._db_path)

    def save_book(self, book: IllustratedStorybook) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO storybooks (id, child_id, created_at, payload_json)
                VALUES (?, ?, ?, ?)
                """,
                (book.id, book.child_id, book.created_at, book.model_dump_json()),
            )

    def list_books(self, child_id: str) -> list[IllustratedStorybook]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT payload_json FROM storybooks
                WHERE child_id = ?
                ORDER BY created_at DESC
                LIMIT 24
                """,
                (child_id,),
            ).fetchall()
            return [IllustratedStorybook.model_validate_json(r["payload_json"]) for r in rows]

    def get_book(self, child_id: str, book_id: str) -> IllustratedStorybook | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT payload_json FROM storybooks WHERE child_id = ? AND id = ?",
                (child_id, book_id),
            ).fetchone()
            return IllustratedStorybook.model_validate_json(row["payload_json"]) if row else None

    def delete_book(self, child_id: str, book_id: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "DELETE FROM storybooks WHERE child_id = ? AND id = ?",
                (child_id, book_id),
            )
