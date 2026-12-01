"""Google Books: the bookshelf's second provider, asked only when Open Library
has nothing or cannot be reached.

It is used only when GOOGLE_BOOKS_API_KEY is set. Google's keyless quota is
shared by every anonymous caller and is routinely zero, so without a key the
requests would only waste the lookup's time budget. The key is the server's
own; nothing about the user is sent (book_http.py).

A volume is one edition, so unlike an Open Library work its ISBN is the right
one to keep. Google's cover images are not stored: the shelf only knows Open
Library cover ids, and the cover fill finds one through the ISBN.
"""

import os

from book_http import SearchUnavailable, book_row, get_json, year_of

VOLUMES_URL = "https://www.googleapis.com/books/v1/volumes"
RESULT_LIMIT = 10
FIELDS = (
    "items(volumeInfo(title,subtitle,authors,publishedDate,pageCount,"
    "industryIdentifiers))"
)


def api_key():
    return os.environ.get("GOOGLE_BOOKS_API_KEY", "").strip()


def enabled():
    return bool(api_key())


def isbn_of(info):
    """The volume's ISBN-13, else its ISBN-10, else None."""
    found = {}
    for ident in info.get("industryIdentifiers") or []:
        if isinstance(ident, dict) and isinstance(ident.get("identifier"), str):
            found[ident.get("type")] = ident["identifier"].replace("-", "").upper()
    isbn = found.get("ISBN_13") or found.get("ISBN_10")
    if isbn and (len(isbn) in (10, 13)) and isbn[:9].isdigit():
        return isbn
    return None


def normalize(info):
    return book_row(
        info.get("title"),
        authors=info.get("authors"),
        published_year=year_of(info.get("publishedDate")),
        isbn=isbn_of(info),
        pages=info.get("pageCount"),
    )


def _volumes(q, limit, deadline=None):
    """volumeInfo of each hit for the query `q`. Raises SearchUnavailable."""
    payload = get_json(VOLUMES_URL, {
        "q": q,
        "maxResults": limit,
        "printType": "books",
        "fields": FIELDS,
        "key": api_key(),
    }, deadline)
    if not isinstance(payload, dict):
        raise SearchUnavailable("Unexpected response shape")
    # No hits is an empty object: the fields filter drops totalItems too.
    items = payload.get("items", [])
    if not isinstance(items, list):
        raise SearchUnavailable("Unexpected response shape")
    return [
        item["volumeInfo"] for item in items
        if isinstance(item, dict) and isinstance(item.get("volumeInfo"), dict)
    ]


def search(query, isbn=None, deadline=None):
    """Up to RESULT_LIMIT normalized results. Raises SearchUnavailable."""
    q = f"isbn:{isbn}" if isbn else query
    results = [normalize(info) for info in _volumes(q, RESULT_LIMIT, deadline)]
    if isbn:
        for result in results:
            result["isbn"] = isbn
    return [r for r in results if r["title"]]


def title_hits(title, author, deadline=None):
    """(title, isbn) of a few volumes for a cover search."""
    q = f'intitle:"{title}"' + (f' inauthor:"{author}"' if author else "")
    return [
        (info.get("title"), isbn_of(info))
        for info in _volumes(q, 5, deadline)
        if isinstance(info.get("title"), str)
    ]
