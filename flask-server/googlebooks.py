"""Google Books: the bookshelf's second provider, asked only when Open Library
has nothing or cannot be reached.

It is used only when GOOGLE_BOOKS_API_KEY is set. Google's keyless quota is
shared by every anonymous caller and is routinely zero, so without a key the
requests would only waste the lookup's time budget. The key is the server's
own; nothing about the user is sent (book_http.py).

A volume is one edition, so unlike an Open Library work its ISBN is the right
one to keep. A volume with a cover image gives its volume id as
`google_cover_id`; the Next.js cover cache builds the image URL from that id
(lib/cover-cache.ts), so nothing here stores or passes on a URL. Open Library's
cover is still preferred where there is one: the cover fill first tries the
volume's ISBN there.
"""

import re

import os

from book_http import SearchUnavailable, book_row, get_json, year_of

VOLUMES_URL = "https://www.googleapis.com/books/v1/volumes"
RESULT_LIMIT = 10
FIELDS = (
    "items(id,volumeInfo(title,subtitle,authors,publishedDate,pageCount,"
    "industryIdentifiers,imageLinks))"
)
# Volume ids are 12 characters today; the column allows a little more.
VOLUME_ID = re.compile(r"^[A-Za-z0-9_-]{1,20}$")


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


def cover_of(item):
    """The volume id of a hit that has a cover image, else None.

    Google lists `imageLinks` only for a volume that has one; asked for any
    other, its cover endpoint answers with an "image not available" picture.
    """
    volume_id = item.get("id")
    info = item.get("volumeInfo") or {}
    if not isinstance(volume_id, str) or not VOLUME_ID.match(volume_id):
        return None
    links = info.get("imageLinks")
    return volume_id if isinstance(links, dict) and links else None


def normalize(item):
    info = item["volumeInfo"]
    return book_row(
        info.get("title"),
        authors=info.get("authors"),
        published_year=year_of(info.get("publishedDate")),
        isbn=isbn_of(info),
        pages=info.get("pageCount"),
        google_cover_id=cover_of(item),
    )


def _volumes(q, limit, deadline=None):
    """Each hit for the query `q`, as {"id", "volumeInfo"}. Raises SearchUnavailable."""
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
        item for item in items
        if isinstance(item, dict) and isinstance(item.get("volumeInfo"), dict)
    ]


def search(query, isbn=None, deadline=None):
    """Up to RESULT_LIMIT normalized results. Raises SearchUnavailable."""
    q = f"isbn:{isbn}" if isbn else query
    results = [normalize(item) for item in _volumes(q, RESULT_LIMIT, deadline)]
    if isbn:
        for result in results:
            result["isbn"] = isbn
    return [r for r in results if r["title"]]


def title_hits(title, author, deadline=None):
    """(title, isbn, google_cover_id) of a few volumes for a cover search."""
    q = f'intitle:"{title}"' + (f' inauthor:"{author}"' if author else "")
    return [
        (item["volumeInfo"]["title"], isbn_of(item["volumeInfo"]), cover_of(item))
        for item in _volumes(q, 5, deadline)
        if isinstance(item["volumeInfo"].get("title"), str)
    ]
