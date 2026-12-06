"""The one way the bookshelf talks to a book metadata provider.

Every provider (calibre.py, openlibrary.py, googlebooks.py, inventaire.py) fetches through
`get_json`, so each request carries the same generic User-Agent and nothing
about the user, and every failure surfaces as SearchUnavailable.

Kept free of `app` and the database so the bookshelf tests can patch `urlopen`
and never touch the network.
"""

import json
import time
import urllib.error
import urllib.parse
import urllib.request

TIMEOUT_SECONDS = 5
USER_AGENT = "Namu/1.0"

# A request is not worth starting with less time than this left.
MIN_REQUEST_SECONDS = 1


class SearchUnavailable(Exception):
    """A provider could not be reached, or answered with something unusable."""


def _now():
    """The clock lookups are timed on; a function so tests can step it alone.

    It is perf_counter, not monotonic: the cover-fill route keeps its own
    batch budget on time.monotonic, and its test steps that clock call by
    call, so a lookup must not consume its ticks.
    """
    return time.perf_counter()


class Deadline:
    """A time budget shared by the requests of one lookup."""

    def __init__(self, seconds):
        self._end = _now() + seconds

    def timeout(self):
        """Seconds the next request may take. Raises SearchUnavailable if spent."""
        left = self._end - _now()
        if left < MIN_REQUEST_SECONDS:
            raise SearchUnavailable("Out of time")
        return min(TIMEOUT_SECONDS, left)


def get_json(url, params, deadline=None):
    """GET `url` with `params`; the decoded JSON. Raises SearchUnavailable."""
    timeout = deadline.timeout() if deadline else TIMEOUT_SECONDS
    request = urllib.request.Request(
        f"{url}?" + urllib.parse.urlencode(params),
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
        raise SearchUnavailable(str(e)) from e


def as_int(value):
    """`value` if it is a real int (not a bool), else None."""
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value


def year_of(text):
    """The year at the start of an ISO-ish date ("1937-09-21", "1937", "-0400")."""
    if not isinstance(text, str):
        return None
    sign = -1 if text.startswith("-") else 1
    digits = text.lstrip("+-")[:4]
    if len(digits) != 4 or not digits.isdigit():
        return None
    return sign * int(digits)


def book_row(title, authors=None, published_year=None, isbn=None, pages=None,
             ol_work_key=None, cover_id=None, google_cover_id=None, calibre_id=None):
    """A search result in the shape every provider returns, clipped to the columns."""
    if isinstance(authors, list):
        authors = ", ".join(a for a in authors if isinstance(a, str) and a)
    pages = as_int(pages)
    cover_id = as_int(cover_id)
    calibre_id = as_int(calibre_id)
    year = as_int(published_year)
    return {
        "title": title[:255] if isinstance(title, str) else "",
        "authors": (authors[:500] or None) if isinstance(authors, str) else None,
        "published_year": year if year is not None and -3000 <= year <= 3000 else None,
        "isbn": isbn,
        "pages": pages if pages is not None and 0 < pages <= 65535 else None,
        "ol_work_key": ol_work_key,
        "cover_id": cover_id if cover_id is not None and cover_id > 0 else None,
        "google_cover_id": google_cover_id,
        "calibre_id": calibre_id if calibre_id is not None and calibre_id > 0 else None,
    }
