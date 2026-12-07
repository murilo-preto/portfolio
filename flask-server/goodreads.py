"""Turn a Goodreads library export (CSV) into bookshelf rows.

Goodreads exports from My Books > Import and export > Export Library. This only
maps the columns; routes/books.py validates every row with the same rules as
the add form, so an import can never store what the form would refuse.

What is kept: title, the main author, the original publication year (or the
edition's), the ISBN (13 if present, else 10), the page count, the shelf, and
the date read. What is dropped: ratings, reviews, private notes, the
publisher, the binding and the additional authors, which on Goodreads are
mostly translators and illustrators.

No database and no `app`, so it is tested on its own. A bad year, page count,
ISBN or date is dropped rather than failing the row: losing a detail beats
losing the book.
"""

import csv
import io
from datetime import datetime

from openlibrary import isbn_in

REQUIRED_COLUMNS = ("Title", "Author", "Exclusive Shelf")

# Goodreads' three built-in exclusive shelves, and the names people commonly
# give a custom exclusive shelf for books they put down, which land on hold.
# Any other custom shelf has no counterpart here, so its rows are reported
# rather than guessed at.
SHELVES = {
    "read": "read",
    "currently-reading": "reading",
    "to-read": "want",
    **{
        name: "on_hold"
        for name in (
            "on-hold", "paused", "dnf", "did-not-finish", "abandoned",
            "dropped", "unfinished", "gave-up", "stopped-reading",
        )
    },
}


class NotAGoodreadsExport(ValueError):
    """The text is not CSV with Goodreads' columns."""


def _cell(row, column):
    """A cell with Goodreads' ="..." spreadsheet guard and whitespace removed."""
    value = (row.get(column) or "").strip()
    if value.startswith('="') and value.endswith('"'):
        value = value[2:-1].strip()
    return value


def _number(text, low, high):
    """An int within bounds, else None.

    The optional columns are best effort: a missing or odd year or page count
    should not cost the user the whole book, so it is dropped, not refused.
    """
    try:
        value = int(text)
    except ValueError:
        return None
    return value if low <= value <= high else None


def _date(text):
    """Goodreads writes YYYY/MM/DD; the API takes YYYY-MM-DD. Odd ones are dropped."""
    try:
        return datetime.strptime(text, "%Y/%m/%d").date().isoformat()
    except ValueError:
        return None


def parse(text):
    """[(line number, book body, error or None)], one per data row.

    The body has the keys POST /books takes. A row whose shelf has no
    counterpart comes back with an error, and a body holding only its title. Raises NotAGoodreadsExport
    when the header is missing Goodreads' columns.
    """
    reader = csv.DictReader(io.StringIO(text.lstrip("﻿")))
    columns = reader.fieldnames or []
    missing = [c for c in REQUIRED_COLUMNS if c not in columns]
    if missing:
        raise NotAGoodreadsExport(
            f"Not a Goodreads export: missing the {', '.join(missing)} column(s)"
        )

    rows = []
    for row in reader:
        line = reader.line_num
        shelf = _cell(row, "Exclusive Shelf")
        status = SHELVES.get(shelf)
        if status is None:
            # The title alone, so the report can say which book it was.
            rows.append((line, {"title": _cell(row, "Title")}, f'Unknown shelf "{shelf}"'))
            continue

        body = {
            "title": _cell(row, "Title"),
            "authors": _cell(row, "Author") or None,
            "published_year": _number(
                _cell(row, "Original Publication Year") or _cell(row, "Year Published"),
                -3000, 3000,
            ),
            "isbn": isbn_in(_cell(row, "ISBN13")) or isbn_in(_cell(row, "ISBN")),
            "pages": _number(_cell(row, "Number of Pages"), 1, 65535),
            "status": status,
        }
        if status == "read":
            body["finished_on"] = _date(_cell(row, "Date Read"))
        rows.append((line, body, None))
    return rows
