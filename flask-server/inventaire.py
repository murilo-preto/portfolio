"""Inventaire (inventaire.io): the bookshelf's last provider, needing no key.

Its search is built on Wikidata and forgives typos, which makes it a good last
resort for a title neither Open Library nor Google Books could place. A search
answers with work ids and labels only, so authors and dates take one more
request for the works and one for their authors' names: three in all, each
within the lookup's shared time budget. Nothing about the user is sent
(book_http.py).

Results carry no ISBN (a work spans editions) and no cover; the cover fill
looks for an Open Library one by title afterwards.
"""

from book_http import SearchUnavailable, book_row, get_json, year_of

SEARCH_URL = "https://inventaire.io/api/search"
ENTITIES_URL = "https://inventaire.io/api/entities"
RESULT_LIMIT = 10
LANG = "en"

AUTHOR = "wdt:P50"
PUBLISHED = "wdt:P577"


def _entities(uris, attributes, deadline):
    payload = get_json(ENTITIES_URL, {
        "action": "by-uris",
        "uris": "|".join(uris),
        "attributes": attributes,
        "lang": LANG,
    }, deadline)
    entities = payload.get("entities") if isinstance(payload, dict) else None
    if not isinstance(entities, dict):
        raise SearchUnavailable("Unexpected response shape")
    return entities


def _label(entity, fallback=None):
    labels = entity.get("labels") if isinstance(entity, dict) else None
    if isinstance(labels, dict) and labels:
        label = labels.get(LANG) or next(iter(labels.values()))
        if isinstance(label, str) and label:
            return label
    return fallback


def _claims(entity, prop):
    claims = entity.get("claims") if isinstance(entity, dict) else None
    values = claims.get(prop) if isinstance(claims, dict) else None
    return [v for v in values if isinstance(v, str)] if isinstance(values, list) else []


def search(query, deadline=None):
    """Up to RESULT_LIMIT normalized works for `query`. Raises SearchUnavailable."""
    payload = get_json(SEARCH_URL, {
        "types": "work", "search": query, "lang": LANG, "limit": RESULT_LIMIT,
    }, deadline)
    hits = payload.get("results") if isinstance(payload, dict) else None
    if not isinstance(hits, list):
        raise SearchUnavailable("Unexpected response shape")
    hits = [
        h for h in hits
        if isinstance(h, dict) and isinstance(h.get("uri"), str)
        and isinstance(h.get("label"), str) and h["label"]
    ]
    if not hits:
        return []

    # The search hit alone still makes a usable result, so a failure past
    # this point costs the authors and years, not the answer.
    works, names = {}, {}
    try:
        works = _entities([h["uri"] for h in hits], "labels|claims", deadline)
        author_uris = list(dict.fromkeys(
            uri for work in works.values() for uri in _claims(work, AUTHOR)
        ))
        if author_uris:
            people = _entities(author_uris, "labels", deadline)
            names = {uri: _label(person) for uri, person in people.items()}
    except SearchUnavailable:
        pass

    results = []
    for hit in hits:
        work = works.get(hit["uri"], {})
        dates = _claims(work, PUBLISHED)
        authors = [names.get(uri) for uri in _claims(work, AUTHOR)]
        results.append(book_row(
            # The work's English label, not its title claim: that is the
            # title in the original language ("Der Steppenwolf").
            _label(work, hit["label"]),
            authors=[a for a in authors if a],
            published_year=year_of(dates[0]) if dates else None,
        ))
    return [r for r in results if r["title"]]
