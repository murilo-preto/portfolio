"""The bookshelf: books a user has read, is reading, wants to read or has put
on hold (paused or dropped).

Metadata and cover images, never the books themselves. A book usually starts as a search
hit (GET /books/search, through book_lookup.py: Open Library first, then other
providers and close matches), which the page pre-fills into the form; every
field stays editable, and a book can be typed in by hand with no Open Library
key at all.

Every value is checked here before the database sees it, so bad input gets a
400 that says what is wrong rather than a 500 from a constraint. The rules about
which dates a status allows live only here (migration 014 checks the ordering).

Cover images live in book_covers (migration 017), one row per book and size.
Open Library's and Google Books' are fetched by the Next.js cover route, which
holds the network wait, and handed here to keep; a user's own upload arrives
already resized to a JPEG by the page. Either way Flask only stores and serves
bytes.

Route modules reach shared state through `import app`; see routes/auth.py.
"""

import csv
import logging
import re
import time
from datetime import date

import mysql.connector
from flask import Blueprint, Response, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from mysql.connector import Error, errorcode

from users import resolve_user_id
import book_lookup
import goodreads
import googlebooks
import openlibrary

import app

logger = logging.getLogger(__name__)

books_bp = Blueprint("books", __name__)

STATUSES = ("want", "reading", "read", "on_hold")
DEFAULT_STATUS = "read"

MAX_TITLE_LENGTH = 255
MAX_AUTHORS_LENGTH = 500
MIN_YEAR = -3000
MAX_YEAR = 3000
MAX_PAGES = 65535
MAX_COVER_ID = 4294967295

# A Goodreads export of a few thousand books is well under a megabyte.
MAX_IMPORT_CHARS = 5_000_000
MAX_IMPORT_ROWS = 5000

# Books looked up per POST /books/covers/fill. A lookup can take up to
# book_lookup.LOOKUP_BUDGET_SECONDS (15), so a slow provider could make five
# of them outlast gunicorn's 30 s worker timeout. No new lookup starts after
# COVER_BUDGET_SECONDS; the last one may still take a full lookup's worth,
# which keeps the worst case at 10 + 15 = 25 s.
COVER_BATCH = 5
COVER_BUDGET_SECONDS = 10

# Open Library's and Google's large covers run to a few hundred KB; the Next.js route
# refuses anything over 5 MB before it gets here. An upload is resized in the
# browser to ~100 KB, so 2 MB leaves room without inviting raw camera photos.
MAX_COVER_BYTES = 5 * 1024 * 1024
MAX_UPLOAD_BYTES = 2 * 1024 * 1024
COVER_SIZES = ("S", "M", "L")
UPLOAD_SIZE = "U"
_JPEG_MAGIC = b"\xff\xd8\xff"
# A cover as the page names it (lib/cover-url.ts coverKey).
_COVER_KEY = re.compile(r"^(?:(?:c-)?[1-9]\d{0,9}|g-[A-Za-z0-9_-]{1,20})$")

_WORK_KEY = re.compile(r"^OL\d{1,29}W$")

_COLUMNS = """
    id, title, authors, published_year, isbn, pages, ol_work_key, cover_id,
    google_cover_id, calibre_id, cover_checked, cover_upload, status, started_on,
    finished_on, created_at
"""

# Reading first, then what is done (newest finish first), then the wish list,
# then what was put down. MySQL sorts NULL last under DESC, so finished books
# without a date trail.
_ORDER = (
    "FIELD(status, 'reading', 'read', 'want', 'on_hold'), finished_on DESC, "
    "created_at DESC, id DESC"
)


def _book_json(row):
    return {
        "id": row["id"],
        "title": row["title"],
        "authors": row["authors"],
        "published_year": row["published_year"],
        "isbn": row["isbn"],
        "pages": row["pages"],
        "ol_work_key": row["ol_work_key"],
        "cover_id": row["cover_id"],
        "google_cover_id": row["google_cover_id"],
        "calibre_id": row["calibre_id"],
        "cover_checked": bool(row["cover_checked"]),
        "cover_upload": row["cover_upload"],
        "status": row["status"],
        "started_on": row["started_on"].isoformat() if row["started_on"] else None,
        "finished_on": row["finished_on"].isoformat() if row["finished_on"] else None,
    }


def _cover_key(book):
    """Which cover a book shows from a source, as lib/cover-url.ts coverKey
    names it: "c-" and its id in the user's Calibre library, which wins; else
    the Open Library cover id; else "g-" and the Google Books volume id; None
    when it has none of them."""
    if book["calibre_id"] is not None:
        return f"c-{book['calibre_id']}"
    if book["cover_id"] is not None:
        return str(book["cover_id"])
    if book["google_cover_id"]:
        return f"g-{book['google_cover_id']}"
    return None


def _whole_number(value):
    """A JSON integer, or None. Booleans are ints to Python, not here."""
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value


def _optional_text(data, key, limit, fields):
    """Strip a nullable string into fields[key]; an empty one becomes NULL."""
    value = data[key]
    if value is None:
        fields[key] = None
        return None
    if not isinstance(value, str):
        return f"{key} must be text"
    value = value.strip()
    if len(value) > limit:
        return f"{key} must be at most {limit} characters"
    fields[key] = value or None
    return None


def _optional_int(data, key, low, high, fields):
    value = data[key]
    if value is None:
        fields[key] = None
        return None
    number = _whole_number(value)
    if number is None or not low <= number <= high:
        return f"{key} must be a whole number between {low} and {high}"
    fields[key] = number
    return None


def _parse(data, partial):
    """Validate a create (partial=False) or update (partial=True) body.

    Returns (fields, error). `fields` holds only the keys present, cleaned, with
    a create's defaults filled in. The date rules that depend on the status are
    checked afterwards by _check_dates, against the merged row on an update.
    """
    if not isinstance(data, dict):
        return None, "Expected a JSON object"

    fields = {}

    if "title" in data or not partial:
        title = data.get("title")
        title = title.strip() if isinstance(title, str) else ""
        if not title or len(title) > MAX_TITLE_LENGTH:
            return None, f"title must be between 1 and {MAX_TITLE_LENGTH} characters"
        fields["title"] = title

    if "authors" in data:
        error = _optional_text(data, "authors", MAX_AUTHORS_LENGTH, fields)
        if error:
            return None, error

    if "published_year" in data:
        error = _optional_int(data, "published_year", MIN_YEAR, MAX_YEAR, fields)
        if error:
            return None, error

    if "pages" in data:
        error = _optional_int(data, "pages", 1, MAX_PAGES, fields)
        if error:
            return None, error

    if "cover_id" in data:
        error = _optional_int(data, "cover_id", 1, MAX_COVER_ID, fields)
        if error:
            return None, error

    if "calibre_id" in data:
        error = _optional_int(data, "calibre_id", 1, MAX_COVER_ID, fields)
        if error:
            return None, error

    if "google_cover_id" in data:
        value = data["google_cover_id"]
        if value is None:
            fields["google_cover_id"] = None
        elif isinstance(value, str) and googlebooks.VOLUME_ID.match(value):
            fields["google_cover_id"] = value
        else:
            return None, "google_cover_id must be a Google Books volume id"

    if "isbn" in data:
        value = data["isbn"]
        if value is None or (isinstance(value, str) and not value.strip()):
            fields["isbn"] = None
        else:
            isbn = openlibrary.isbn_in(value) if isinstance(value, str) else None
            if isbn is None:
                return None, "isbn must be a 10- or 13-digit ISBN"
            fields["isbn"] = isbn

    if "ol_work_key" in data:
        value = data["ol_work_key"]
        if value is None:
            fields["ol_work_key"] = None
        elif isinstance(value, str) and _WORK_KEY.match(value):
            fields["ol_work_key"] = value
        else:
            return None, 'ol_work_key must be an Open Library work key, like "OL45804W"'

    if "status" in data or not partial:
        status = data.get("status", DEFAULT_STATUS)
        if status not in STATUSES:
            return None, f"status must be one of: {', '.join(STATUSES)}"
        fields["status"] = status

    for key in ("started_on", "finished_on"):
        if key not in data:
            continue
        value = data[key]
        if value is None:
            fields[key] = None
            continue
        try:
            if not isinstance(value, str) or len(value) != 10:
                raise ValueError
            fields[key] = date.fromisoformat(value)
        except ValueError:
            return None, f"{key} must be a date, YYYY-MM-DD"

    if partial and not fields:
        return None, "Nothing to update"

    return fields, None


def _check_dates(book):
    """The status rules, on the row as it will be stored. Returns an error or None."""
    started, finished = book.get("started_on"), book.get("finished_on")
    if book["status"] == "want" and (started or finished):
        return "A book you want to read cannot have reading dates"
    if book["status"] == "reading" and finished:
        return "A book you are reading cannot have a finished date"
    if book["status"] == "on_hold" and finished:
        return "A book on hold cannot have a finished date"
    if started and finished and finished < started:
        return "finished_on cannot be before started_on"
    return None


def _load(cursor, book_id, user_id):
    cursor.execute(
        f"SELECT {_COLUMNS} FROM books WHERE id = %s AND user_id = %s",
        (book_id, user_id),
    )
    return cursor.fetchone()


def _insert(cursor, user_id, fields):
    """Insert a validated book. Column names come from _parse's fixed keys."""
    columns = {"user_id": user_id, **fields}
    cursor.execute(
        f"INSERT INTO books ({', '.join(columns)}) "
        f"VALUES ({', '.join(['%s'] * len(columns))})",
        tuple(columns.values()),
    )
    return cursor.lastrowid


def _same_book_key(title, authors):
    """How an import recognizes a book already shelved: title and author, loosely."""
    return (title.casefold().strip(), (authors or "").casefold().strip())


def _duplicate_error():
    return jsonify({"error": "That book is already on your shelf"}), 409


@books_bp.route("/books", methods=["GET"])
@jwt_required()
def list_books():
    """
    The caller's books: reading, then read (newest finish first), then wanted.

    Returns:
        200: {"books": [...]}
        404: The token's user no longer exists
    """
    try:
        with app.get_cursor(dictionary=True) as cursor:
            user_id = resolve_user_id(cursor, get_jwt_identity())
            if user_id is None:
                return jsonify({"error": "User not found"}), 404
            cursor.execute(
                f"SELECT {_COLUMNS} FROM books WHERE user_id = %s ORDER BY {_ORDER}",
                (user_id,),
            )
            rows = cursor.fetchall()
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not load books"}), 500

    return jsonify({"books": [_book_json(row) for row in rows]}), 200


@books_bp.route("/books", methods=["POST"])
@jwt_required()
def create_book():
    """
    Put a book on the caller's shelf.

    Expected JSON:
    {
        "title": "string",                     required, 1-255
        "authors": "string" | null,            up to 500
        "published_year": int | null,
        "isbn": "string" | null,               ISBN-10 or -13, hyphens allowed
        "pages": int | null,
        "ol_work_key": "OL...W" | null,
        "cover_id": int | null,                an Open Library cover id
        "google_cover_id": "string" | null,    a Google Books volume id, for
                                               a book Open Library has no cover for
        "calibre_id": int | null,              the book's id in the user's
                                               Calibre library; its cover wins
        "status": "want" | "reading" | "read" | "on_hold", default "read"
                                               on_hold: paused or dropped
        "started_on": "YYYY-MM-DD" | null,     not for "want"
        "finished_on": "YYYY-MM-DD" | null     "read" only, not before started_on
    }

    Returns:
        201: Created, with the book
        400: Validation error
        404: The token's user no longer exists
        409: The same Open Library work is already on the shelf
        500: Server error
    """
    fields, error = _parse(request.get_json(silent=True), partial=False)
    if error:
        return jsonify({"error": error}), 400
    error = _check_dates(fields)
    if error:
        return jsonify({"error": error}), 400

    try:
        with app.get_cursor(dictionary=True) as cursor:
            user_id = resolve_user_id(cursor, get_jwt_identity())
            if user_id is None:
                return jsonify({"error": "User not found"}), 404
            book = _load(cursor, _insert(cursor, user_id, fields), user_id)
    except mysql.connector.IntegrityError as e:
        if e.errno == errorcode.ER_DUP_ENTRY:
            return _duplicate_error()
        logger.error(f"Book constraint violation: {e}")
        return jsonify({"error": "Could not add book"}), 500
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not add book"}), 500

    return jsonify({"message": "Book added", "book": _book_json(book)}), 201


@books_bp.route("/books/<int:book_id>", methods=["PATCH"])
@jwt_required()
def update_book(book_id):
    """
    Change any of a book's fields. Only the keys sent are changed.

    Expected JSON: any of the fields POST /books takes, with its rules. The
    status and date rules are checked against the book as it will be stored,
    so moving a book to "want" means sending its dates as null too.

    Returns:
        200: Updated, with the book
        400: Validation error, or nothing to update
        404: User or book not found (another user's included)
        409: The new Open Library work is already on the shelf
        500: Server error
    """
    fields, error = _parse(request.get_json(silent=True), partial=True)
    if error:
        return jsonify({"error": error}), 400

    try:
        with app.get_cursor(dictionary=True) as cursor:
            user_id = resolve_user_id(cursor, get_jwt_identity())
            if user_id is None:
                return jsonify({"error": "User not found"}), 404
            # FOR UPDATE so the date rules are checked against the row this
            # write will actually change, not one a concurrent PATCH replaced.
            cursor.execute(
                f"SELECT {_COLUMNS} FROM books WHERE id = %s AND user_id = %s "
                "FOR UPDATE",
                (book_id, user_id),
            )
            before = cursor.fetchone()
            if not before:
                return jsonify({"error": "Book not found"}), 404
            error = _check_dates({**before, **fields})
            if error:
                return jsonify({"error": error}), 400

            assignments = ", ".join(f"{column} = %s" for column in fields)
            cursor.execute(
                f"UPDATE books SET {assignments} WHERE id = %s AND user_id = %s",
                (*fields.values(), book_id, user_id),
            )
            if _cover_key({**before, **fields}) != _cover_key(before):
                # The stored images are of the old cover. Serving would stop
                # matching them anyway; this frees the space. An uploaded
                # cover is the user's own and stays.
                cursor.execute(
                    "DELETE FROM book_covers WHERE book_id = %s AND size <> %s",
                    (book_id, UPLOAD_SIZE),
                )
            book = _load(cursor, book_id, user_id)
    except mysql.connector.IntegrityError as e:
        if e.errno == errorcode.ER_DUP_ENTRY:
            return _duplicate_error()
        logger.error(f"Book constraint violation: {e}")
        return jsonify({"error": "Could not update book"}), 500
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not update book"}), 500

    return jsonify({"message": "Book updated", "book": _book_json(book)}), 200


@books_bp.route("/books/<int:book_id>", methods=["DELETE"])
@jwt_required()
def delete_book(book_id):
    """
    Take a book off the shelf.

    Returns:
        200: Deleted
        404: User or book not found (another user's included)
        500: Server error
    """
    try:
        with app.get_cursor() as cursor:
            user_id = resolve_user_id(cursor, get_jwt_identity())
            if user_id is None:
                return jsonify({"error": "User not found"}), 404
            cursor.execute(
                "DELETE FROM books WHERE id = %s AND user_id = %s",
                (book_id, user_id),
            )
            if cursor.rowcount == 0:
                return jsonify({"error": "Book not found"}), 404
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not delete book"}), 500

    return jsonify({"message": "Book deleted"}), 200


@books_bp.route("/books/search", methods=["GET"])
@jwt_required()
def search_books():
    """
    Look a book up by title, author or ISBN.

    Open Library first; when it has nothing or cannot be reached, the other
    providers, then close matches for a mistyped query (see book_lookup.py).
    Nothing is stored; the results only pre-fill the add form. The page asks
    on submit rather than per keystroke, so the default per-account limit is
    plenty.

    Query: ?q=<2-200 characters>

    Returns:
        200: {"results": [{title, authors, published_year, isbn, pages,
                           ol_work_key, cover_id}, ...],
              "source": "Open Library" | "Google Books" | "Inventaire" | null,
              "close_matches": bool}
        400: Query missing, too short or too long
        502: No provider reachable, or none answered with something usable
    """
    query = (request.args.get("q") or "").strip()
    low, high = book_lookup.MIN_QUERY_LENGTH, book_lookup.MAX_QUERY_LENGTH
    if not low <= len(query) <= high:
        return jsonify(
            {"error": f"Search for between {low} and {high} characters"}
        ), 400

    try:
        found = book_lookup.search(query)
    except book_lookup.SearchUnavailable as e:
        logger.warning(f"Book search failed: {e}")
        return jsonify({"error": "Book search is unavailable"}), 502

    return jsonify(found), 200


@books_bp.route("/books/import/goodreads", methods=["POST"])
@jwt_required()
def import_goodreads():
    """
    Shelve every book in a Goodreads library export.

    Expected JSON: {"csv": "<the export's text>"}

    Each row is mapped by goodreads.py and then held to the same rules as
    POST /books. A row that breaks them is reported and the rest still go in.
    A book already on the shelf, by ISBN or by title and author, is skipped,
    so importing the same file twice adds nothing the second time. Covers come
    afterwards, from POST /books/covers/fill.

    Returns:
        200: {"imported": n, "skipped": [{line, title, reason}],
              "failed": [{line, title, error}]}
        400: No CSV, too large, or not a Goodreads export
        404: The token's user no longer exists
        500: Server error (nothing is imported)
    """
    data = request.get_json(silent=True)
    text = data.get("csv") if isinstance(data, dict) else None
    if not isinstance(text, str) or not text.strip():
        return jsonify({"error": "csv must be the export's text"}), 400
    if len(text) > MAX_IMPORT_CHARS:
        return jsonify({"error": "That file is too large to import"}), 400

    try:
        rows = goodreads.parse(text)
    except goodreads.NotAGoodreadsExport as e:
        return jsonify({"error": str(e)}), 400
    except csv.Error:
        return jsonify({"error": "Could not read that file as CSV"}), 400
    if len(rows) > MAX_IMPORT_ROWS:
        return jsonify(
            {"error": f"An import can hold at most {MAX_IMPORT_ROWS} books"}
        ), 400

    failed, valid = [], []
    for line, body, error in rows:
        fields = None
        if error is None:
            fields, error = _parse(body, partial=False)
        if error is None:
            error = _check_dates(fields)
        if error:
            title = (body or {}).get("title") or ""
            failed.append({"line": line, "title": title, "error": error})
        else:
            valid.append((line, fields))

    skipped = []
    try:
        with app.get_cursor(dictionary=True) as cursor:
            user_id = resolve_user_id(cursor, get_jwt_identity())
            if user_id is None:
                return jsonify({"error": "User not found"}), 404
            cursor.execute(
                "SELECT title, authors, isbn FROM books WHERE user_id = %s",
                (user_id,),
            )
            shelved = cursor.fetchall()
            known = {_same_book_key(b["title"], b["authors"]) for b in shelved}
            isbns = {b["isbn"] for b in shelved if b["isbn"]}

            # Goodreads lists the newest additions first. Inserting from the
            # bottom up gives them the newest ids, which is what the shelf's
            # order falls back on for the many books with no date read.
            for line, fields in reversed(valid):
                key = _same_book_key(fields["title"], fields.get("authors"))
                isbn = fields.get("isbn")
                if key in known or (isbn and isbn in isbns):
                    skipped.append({
                        "line": line,
                        "title": fields["title"],
                        "reason": "Already on your shelf",
                    })
                    continue
                _insert(cursor, user_id, fields)
                known.add(key)
                if isbn:
                    isbns.add(isbn)
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not import books"}), 500

    return jsonify({
        "imported": len(valid) - len(skipped),
        "skipped": sorted(skipped, key=lambda s: s["line"]),
        "failed": failed,
    }), 200


@books_bp.route("/books/covers/fill", methods=["POST"])
@jwt_required()
# A full import needs one call per COVER_BATCH books, so the default 20 a
# minute would stall a few-hundred-book library. Still per account.
@app.limiter.limit("60 per minute")
@app.limiter.limit("600 per hour")
def fill_covers():
    """
    Look up covers for the next few books that have none and were never looked up.

    Takes no body. The page calls it until `remaining` reaches 0. A book whose
    lookup finds nothing is marked checked too, so it is asked about once. The
    network calls happen between two short transactions, never inside one.

    Returns:
        200: {"checked": n, "found": n, "remaining": n}
        404: The token's user no longer exists
        502: Open Library unreachable before any book could be looked up
        500: Server error
    """
    pending_sql = (
        "FROM books WHERE user_id = %s AND cover_id IS NULL "
        "AND google_cover_id IS NULL AND calibre_id IS NULL "
        "AND cover_upload IS NULL AND NOT cover_checked"
    )
    try:
        with app.get_cursor(dictionary=True) as cursor:
            user_id = resolve_user_id(cursor, get_jwt_identity())
            if user_id is None:
                return jsonify({"error": "User not found"}), 404
            cursor.execute(
                f"SELECT id, title, authors, isbn {pending_sql} ORDER BY id LIMIT %s",
                (user_id, COVER_BATCH),
            )
            batch = cursor.fetchall()
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not look up covers"}), 500

    looked_up = []
    deadline = time.monotonic() + COVER_BUDGET_SECONDS
    for book in batch:
        if looked_up and time.monotonic() > deadline:
            break
        try:
            cover_id, work_key, google_cover, calibre_id = book_lookup.find_cover(
                book["title"], book["authors"], book["isbn"]
            )
        except book_lookup.SearchUnavailable as e:
            logger.warning(f"Cover lookup failed: {e}")
            if not looked_up:
                return jsonify({"error": "Book search is unavailable"}), 502
            break
        looked_up.append((book["id"], cover_id, work_key, google_cover, calibre_id))

    try:
        with app.get_cursor(dictionary=True) as cursor:
            for book_id, cover_id, work_key, google_cover, calibre_id in looked_up:
                if work_key:
                    # Two editions on Goodreads can be one work on Open
                    # Library; the second keeps its cover but not the key.
                    cursor.execute(
                        "SELECT id FROM books WHERE user_id = %s AND ol_work_key = %s",
                        (user_id, work_key),
                    )
                    if cursor.fetchone():
                        work_key = None
                cursor.execute(
                    """
                    UPDATE books
                    SET cover_checked = TRUE,
                        cover_id = COALESCE(cover_id, %s),
                        google_cover_id = COALESCE(google_cover_id, %s),
                        calibre_id = COALESCE(calibre_id, %s),
                        ol_work_key = COALESCE(ol_work_key, %s)
                    WHERE id = %s AND user_id = %s
                    """,
                    (cover_id, google_cover, calibre_id, work_key, book_id, user_id),
                )
            cursor.execute(f"SELECT COUNT(*) AS n {pending_sql}", (user_id,))
            remaining = cursor.fetchone()["n"]
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not look up covers"}), 500

    return jsonify({
        "checked": len(looked_up),
        "found": sum(1 for _, cover, _, google, calibre_id in looked_up
                     if cover or google or calibre_id),
        "remaining": remaining,
    }), 200


# ─── Cover images ─────────────────────────────────────────────────────────────


def _jpeg_body(limit):
    """The request body if it is a JPEG of at most `limit` bytes, else None."""
    if request.content_length is not None and request.content_length > limit:
        return None
    body = request.get_data(cache=False)
    if not body or len(body) > limit or not body.startswith(_JPEG_MAGIC):
        return None
    return body


def _serve_cover(book_id, stored, wanted=None):
    """The caller's stored image of `book_id` at `stored` size, if it is still
    the book's cover: its current source cover for S, M and L (and `wanted`,
    when given), or its upload."""
    try:
        with app.get_cursor(dictionary=True) as cursor:
            user_id = resolve_user_id(cursor, get_jwt_identity())
            if user_id is None:
                return jsonify({"error": "User not found"}), 404
            cursor.execute(
                """
                SELECT bc.image, bc.cover_key, b.cover_id, b.google_cover_id, b.calibre_id,
                       b.cover_upload
                FROM book_covers bc JOIN books b ON b.id = bc.book_id
                WHERE bc.book_id = %s AND bc.size = %s AND b.user_id = %s
                """,
                (book_id, stored, user_id),
            )
            row = cursor.fetchone()
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not load cover"}), 500

    if stored == UPLOAD_SIZE:
        current = row is not None and row["cover_upload"] is not None
    else:
        current = (
            row is not None
            and row["cover_key"] == _cover_key(row)
            and wanted in (None, row["cover_key"])
        )
    if not current:
        return jsonify({"error": "Cover not stored"}), 404
    # private: the image belongs to one user's shelf. The Next.js route sets
    # the long-lived caching, on a URL that changes with the cover.
    return Response(
        bytes(row["image"]),
        mimetype="image/jpeg",
        headers={"Cache-Control": "private, no-cache"},
    )


# The cover reads are exempt from the default limits, as list_categories in
# routes/categories.py is: a shelf shows one cover per book and asks for them
# all at once on first load, and each is a single primary-key read of the
# caller's own row. store_cover is the Next.js route keeping what it just
# fetched for such a read, so it arrives in the same numbers.
@books_bp.route("/books/<int:book_id>/cover/<size>", methods=["GET"])
@app.limiter.exempt
@jwt_required()
def get_cover(book_id, size):
    """
    One of a book's stored cover images, size S, M or L, of the cover it
    shows now (Open Library's, else Google Books').

    Query: cover, optional. When given, the image is served only if it is of
    that cover (as coverKey names it): the Next.js route caches each URL
    forever, so a URL naming an old cover must not get the new one.

    Returns:
        200: The JPEG
        404: Not stored, not of the book's current cover (or of `cover`), or
             not the caller's book
        500: Server error
    """
    if size not in COVER_SIZES:
        return jsonify({"error": "No such cover size"}), 404
    return _serve_cover(book_id, size, request.args.get("cover"))


@books_bp.route("/books/<int:book_id>/cover/<size>", methods=["PUT"])
@app.limiter.exempt
@jwt_required()
def store_cover(book_id, size):
    """
    Keep a cover image for a book. Called by the Next.js cover route after
    fetching it from Open Library or Google Books, never by the page.

    Query: cover, the cover the image is of, as lib/cover-url.ts coverKey
    names it ("8236472", or "g-" and a Google Books volume id). It must be the
    book's current one, so an image fetched for a cover just replaced is
    refused rather than stored under the new one.

    Body: the JPEG, raw (not JSON), at most 5 MB.

    Returns:
        204: Stored (or replaced)
        400: Bad size, cover or image
        404: User or book not found (another user's included)
        409: cover is not the book's cover
        500: Server error
    """
    if size not in COVER_SIZES:
        return jsonify({"error": "size must be S, M or L"}), 400
    cover = request.args.get("cover", "")
    if not _COVER_KEY.match(cover) or (
        not cover.startswith("g-") and int(cover.removeprefix("c-")) > MAX_COVER_ID
    ):
        return jsonify({"error": "cover must name a cover"}), 400
    image = _jpeg_body(MAX_COVER_BYTES)
    if image is None:
        return jsonify({"error": "Expected a JPEG of at most 5 MB"}), 400

    try:
        with app.get_cursor(dictionary=True) as cursor:
            user_id = resolve_user_id(cursor, get_jwt_identity())
            if user_id is None:
                return jsonify({"error": "User not found"}), 404
            cursor.execute(
                "SELECT cover_id, google_cover_id, calibre_id FROM books "
                "WHERE id = %s AND user_id = %s",
                (book_id, user_id),
            )
            book = cursor.fetchone()
            if not book:
                return jsonify({"error": "Book not found"}), 404
            if _cover_key(book) != cover:
                return jsonify({"error": "That is not the book's cover"}), 409
            cursor.execute(
                """
                INSERT INTO book_covers (book_id, size, cover_key, image)
                VALUES (%s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE cover_key = VALUES(cover_key),
                                        image = VALUES(image)
                """,
                (book_id, size, cover, image),
            )
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not store cover"}), 500

    return "", 204


# The upload routes are their own static rules, so Werkzeug never weighs
# "upload" against the <size> converter above.
@books_bp.route("/books/<int:book_id>/cover/upload", methods=["GET"])
@app.limiter.exempt
@jwt_required()
def get_uploaded_cover(book_id):
    """
    A book's uploaded cover.

    Returns:
        200: The JPEG
        404: None uploaded, or not the caller's book
        500: Server error
    """
    return _serve_cover(book_id, UPLOAD_SIZE)


@books_bp.route("/books/<int:book_id>/cover/upload", methods=["PUT"])
@jwt_required()
def upload_cover(book_id):
    """
    Give a book a cover of the user's own, shown instead of any source's.

    Body: the JPEG, raw (not JSON), at most 2 MB. The page resizes and
    re-encodes the chosen file before sending it, which also drops its EXIF.

    Returns:
        200: Stored, with the book (its cover_upload bumped)
        400: Not a JPEG, or too large
        404: User or book not found (another user's included)
        500: Server error
    """
    image = _jpeg_body(MAX_UPLOAD_BYTES)
    if image is None:
        return jsonify({"error": "Expected a JPEG of at most 2 MB"}), 400

    try:
        with app.get_cursor(dictionary=True) as cursor:
            user_id = resolve_user_id(cursor, get_jwt_identity())
            if user_id is None:
                return jsonify({"error": "User not found"}), 404
            cursor.execute(
                "UPDATE books SET cover_upload = COALESCE(cover_upload, 0) + 1 "
                "WHERE id = %s AND user_id = %s",
                (book_id, user_id),
            )
            if cursor.rowcount == 0:
                return jsonify({"error": "Book not found"}), 404
            cursor.execute(
                """
                INSERT INTO book_covers (book_id, size, cover_key, image)
                VALUES (%s, %s, NULL, %s)
                ON DUPLICATE KEY UPDATE image = VALUES(image)
                """,
                (book_id, UPLOAD_SIZE, image),
            )
            book = _load(cursor, book_id, user_id)
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not store cover"}), 500

    return jsonify({"message": "Cover uploaded", "book": _book_json(book)}), 200


@books_bp.route("/books/<int:book_id>/cover/upload", methods=["DELETE"])
@jwt_required()
def remove_uploaded_cover(book_id):
    """
    Drop a book's uploaded cover; it goes back to its source's, or a drawn one.

    Returns:
        200: Removed (or there was none), with the book
        404: User or book not found (another user's included)
        500: Server error
    """
    try:
        with app.get_cursor(dictionary=True) as cursor:
            user_id = resolve_user_id(cursor, get_jwt_identity())
            if user_id is None:
                return jsonify({"error": "User not found"}), 404
            cursor.execute(
                "UPDATE books SET cover_upload = NULL WHERE id = %s AND user_id = %s",
                (book_id, user_id),
            )
            book = _load(cursor, book_id, user_id)
            if not book:
                return jsonify({"error": "Book not found"}), 404
            cursor.execute(
                "DELETE FROM book_covers WHERE book_id = %s AND size = %s",
                (book_id, UPLOAD_SIZE),
            )
    except Error as e:
        logger.error(f"Database error: {e}")
        return jsonify({"error": "Could not remove cover"}), 500

    return jsonify({"message": "Uploaded cover removed", "book": _book_json(book)}), 200
