"""Open Library's public search API: the bookshelf's first-choice provider.

It sends the search text and nothing else: no username, no account details, and
a generic User-Agent (book_http.py). Which provider is asked when, and the
fuzzy matching, live in book_lookup.py; this module only speaks Open Library.
"""

import re

from book_http import SearchUnavailable, as_int, book_row, get_json  # noqa: F401

SEARCH_URL = "https://openlibrary.org/search.json"
RESULT_LIMIT = 10
# The fuzzy pass casts a wider net, then book_lookup ranks and trims it.
FUZZY_CANDIDATES = 30
FIELDS = (
    "key,title,author_name,first_publish_year,cover_i,number_of_pages_median"
)
COVER_FIELDS = "key,title,author_name,cover_i"

# Lower-cased so Solr never reads a word of the query as an operator.
_OPERATORS = {"and", "or", "not", "to"}


def isbn_in(query):
    """The query as a bare ISBN-13 or ISBN-10 (X check digit allowed), or None."""
    value = query.replace("-", "").replace(" ", "").upper()
    if len(value) == 13 and value.isdigit():
        return value
    if len(value) == 10 and value[:9].isdigit() and value[9] in "0123456789X":
        return value
    return None


def work_key_of(doc):
    key = doc.get("key")
    if isinstance(key, str) and key.startswith("/works/"):
        return key[len("/works/"):][:32] or None
    return None


def normalize(doc, isbn=None):
    """One search hit, reduced to the fields a book row can hold.

    The hit's own ISBN list spans every edition of the work, in no useful
    order, so the first one is usually some translation. A result therefore
    carries an ISBN only when the search was for one, and then it is that one.
    """
    return book_row(
        doc.get("title"),
        authors=doc.get("author_name"),
        published_year=doc.get("first_publish_year"),
        isbn=isbn,
        pages=doc.get("number_of_pages_median"),
        ol_work_key=work_key_of(doc),
        cover_id=doc.get("cover_i"),
    )


def _docs(params, deadline=None):
    """GET search.json with `params`; the list of docs. Raises SearchUnavailable."""
    payload = get_json(SEARCH_URL, params, deadline)
    docs = payload.get("docs") if isinstance(payload, dict) else None
    if not isinstance(docs, list):
        raise SearchUnavailable("Unexpected response shape")
    return [doc for doc in docs if isinstance(doc, dict)]


def search(query, deadline=None):
    """Up to RESULT_LIMIT normalized results for `query`. Raises SearchUnavailable."""
    docs = _docs({"q": query, "limit": RESULT_LIMIT, "fields": FIELDS}, deadline)
    isbn = isbn_in(query)
    results = [normalize(doc, isbn) for doc in docs]
    return [r for r in results if r["title"]]


def fuzzy_query(query):
    """A looser form of `query`, or None when there is nothing to loosen.

    Open Library's search ignores Solr's `~` edit-distance syntax but honours
    trailing wildcards, so each word of four letters or more is cut to its
    first half (at least three letters) and given a `*`: "hobit tolkein"
    becomes "hob* tol*". That forgives a typo anywhere past the cut, and the
    caller ranks the much wider set of hits by how close they really are.
    Words under three letters are dropped, as a typo there leaves nothing to
    anchor on.
    """
    if isbn_in(query):
        return None
    words = [w.lower() for w in re.findall(r"\w+", query)]
    parts = []
    for word in words:
        if len(word) < 3 or word in _OPERATORS:
            continue
        if len(word) >= 4:
            word = word[:max(3, len(word) // 2)] + "*"
        parts.append(word)
    if not any(p.endswith("*") for p in parts):
        return None
    return " ".join(parts)


def fuzzy_search(query, deadline=None):
    """Candidates for a query the exact search found nothing for. Unranked."""
    loose = fuzzy_query(query)
    if loose is None:
        return []
    docs = _docs(
        {"q": loose, "limit": FUZZY_CANDIDATES, "fields": FIELDS}, deadline
    )
    results = [normalize(doc) for doc in docs]
    return [r for r in results if r["title"]]


# ─── Covers ──────────────────────────────────────────────────────────────────


def cover_of(doc):
    """(cover_id, work_key) of a search doc; cover_id is None when it has none."""
    cover_id = as_int(doc.get("cover_i"))
    return (cover_id if cover_id and cover_id > 0 else None), work_key_of(doc)


def cover_by_isbn(isbn, deadline=None):
    """(cover_id, work_key) of the edition with this ISBN, or (None, None)."""
    docs = _docs({"isbn": isbn, "limit": 1, "fields": COVER_FIELDS}, deadline)
    return cover_of(docs[0]) if docs else (None, None)


def cover_candidates(params, deadline=None):
    """A few docs for a cover search; `params` is a fielded or free-text query."""
    return _docs({**params, "limit": 5, "fields": COVER_FIELDS}, deadline)
