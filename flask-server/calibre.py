"""Calibre: the user's own e-book library, the bookshelf's first provider.

The books on a shelf are mostly books the user owns, so their own Calibre
library is asked before anything public: its titles, authors, series and
covers are the ones they already curated. Asked through the Calibre content
server's JSON API (`calibre-server`, or the `linuxserver/calibre` container's
server), which needs no login on the LAN.

It is used only when CALIBRE_URL is set (e.g. http://172.17.0.1:8081, the
Docker host as a container sees it). CALIBRE_LIBRARY names the library; unset,
the server's default library is used. Nothing about the user is sent, only
the search text (book_http.py), and the server is the user's own.

A hit carries its Calibre book id as `calibre_id`. The page names its cover
"c-<id>" (lib/cover-url.ts coverKey), and the Next.js cover route fetches it
from this same server (lib/cover-sources.ts) and keeps it in MySQL; a Calibre
cover wins over Open Library's and Google's, being the user's own edition.

Calibre's series is a field, not part of the title. The shelf reads series
from a Goodreads-style suffix (components/books/series.ts), so a hit in a
series gets one: "Blackflame (Cradle Series, #3)".
"""

import os
import re

from book_http import SearchUnavailable, book_row, get_json, year_of

RESULT_LIMIT = 10
# Calibre writes 0101-01-01 for an unknown publication date.
UNDEFINED_YEAR = 101
# A close-match search cuts each word to this prefix, so a typo past it still
# finds the book; book_lookup ranks the hits against the query.
FUZZY_PREFIX = 4

_WORD = re.compile(r"\w+")
_HAS_SERIES = re.compile(r"\([^()]*#[^()]*\)\s*$")
_SERIES_WORD = re.compile(r"\s+series$", re.IGNORECASE)
_WORK_KEY = re.compile(r"^OL\d{1,29}W$")
MAX_BOOK_ID = 4294967295


def base_url():
    url = os.environ.get("CALIBRE_URL", "").strip().rstrip("/")
    return url if url.startswith(("http://", "https://")) else ""


def library():
    return os.environ.get("CALIBRE_LIBRARY", "").strip()


def enabled():
    return bool(base_url())


def _endpoint(name):
    lib = library()
    return f"{base_url()}/ajax/{name}" + (f"/{lib}" if lib else "")


def _quoted(text):
    """`text` as a Calibre search string: quoted, without quotes or backslashes."""
    return '"' + re.sub(r'["\\]', " ", text).strip() + '"'


def _any_field(word):
    return f"(title:{_quoted(word)} or authors:{_quoted(word)} or series:{_quoted(word)})"


def _isbn_of(identifiers):
    value = identifiers.get("isbn") if isinstance(identifiers, dict) else None
    if not isinstance(value, str):
        return None
    value = value.replace("-", "").replace(" ", "").upper()
    if len(value) == 13 and value.isdigit():
        return value
    if len(value) == 10 and value[:9].isdigit() and value[9] in "0123456789X":
        return value
    return None


def _series_suffix(meta):
    series = meta.get("series")
    index = meta.get("series_index")
    if not isinstance(series, str) or not series.strip():
        return ""
    # Amazon-sourced metadata calls it "Cradle Series" where Goodreads, and so
    # the books already on a shelf, say "Cradle"; one name keeps one group.
    name = _SERIES_WORD.sub("", series.strip()) or series.strip()
    if isinstance(index, (int, float)) and not isinstance(index, bool) and index > 0:
        number = f"{index:g}"
        return f" ({name}, #{number})"
    return ""


def normalize(book_id, meta):
    """A search result from one book's Calibre metadata."""
    title = meta.get("title") if isinstance(meta.get("title"), str) else ""
    if title and not _HAS_SERIES.search(title):
        title += _series_suffix(meta)
    year = year_of(meta.get("pubdate"))
    identifiers = meta.get("identifiers") or {}
    work_key = identifiers.get("openlibrary") if isinstance(identifiers, dict) else None
    return book_row(
        title,
        authors=meta.get("authors"),
        published_year=year if year is not None and year > UNDEFINED_YEAR else None,
        isbn=_isbn_of(identifiers),
        pages=meta.get("pages"),
        ol_work_key=work_key if isinstance(work_key, str) and _WORK_KEY.match(work_key) else None,
        calibre_id=book_id,
    )


def _books(query, limit, deadline):
    """[(book id, metadata)] for a Calibre search, in Calibre's order."""
    found = get_json(_endpoint("search"), {"query": query, "num": limit}, deadline)
    ids = found.get("book_ids") if isinstance(found, dict) else None
    if not isinstance(ids, list):
        raise SearchUnavailable("Calibre answered without book ids")
    ids = [i for i in ids if isinstance(i, int) and not isinstance(i, bool) and 0 < i <= MAX_BOOK_ID]
    if not ids:
        return []
    metadata = get_json(_endpoint("books"), {"ids": ",".join(map(str, ids))}, deadline)
    if not isinstance(metadata, dict):
        raise SearchUnavailable("Calibre answered without metadata")
    return [
        (i, metadata[str(i)])
        for i in ids
        if isinstance(metadata.get(str(i)), dict) and isinstance(metadata[str(i)].get("title"), str)
    ]


def search(query, isbn=None, deadline=None):
    """Books in the library matching every word of `query` in a title, author
    or series, or with that ISBN. Raises SearchUnavailable."""
    if isbn:
        q = f"identifiers:isbn:{isbn}"
    else:
        words = [w for w in _WORD.findall(query) if len(w) >= 2]
        if not words:
            return []
        q = " and ".join(_any_field(w) for w in words)
    return [normalize(i, meta) for i, meta in _books(q, RESULT_LIMIT, deadline)]


def fuzzy_search(query, deadline=None):
    """Books sharing any word's first few letters with the query, for
    book_lookup to rank. Raises SearchUnavailable."""
    prefixes = sorted({w[:FUZZY_PREFIX] for w in _WORD.findall(query) if len(w) >= 3})
    if not prefixes:
        return []
    q = " or ".join(_any_field(p) for p in prefixes)
    return [normalize(i, meta) for i, meta in _books(q, RESULT_LIMIT * 3, deadline)]


def cover_candidates(title, author, isbn, deadline=None):
    """(calibre id, title, authors, by_isbn) of books that may be this one, for
    the cover fill: by ISBN if given (an exact match, so `by_isbn` is True),
    then by title and author. The caller decides which of the rest, if any, is
    the same book. Raises SearchUnavailable."""
    found = []
    if isbn:
        found += [(i, meta, True) for i, meta in _books(f"identifiers:isbn:{isbn}", 1, deadline)]
    # A library may keep either side of a colon as the title: "The Final
    # Empire" for "Mistborn: The Final Empire".
    head, sep, tail = title.partition(":")
    titles = [title] + ([part.strip() for part in (head, tail) if len(part.strip()) >= 3] if sep else [])
    for wanted in titles:
        if not wanted.strip():
            continue
        q = f"title:{_quoted(wanted)}" + (f" and authors:{_quoted(author)}" if author else "")
        found += [(i, meta, False) for i, meta in _books(q, 5, deadline)]
    seen, candidates = set(), []
    for book_id, meta, by_isbn in found:
        if book_id not in seen:
            seen.add(book_id)
            candidates.append((book_id, meta["title"], meta.get("authors") or [], by_isbn))
    return candidates
