"""Which book metadata provider is asked, in what order, and how loosely.

Search (GET /books/search) runs in two phases:

1. As typed: the user's own Calibre library (only with CALIBRE_URL; see
   calibre.py), then Open Library, then Google Books (only with
   GOOGLE_BOOKS_API_KEY; see googlebooks.py). The first provider with any hit
   answers.
2. Close matches, when nothing matched as typed: Calibre with each word cut to
   a prefix, Open Library again with each word cut to a wildcard prefix, then
   Inventaire, whose search forgives typos. These hits are scored against the
   query here and only those close enough are kept, best first.

A provider that cannot be reached is skipped, not fatal: the search is
unavailable only when every provider it tried failed. All of it shares one
time budget, so a slow chain still answers well inside gunicorn's 30 s.

The cover fill (find_cover) asks Calibre first, for the same book by ISBN or
by title and author. Failing that, on Open Library it takes an exact title
match first and a close one second, and asks Google Books when Open Library
has nothing by title: first for an ISBN Open Library has a cover for, then for
Google's own cover image.

Nothing about the user is sent to any provider (book_http.py).
"""

import logging
import re
import unicodedata
from difflib import SequenceMatcher

import calibre
import googlebooks
import inventaire
import openlibrary
from book_http import Deadline, SearchUnavailable  # noqa: F401  (re-exported)

logger = logging.getLogger(__name__)

MIN_QUERY_LENGTH = 2
MAX_QUERY_LENGTH = 200
RESULT_LIMIT = 10

# Every request a search makes fits in this. Up to five requests can be
# asked of four providers, and five seconds each would be 25 s. Calibre is
# on the LAN and answers in milliseconds, so its few requests add little.
SEARCH_BUDGET_SECONDS = 20
# One book's cover lookup: Calibre's few, then up to three Open Library
# requests, then Google Books and one more Open Library request for the ISBN
# it found.
LOOKUP_BUDGET_SECONDS = 15

# How close a hit must be to the query to count as a close match: the mean,
# over the query's words, of each word's best similarity to a word of the
# hit's title and authors. "hobit tolkein" scores 0.88 against The Hobbit by
# J.R.R. Tolkien, and 0.63 against The Lord of the Rings.
SEARCH_THRESHOLD = 0.75
# How close another title must be to take its cover, and how close a surname.
# Stricter: a wrong cover is worse than the placeholder.
COVER_THRESHOLD = 0.85
AUTHOR_THRESHOLD = 0.85


# ─── Text comparison ─────────────────────────────────────────────────────────

_SERIES = re.compile(r"\s*\([^()]*#[^()]*\)\s*$")


def plain_title(title):
    """The title without a Goodreads series suffix or a subtitle, for searching."""
    title = _SERIES.sub("", title)
    return title.split(":")[0].strip()


def _comparable(text):
    """Lower-case letters and digits only, accents kept, for an exact match."""
    return "".join(ch for ch in text.casefold() if ch.isalnum())


def _unaccented(text):
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def _words(text):
    return re.findall(r"\w+", _unaccented(text or ""))


def similarity(a, b):
    """0..1, how alike two strings are, ignoring case, accents and punctuation."""
    a, b = "".join(_words(a)), "".join(_words(b))
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a, b).ratio()


def titles_match(ours, theirs):
    """The same title, give or take a subtitle, series suffix or punctuation."""
    a, b = _comparable(plain_title(ours)), _comparable(plain_title(theirs))
    return bool(a) and bool(b) and (a == b or a.startswith(b) or b.startswith(a))


def titles_close(ours, theirs):
    return similarity(plain_title(ours), plain_title(theirs)) >= COVER_THRESHOLD


def authors_agree(author, theirs):
    """Our first author's surname is near one of theirs.

    With no author of ours there is nothing to contradict. With one but none of
    theirs, a close title alone is too little to go on.
    """
    ours = _words(author)
    if not ours:
        return True
    names = [n for n in theirs or [] if isinstance(n, str)]
    return any(
        words and SequenceMatcher(None, ours[-1], words[-1]).ratio() >= AUTHOR_THRESHOLD
        for words in map(_words, names)
    )


def match_score(query, result):
    """0..1, how well a result's title and authors cover the words of `query`."""
    wanted = _words(query)
    # Short words only count when they are all there is: "of" and "the" match
    # nearly anything and would drag a real match's mean up for no reason.
    wanted = [w for w in wanted if len(w) >= 3] or wanted
    have = _words(f"{result['title']} {result.get('authors') or ''}")
    if not wanted or not have:
        return 0.0
    return sum(
        max(SequenceMatcher(None, w, h).ratio() for h in have) for w in wanted
    ) / len(wanted)


def _ranked(query, results):
    scored = [(match_score(query, r), i, r) for i, r in enumerate(results)]
    kept = [(s, i, r) for s, i, r in scored if s >= SEARCH_THRESHOLD]
    kept.sort(key=lambda t: (-t[0], t[1]))
    return [(s, r) for s, _, r in kept[:RESULT_LIMIT]]


# ─── Search ──────────────────────────────────────────────────────────────────


def search(query):
    """Results for `query` from the first provider that has any.

    Returns {"results": [...], "source": provider name or None,
    "close_matches": True when nothing matched as typed and these are
    the nearest hits instead}. Raises SearchUnavailable when no provider
    could be asked at all.
    """
    deadline = Deadline(SEARCH_BUDGET_SECONDS)
    isbn = openlibrary.isbn_in(query)
    answered = set()

    def ask(name, lookup):
        try:
            results = lookup()
        except SearchUnavailable as e:
            logger.warning(f"{name} search failed: {e}")
            return None
        answered.add(name)
        return results

    def found(results, source, close=False):
        return {"results": results, "source": source, "close_matches": close}

    as_typed = []
    if calibre.enabled():
        as_typed.append(("Calibre", lambda: calibre.search(query, isbn, deadline)))
    as_typed.append(("Open Library", lambda: openlibrary.search(query, deadline)))
    if googlebooks.enabled():
        as_typed.append(
            ("Google Books", lambda: googlebooks.search(query, isbn, deadline))
        )
    for name, lookup in as_typed:
        results = ask(name, lookup)
        if results:
            return found(results, name)

    # An ISBN is matched exactly or not at all.
    if not isbn:
        close = []
        if "Calibre" in answered:
            close.append(("Calibre", lambda: calibre.fuzzy_search(query, deadline)))
        # Open Library already said it is unreachable; no point asking again.
        if "Open Library" in answered:
            close.append(
                ("Open Library", lambda: openlibrary.fuzzy_search(query, deadline))
            )
        close.append(("Inventaire", lambda: inventaire.search(query, deadline)))
        for name, lookup in close:
            ranked = _ranked(query, ask(name, lookup) or [])
            if ranked:
                best = ranked[0][0]
                return found([r for _, r in ranked], name, close=best < 1)

    if not answered:
        raise SearchUnavailable("No book provider could be reached")
    return found([], None)


# ─── Covers ──────────────────────────────────────────────────────────────────


def _unseriesed(title):
    """The title without a Goodreads series suffix, its subtitle kept."""
    return _SERIES.sub("", title).strip()


def _colon_parts(title):
    """A title's whole, and its sides of the first colon when it has one:
    "Mistborn: The Final Empire" is also "Mistborn" and "The Final Empire"."""
    whole = _unseriesed(title)
    head, sep, tail = whole.partition(":")
    return whole, (head.strip(), tail.strip()) if sep else ()


def _same_title(ours, theirs):
    """The same title, or one side of the other's colon: a library keeps
    "The Final Empire" for "Mistborn: The Final Empire", and "Into the
    Labyrinth: Mage Errant" for "Into the Labyrinth". One title merely starting
    with the other is not enough, as titles_match allows: a library holds whole
    series, and "Dune" is not "Dune Messiah"."""
    our_whole, our_sides = _colon_parts(ours)
    their_whole, their_sides = _colon_parts(theirs)
    a, b = _comparable(our_whole), _comparable(their_whole)
    if not a or not b:
        return False
    return a == b or a in map(_comparable, their_sides) or b in map(_comparable, our_sides)


def _close_title(ours, theirs):
    """titles_close, but two titles sharing the part before a colon are
    compared on the rest alone: "Mistborn: The Final Empire" and "Mistborn:
    Secret History" share a series, not a book."""
    _, our_sides = _colon_parts(ours)
    _, their_sides = _colon_parts(theirs)
    if our_sides and their_sides and _comparable(our_sides[0]) == _comparable(their_sides[0]):
        return similarity(our_sides[1], their_sides[1]) >= COVER_THRESHOLD
    return titles_close(ours, theirs)


def _calibre_match(title, author, isbn, deadline):
    """The Calibre id of this book in the user's library, else None.

    A hit by ISBN is the book. Otherwise a hit must have the same title
    (_same_title), or a close one (_close_title) with the author agreeing too.
    Calibre being down only means asking the public providers instead.
    """
    try:
        candidates = calibre.cover_candidates(_unseriesed(title), author, isbn, deadline)
    except SearchUnavailable as e:
        logger.warning(f"Calibre cover lookup failed: {e}")
        return None
    for book_id, theirs, their_authors, by_isbn in candidates:
        if by_isbn or _same_title(title, theirs):
            return book_id
    for book_id, theirs, their_authors, _ in candidates:
        if _close_title(title, theirs) and authors_agree(author, their_authors):
            return book_id
    return None


def find_cover(title, authors, isbn):
    """(cover_id, work_key, google_cover_id, calibre_id) for a book; all None
    when nothing fits.

    The user's Calibre library is asked first: if the book is there, its
    Calibre id is the answer, and its cover is the user's own. Otherwise, an
    ISBN is an exact match, so its hit is taken as is. Otherwise it searches
    Open Library by title and first author, then by free text, and takes the
    first hit whose title agrees; failing that, the closest hit whose title is
    nearly the same and whose author agrees. A near miss leaves the
    placeholder rather than another book's cover. Last, Google Books may know
    the book under that title and give an ISBN Open Library has a cover for;
    failing that, its own cover image of a volume whose title agrees. At most
    one of the four is set.

    Raises SearchUnavailable when Open Library cannot be asked at all, or the
    lookup outlasts LOOKUP_BUDGET_SECONDS; the book then stays unchecked.
    """
    deadline = Deadline(LOOKUP_BUDGET_SECONDS)
    author = authors.split(",")[0].strip() if authors else ""
    if calibre.enabled():
        calibre_id = _calibre_match(title, author, isbn, deadline)
        if calibre_id:
            return None, None, None, calibre_id

    if isbn:
        cover_id, work_key = openlibrary.cover_by_isbn(isbn, deadline)
        if cover_id:
            return cover_id, work_key, None, None

    plain = plain_title(title)
    by_field = {"title": plain, **({"author": author} if author else {})}
    closest = None
    # The fielded search wants the title as Open Library has it, so a longer
    # Goodreads title ("The Hobbit, or There and Back Again") finds nothing;
    # the free-text search is looser. Every hit must pass the title check.
    for params in (by_field, {"q": f"{plain} {author}".strip()}):
        for doc in openlibrary.cover_candidates(params, deadline):
            theirs = doc.get("title")
            cover_id, work_key = openlibrary.cover_of(doc)
            if not isinstance(theirs, str) or not cover_id:
                continue
            if titles_match(title, theirs):
                return cover_id, work_key, None, None
            if titles_close(title, theirs) and authors_agree(
                author, doc.get("author_name")
            ):
                score = similarity(plain, plain_title(theirs))
                if closest is None or score > closest[0]:
                    closest = (score, cover_id, work_key)
    if closest:
        return closest[1], closest[2], None, None

    google_cover = None
    if googlebooks.enabled():
        try:
            asked_isbn = False
            for theirs, other_isbn, volume_cover in googlebooks.title_hits(
                plain, author, deadline
            ):
                if not (titles_match(title, theirs) or titles_close(title, theirs)):
                    continue
                # One ISBN is tried on Open Library, whose covers are larger
                # and permanent; Google's image is the fallback.
                if other_isbn and other_isbn != isbn and not asked_isbn:
                    asked_isbn = True
                    cover_id, work_key = openlibrary.cover_by_isbn(other_isbn, deadline)
                    if cover_id:
                        return cover_id, work_key, None, None
                if google_cover is None:
                    google_cover = volume_cover
        except SearchUnavailable as e:
            # Open Library has already answered for this book; Google is
            # only a second opinion, so its failure does not hold it back.
            logger.warning(f"Google Books cover lookup failed: {e}")
    return None, None, google_cover, None
