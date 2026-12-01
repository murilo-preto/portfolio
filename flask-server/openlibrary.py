"""Book lookup against Open Library's public search API.

This is the app's only outbound call to a third party. It sends the search text
and nothing else: no username, no account details, and a generic User-Agent.

Kept free of `app` and the database so the bookshelf tests can patch `urlopen`
here and never touch the network.
"""

import json
import re
import urllib.error
import urllib.parse
import urllib.request

SEARCH_URL = "https://openlibrary.org/search.json"
TIMEOUT_SECONDS = 5
RESULT_LIMIT = 10
USER_AGENT = "Namu/1.0"
FIELDS = (
    "key,title,author_name,first_publish_year,cover_i,number_of_pages_median"
)

MIN_QUERY_LENGTH = 2
MAX_QUERY_LENGTH = 200


class SearchUnavailable(Exception):
    """Open Library could not be reached, or answered with something unusable."""


def isbn_in(query):
    """The query as a bare ISBN-13 or ISBN-10 (X check digit allowed), or None."""
    value = query.replace("-", "").replace(" ", "").upper()
    if len(value) == 13 and value.isdigit():
        return value
    if len(value) == 10 and value[:9].isdigit() and value[9] in "0123456789X":
        return value
    return None


def _int(value):
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value


def normalize(doc, isbn=None):
    """One search hit, reduced to the fields a book row can hold.

    The hit's own ISBN list spans every edition of the work, in no useful
    order, so the first one is usually some translation. A result therefore
    carries an ISBN only when the search was for one, and then it is that one.
    """
    key = doc.get("key")
    work_key = None
    if isinstance(key, str) and key.startswith("/works/"):
        work_key = key[len("/works/"):][:32] or None

    authors = doc.get("author_name")
    if isinstance(authors, list):
        authors = ", ".join(a for a in authors if isinstance(a, str))[:500] or None
    else:
        authors = None

    title = doc.get("title")
    pages = _int(doc.get("number_of_pages_median"))
    cover_id = _int(doc.get("cover_i"))
    return {
        "title": title[:255] if isinstance(title, str) else "",
        "authors": authors,
        "published_year": _int(doc.get("first_publish_year")),
        "isbn": isbn,
        "pages": pages if pages is not None and 0 < pages <= 65535 else None,
        "ol_work_key": work_key,
        "cover_id": cover_id if cover_id is not None and cover_id > 0 else None,
    }


def _docs(params):
    """GET search.json with `params`; the list of docs. Raises SearchUnavailable."""
    url = f"{SEARCH_URL}?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"}
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
        raise SearchUnavailable(str(e)) from e

    docs = payload.get("docs") if isinstance(payload, dict) else None
    if not isinstance(docs, list):
        raise SearchUnavailable("Unexpected response shape")
    return [doc for doc in docs if isinstance(doc, dict)]


def search(query):
    """Up to RESULT_LIMIT normalized results for `query`. Raises SearchUnavailable."""
    docs = _docs({"q": query, "limit": RESULT_LIMIT, "fields": FIELDS})
    isbn = isbn_in(query)
    results = [normalize(doc, isbn) for doc in docs]
    return [r for r in results if r["title"]]


# ─── Cover lookup for books that arrived without one ─────────────────────────

_SERIES = re.compile(r"\s*\([^()]*#[^()]*\)\s*$")


def _plain_title(title):
    """The title without a Goodreads series suffix or a subtitle, for searching."""
    title = _SERIES.sub("", title)
    return title.split(":")[0].strip()


def _comparable(title):
    """Lower-case letters and digits only, accents kept, for a loose match."""
    return "".join(ch for ch in title.casefold() if ch.isalnum())


def _titles_match(ours, theirs):
    a, b = _comparable(_plain_title(ours)), _comparable(_plain_title(theirs))
    return bool(a) and bool(b) and (a == b or a.startswith(b) or b.startswith(a))


def _match(doc):
    cover_id = _int(doc.get("cover_i"))
    key = doc.get("key")
    work_key = None
    if isinstance(key, str) and key.startswith("/works/"):
        work_key = key[len("/works/"):][:32] or None
    return (cover_id if cover_id and cover_id > 0 else None), work_key


def find_cover(title, authors, isbn):
    """(cover_id, work_key) for a book, or (None, None) when nothing fits.

    An ISBN is an exact match, so its hit is taken as is. Otherwise it searches
    by title and first author, then by free text, and takes a hit only if its
    title agrees, so a
    near miss leaves the placeholder rather than another book's cover. Raises
    SearchUnavailable when Open Library cannot be asked at all.
    """
    if isbn:
        docs = _docs({"isbn": isbn, "limit": 1, "fields": "key,title,cover_i"})
        if docs:
            cover_id, work_key = _match(docs[0])
            if cover_id:
                return cover_id, work_key

    author = authors.split(",")[0].strip() if authors else ""
    fields = {"limit": 5, "fields": "key,title,cover_i"}
    by_field = {"title": _plain_title(title), **({"author": author} if author else {})}
    # The fielded search wants the title as Open Library has it, so a longer
    # Goodreads title ("The Hobbit, or There and Back Again") finds nothing;
    # the free-text search is looser. Both hits must pass the title check.
    for params in (by_field, {"q": f"{_plain_title(title)} {author}".strip()}):
        for doc in _docs({**params, **fields}):
            if isinstance(doc.get("title"), str) and _titles_match(title, doc["title"]):
                cover_id, work_key = _match(doc)
                if cover_id:
                    return cover_id, work_key
    return None, None
