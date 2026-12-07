"""
Bookshelf tests (routes/books.py, book_lookup.py and its providers)
====================================================================

The bookshelf keeps metadata about the books a user has read, is reading or
wants to read. These run against the real database and cover validation, the
status and date rules, the duplicate-work refusal, that one user can never see,
change or remove another's books, and that deleting a user takes their books
with them.

Book search and cover lookup (Open Library, then Google Books and Inventaire,
then close matches) are covered with `urlopen` patched, so no test ever reaches
the network.

Run with:
  RUN_INTEGRATION_TESTS=true pytest test/test_books.py -v
"""
import io
import json
import os
import socket
import sys
import urllib.error
import uuid
from unittest.mock import patch

import pytest

pytestmark = pytest.mark.integration

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "flask-server"))

from app import app, get_cursor  # noqa: E402
import book_http  # noqa: E402
import book_lookup  # noqa: E402
import openlibrary  # noqa: E402

PASSWORD = "S3cur3P@ssw0rd!"


@pytest.fixture(scope="module")
def client():
    if os.getenv("RUN_INTEGRATION_TESTS") != "true":
        pytest.skip("Integration tests not enabled. Set RUN_INTEGRATION_TESTS=true")

    app.config["TESTING"] = True
    app.config["JWT_SECRET_KEY"] = "test-secret-key-for-book-integration-64chars-long!!!!!!!"
    app.config["JWT_TOKEN_LOCATION"] = ["headers"]

    with app.app_context(), app.test_client() as c:
        yield c


def _new_user(client):
    """Register a user; return (username, auth headers)."""
    username = f"book_{uuid.uuid4().hex[:12]}"
    assert client.post(
        "/register", json={"username": username, "password": PASSWORD}
    ).status_code == 201
    login = client.post("/login", json={"username": username, "password": PASSWORD})
    assert login.status_code == 200
    return username, {"Authorization": f"Bearer {login.get_json()['access_token']}"}


@pytest.fixture(autouse=True)
def no_google_key(monkeypatch):
    """Google Books stays off unless a test turns it on, whatever the host has."""
    monkeypatch.delenv("GOOGLE_BOOKS_API_KEY", raising=False)


@pytest.fixture(autouse=True)
def no_calibre(monkeypatch):
    """Calibre stays off unless a test turns it on, whatever the host has."""
    monkeypatch.delenv("CALIBRE_URL", raising=False)
    monkeypatch.delenv("CALIBRE_LIBRARY", raising=False)


@pytest.fixture
def alice(client):
    return _new_user(client)


@pytest.fixture
def bob(client):
    return _new_user(client)


EARTHSEA = {
    "title": "A Wizard of Earthsea",
    "authors": "Ursula K. Le Guin",
    "published_year": 1968,
    "isbn": "978-0-547-77374-2",
    "pages": 183,
    "ol_work_key": "OL59844W",
    "cover_id": 8236472,
    "status": "read",
    "started_on": "2026-03-01",
    "finished_on": "2026-03-09",
}


def _create(client, user, **body):
    return client.post("/books", headers=user[1], json=body)


def _book(client, user, **body):
    response = _create(client, user, **body)
    assert response.status_code == 201, response.get_json()
    return response.get_json()["book"]


def _listing(client, user):
    response = client.get("/books", headers=user[1])
    assert response.status_code == 200
    return response.get_json()["books"]


# ─── Create and list ──────────────────────────────────────────────────────────


class TestCreate:
    def test_a_book_from_open_library_keeps_every_field(self, client, alice):
        book = _book(client, alice, **EARTHSEA)

        assert book["title"] == "A Wizard of Earthsea"
        assert book["authors"] == "Ursula K. Le Guin"
        assert book["published_year"] == 1968
        # Hyphens are dropped, so the same ISBN typed two ways matches.
        assert book["isbn"] == "9780547773742"
        assert book["pages"] == 183
        assert book["ol_work_key"] == "OL59844W"
        assert book["cover_id"] == 8236472
        assert book["started_on"] == "2026-03-01"
        assert book["finished_on"] == "2026-03-09"

    def test_a_google_books_cover_is_kept(self, client, alice):
        book = _book(client, alice, title="Mage Errant", google_cover_id="jdbf0QEACAAJ")
        assert book["google_cover_id"] == "jdbf0QEACAAJ"
        assert book["cover_id"] is None

    def test_a_title_alone_is_enough_and_defaults_to_read(self, client, alice):
        book = _book(client, alice, title="  Typed by hand  ")

        assert book["title"] == "Typed by hand"
        assert book["status"] == "read"
        for key in ("authors", "published_year", "isbn", "pages", "ol_work_key",
                    "cover_id", "google_cover_id", "calibre_id", "started_on",
                    "finished_on"):
            assert book[key] is None

    def test_the_same_open_library_work_is_refused_twice(self, client, alice):
        _book(client, alice, title="Dune", ol_work_key="OL893415W")

        again = _create(client, alice, title="Dune (again)", ol_work_key="OL893415W")
        assert again.status_code == 409
        assert "already on your shelf" in again.get_json()["error"]

    def test_hand_typed_books_may_share_a_title(self, client, alice):
        _book(client, alice, title="Untitled notebook")
        _book(client, alice, title="Untitled notebook")

    def test_two_users_may_shelve_the_same_work(self, client, alice, bob):
        _book(client, alice, title="Dune", ol_work_key="OL893415W")
        _book(client, bob, title="Dune", ol_work_key="OL893415W")

    def test_the_listing_orders_reading_then_read_newest_first_then_wanted_then_on_hold(
        self, client, alice
    ):
        _book(client, alice, title="Paused", status="on_hold")
        _book(client, alice, title="Wanted", status="want")
        _book(client, alice, title="Old read", finished_on="2025-01-01")
        _book(client, alice, title="Reading", status="reading")
        _book(client, alice, title="New read", finished_on="2026-01-01")

        titles = [b["title"] for b in _listing(client, alice)]
        assert titles == ["Reading", "New read", "Old read", "Wanted", "Paused"]

    def test_a_book_on_hold_keeps_the_date_it_was_started(self, client, alice):
        book = _book(client, alice, title="x", status="on_hold", started_on="2026-01-01")
        assert book["status"] == "on_hold"
        assert book["started_on"] == "2026-01-01"
        assert book["finished_on"] is None


# ─── Validation ───────────────────────────────────────────────────────────────


class TestValidation:
    @pytest.mark.parametrize("body,fragment", [
        ({}, "title"),
        ({"title": "   "}, "title"),
        ({"title": "x" * 256}, "title"),
        ({"title": 42}, "title"),
        ({"title": "x", "authors": "a" * 501}, "authors"),
        ({"title": "x", "authors": ["Le Guin"]}, "authors"),
        ({"title": "x", "published_year": "1968"}, "published_year"),
        ({"title": "x", "published_year": True}, "published_year"),
        ({"title": "x", "published_year": 3001}, "published_year"),
        ({"title": "x", "pages": 0}, "pages"),
        ({"title": "x", "pages": 70000}, "pages"),
        ({"title": "x", "cover_id": -1}, "cover_id"),
        ({"title": "x", "google_cover_id": "http://example.com/x.jpg"}, "google_cover_id"),
        ({"title": "x", "google_cover_id": "a" * 21}, "google_cover_id"),
        ({"title": "x", "google_cover_id": 42}, "google_cover_id"),
        ({"title": "x", "isbn": "12345"}, "isbn"),
        ({"title": "x", "isbn": "97805477737X2"}, "isbn"),
        ({"title": "x", "ol_work_key": "OL123M"}, "ol_work_key"),
        ({"title": "x", "ol_work_key": "/works/OL1W"}, "ol_work_key"),
        ({"title": "x", "status": "finished"}, "status"),
        ({"title": "x", "status": None}, "status"),
        ({"title": "x", "started_on": "2026-02-30"}, "started_on"),
        ({"title": "x", "finished_on": "2026-3-1"}, "finished_on"),
        ({"title": "x", "finished_on": 20260301}, "finished_on"),
    ])
    def test_bad_fields_are_refused_with_a_reason(self, client, alice, body, fragment):
        response = _create(client, alice, **body)
        assert response.status_code == 400
        assert fragment in response.get_json()["error"]

    def test_a_body_that_is_not_an_object_is_refused(self, client, alice):
        response = client.post("/books", headers=alice[1], json=["title"])
        assert response.status_code == 400

    def test_an_isbn_10_ending_in_x_is_accepted(self, client, alice):
        assert _book(client, alice, title="x", isbn="0-8044-2957-x")["isbn"] == "080442957X"

    @pytest.mark.parametrize("body", [
        {"status": "want", "started_on": "2026-01-01"},
        {"status": "want", "finished_on": "2026-01-01"},
        {"status": "reading", "finished_on": "2026-01-01"},
        {"status": "on_hold", "finished_on": "2026-01-01"},
        {"status": "shelved"},
        {"started_on": "2026-02-01", "finished_on": "2026-01-01"},
    ])
    def test_dates_that_contradict_the_status_are_refused(self, client, alice, body):
        response = _create(client, alice, title="x", **body)
        assert response.status_code == 400

    def test_a_book_may_start_and_finish_on_the_same_day(self, client, alice):
        _book(client, alice, title="x", started_on="2026-01-01", finished_on="2026-01-01")


# ─── Update and delete ────────────────────────────────────────────────────────


class TestUpdate:
    def test_only_the_fields_sent_change(self, client, alice):
        book = _book(client, alice, **EARTHSEA)

        response = client.patch(
            f"/books/{book['id']}", headers=alice[1], json={"pages": 200}
        )
        assert response.status_code == 200
        updated = response.get_json()["book"]
        assert updated["pages"] == 200
        assert {k: v for k, v in updated.items() if k != "pages"} == {
            k: v for k, v in book.items() if k != "pages"
        }

    def test_a_field_can_be_cleared_with_null(self, client, alice):
        book = _book(client, alice, **EARTHSEA)

        updated = client.patch(
            f"/books/{book['id']}", headers=alice[1], json={"authors": None, "isbn": ""}
        ).get_json()["book"]
        assert updated["authors"] is None
        assert updated["isbn"] is None

    def test_moving_to_want_keeping_dates_is_refused(self, client, alice):
        book = _book(client, alice, **EARTHSEA)

        response = client.patch(
            f"/books/{book['id']}", headers=alice[1], json={"status": "want"}
        )
        assert response.status_code == 400

    def test_moving_to_want_with_the_dates_cleared_is_accepted(self, client, alice):
        book = _book(client, alice, **EARTHSEA)

        response = client.patch(
            f"/books/{book['id']}",
            headers=alice[1],
            json={"status": "want", "started_on": None, "finished_on": None},
        )
        assert response.status_code == 200
        assert response.get_json()["book"]["status"] == "want"

    def test_putting_a_book_on_hold_keeps_its_start_and_resuming_it_too(
        self, client, alice
    ):
        book = _book(client, alice, title="x", status="reading", started_on="2026-01-01")

        held = client.patch(
            f"/books/{book['id']}", headers=alice[1], json={"status": "on_hold"}
        )
        assert held.status_code == 200
        assert held.get_json()["book"]["status"] == "on_hold"
        assert held.get_json()["book"]["started_on"] == "2026-01-01"

        resumed = client.patch(
            f"/books/{book['id']}", headers=alice[1], json={"status": "reading"}
        ).get_json()["book"]
        assert (resumed["status"], resumed["started_on"]) == ("reading", "2026-01-01")

    def test_moving_a_finished_book_on_hold_keeping_its_finish_is_refused(
        self, client, alice
    ):
        book = _book(client, alice, **EARTHSEA)

        response = client.patch(
            f"/books/{book['id']}", headers=alice[1], json={"status": "on_hold"}
        )
        assert response.status_code == 400
        assert "on hold" in response.get_json()["error"]

    def test_a_new_start_after_the_stored_finish_is_refused(self, client, alice):
        book = _book(client, alice, **EARTHSEA)

        response = client.patch(
            f"/books/{book['id']}", headers=alice[1], json={"started_on": "2026-04-01"}
        )
        assert response.status_code == 400

    def test_finishing_a_book_in_progress(self, client, alice):
        book = _book(client, alice, title="x", status="reading", started_on="2026-01-01")

        updated = client.patch(
            f"/books/{book['id']}",
            headers=alice[1],
            json={"status": "read", "finished_on": "2026-01-20"},
        ).get_json()["book"]
        assert updated["status"] == "read"
        assert updated["started_on"] == "2026-01-01"
        assert updated["finished_on"] == "2026-01-20"

    def test_an_empty_update_is_refused(self, client, alice):
        book = _book(client, alice, title="x")
        response = client.patch(f"/books/{book['id']}", headers=alice[1], json={})
        assert response.status_code == 400

    def test_taking_a_work_already_shelved_is_refused(self, client, alice):
        _book(client, alice, title="Dune", ol_work_key="OL893415W")
        other = _book(client, alice, title="Something else")

        response = client.patch(
            f"/books/{other['id']}", headers=alice[1], json={"ol_work_key": "OL893415W"}
        )
        assert response.status_code == 409

    def test_an_unknown_book_is_404(self, client, alice):
        response = client.patch("/books/999999999", headers=alice[1], json={"title": "x"})
        assert response.status_code == 404


class TestDelete:
    def test_a_book_is_removed(self, client, alice):
        book = _book(client, alice, title="x")

        assert client.delete(f"/books/{book['id']}", headers=alice[1]).status_code == 200
        assert book["id"] not in {b["id"] for b in _listing(client, alice)}
        assert client.delete(f"/books/{book['id']}", headers=alice[1]).status_code == 404


# ─── Ownership ────────────────────────────────────────────────────────────────


class TestOwnership:
    def test_a_listing_holds_only_the_callers_books(self, client, alice, bob):
        mine = _book(client, alice, title="Alice's")
        theirs = _book(client, bob, title="Bob's")

        ids = {b["id"] for b in _listing(client, alice)}
        assert mine["id"] in ids
        assert theirs["id"] not in ids

    def test_another_users_book_cannot_be_changed_or_removed(self, client, alice, bob):
        book = _book(client, alice, title="Alice's")

        assert client.patch(
            f"/books/{book['id']}", headers=bob[1], json={"title": "Bob's now"}
        ).status_code == 404
        assert client.delete(f"/books/{book['id']}", headers=bob[1]).status_code == 404
        assert _listing(client, alice)[0]["title"] == "Alice's"

    def test_deleting_a_user_deletes_their_books(self, client, alice):
        """migration 014's cascade: the account stays deletable, nothing is left."""
        _book(client, alice, **EARTHSEA)

        with get_cursor() as cursor:
            cursor.execute("SELECT id FROM users WHERE username = %s", (alice[0],))
            user_id = cursor.fetchone()["id"]
            cursor.execute("DELETE FROM users WHERE id = %s", (user_id,))
            cursor.execute("SELECT COUNT(*) AS n FROM books WHERE user_id = %s", (user_id,))
            assert cursor.fetchone()["n"] == 0
            # Lookup rows outlive their owner by design (CLAUDE.md); tidy them.
            for table in ("category", "finance_categories", "todo_categories", "todo_tags"):
                cursor.execute(f"DELETE FROM {table} WHERE user_id = %s", (user_id,))


# ─── Open Library search ──────────────────────────────────────────────────────


class _Response(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()


def _respond_with(payload):
    return _Response(json.dumps(payload).encode("utf-8"))


EARTHSEA_HIT = {
    "key": "/works/OL59844W",
    "title": "A Wizard of Earthsea",
    "author_name": ["Ursula K. Le Guin"],
    "first_publish_year": 1968,
    "isbn": ["9788374692274", "0553262505"],
    "cover_i": 8236472,
    "number_of_pages_median": 183,
}


class TestSearch:
    def test_results_are_normalized_to_book_fields(self, client, alice):
        with patch.object(
            book_http.urllib.request, "urlopen",
            return_value=_respond_with({"docs": [EARTHSEA_HIT, {"title": "Bare"}]}),
        ) as urlopen:
            response = client.get("/books/search?q=earthsea", headers=alice[1])

        assert response.status_code == 200
        first, bare = response.get_json()["results"]
        assert first == {
            "title": "A Wizard of Earthsea",
            "authors": "Ursula K. Le Guin",
            "published_year": 1968,
            # The hit's ISBNs span every edition; none is picked for a
            # title search.
            "isbn": None,
            "pages": 183,
            "ol_work_key": "OL59844W",
            "cover_id": 8236472,
            "google_cover_id": None,
            "calibre_id": None,
        }
        assert bare["title"] == "Bare"
        assert bare["ol_work_key"] is None and bare["cover_id"] is None

        request = urlopen.call_args.args[0]
        assert request.full_url.startswith("https://openlibrary.org/search.json?")
        assert "q=earthsea" in request.full_url
        assert urlopen.call_args.kwargs["timeout"] == book_http.TIMEOUT_SECONDS

    def test_an_isbn_search_carries_that_isbn_onto_its_results(self, client, alice):
        with patch.object(
            book_http.urllib.request, "urlopen",
            return_value=_respond_with({"docs": [EARTHSEA_HIT]}),
        ):
            response = client.get(
                "/books/search", query_string={"q": "978-0-547-77374-2"}, headers=alice[1]
            )

        assert response.get_json()["results"][0]["isbn"] == "9780547773742"

    def test_the_requests_carry_nothing_about_the_user(self, client, alice, monkeypatch):
        """Every provider in the chain, the fallbacks included."""
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        with patch.object(
            book_http.urllib.request, "urlopen",
            side_effect=lambda *a, **k: _respond_with({"docs": []}),
        ) as urlopen:
            client.get("/books/search?q=dune", headers=alice[1])

        hosts = {call.args[0].host for call in urlopen.call_args_list}
        assert hosts == {"openlibrary.org", "www.googleapis.com", "inventaire.io"}
        for call in urlopen.call_args_list:
            request = call.args[0]
            assert alice[0] not in request.full_url
            assert request.get_header("User-agent") == book_http.USER_AGENT
            assert request.get_header("Authorization") is None

    def test_a_search_hit_can_be_shelved_as_is(self, client, alice):
        with patch.object(
            book_http.urllib.request, "urlopen",
            return_value=_respond_with({"docs": [EARTHSEA_HIT]}),
        ):
            hit = client.get("/books/search?q=earthsea", headers=alice[1]).get_json()[
                "results"
            ][0]

        assert _create(client, alice, **hit).status_code == 201

    @pytest.mark.parametrize("query", ["", "a", "   a   ", "x" * 201])
    def test_a_query_out_of_bounds_is_refused_without_a_lookup(
        self, client, alice, query
    ):
        with patch.object(book_http.urllib.request, "urlopen") as urlopen:
            response = client.get(
                "/books/search", query_string={"q": query}, headers=alice[1]
            )
        assert response.status_code == 400
        urlopen.assert_not_called()

    @pytest.mark.parametrize("failure", [
        urllib.error.URLError("unreachable"),
        socket.timeout("timed out"),
        TimeoutError("timed out"),
    ])
    def test_an_unreachable_open_library_is_a_502(self, client, alice, failure):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=failure):
            response = client.get("/books/search?q=dune", headers=alice[1])
        assert response.status_code == 502
        assert response.get_json() == {"error": "Book search is unavailable"}

    @pytest.mark.parametrize("payload", [["not", "an", "object"], {"no_docs": True}])
    def test_an_unexpected_answer_is_a_502(self, client, alice, payload):
        with patch.object(
            book_http.urllib.request, "urlopen", return_value=_respond_with(payload)
        ):
            response = client.get("/books/search?q=dune", headers=alice[1])
        assert response.status_code == 502

    def test_a_non_json_answer_is_a_502(self, client, alice):
        with patch.object(
            book_http.urllib.request, "urlopen",
            return_value=_Response(b"<html>Bad gateway</html>"),
        ):
            response = client.get("/books/search?q=dune", headers=alice[1])
        assert response.status_code == 502


# ─── Fallback providers and close matches ─────────────────────────────────────


def _routed(*table):
    """A urlopen stand-in answering by URL: the first (fragment, answer) whose
    fragment is in the URL. An answer that is a list is used up in order; an
    exception is raised. Any other request fails the test."""

    def urlopen(request, timeout):
        for fragment, answer in table:
            if fragment in request.full_url:
                if isinstance(answer, list):
                    answer = answer.pop(0)
                if isinstance(answer, Exception):
                    raise answer
                return _respond_with(answer)
        raise AssertionError(f"Unexpected request: {request.full_url}")

    return urlopen


OL_EXACT = "openlibrary.org/search.json?q=hobit+tolkein"
OL = "openlibrary.org/search.json"
GOOGLE = "googleapis.com/books/v1/volumes"
INVENTAIRE_SEARCH = "inventaire.io/api/search"
INVENTAIRE_ENTITIES = "inventaire.io/api/entities"
DOWN = urllib.error.URLError("down")

HOBBIT_HIT = {"key": "/works/OL27482W", "title": "The Hobbit",
              "author_name": ["J.R.R. Tolkien"], "cover_i": 14627509}
UNRELATED_HIT = {"key": "/works/OL1W", "title": "Hobson's Choice",
                 "author_name": ["Harold Brighouse"]}
GOOGLE_VOLUME = {"volumeInfo": {
    "title": "A Wizard of Earthsea", "authors": ["Ursula K. Le Guin"],
    "publishedDate": "2012-09-11", "pageCount": 264,
    "industryIdentifiers": [
        {"type": "ISBN_10", "identifier": "0547773749"},
        {"type": "ISBN_13", "identifier": "9780547773742"},
    ],
}}


# A volume Google has a cover image for: it lists imageLinks.
GOOGLE_VOLUME_WITH_COVER = {
    "id": "jdbf0QEACAAJ",
    "volumeInfo": {
        "title": "Mage Errant", "authors": ["John Bierce"],
        "imageLinks": {"thumbnail": "http://books.google.com/books/content?id=jdbf0QEACAAJ"},
    },
}


class TestSearchFallback:
    def _search(self, client, user, q):
        return client.get("/books/search", query_string={"q": q}, headers=user[1])

    def test_open_library_answers_first(self, client, alice, monkeypatch):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        with patch.object(book_http.urllib.request, "urlopen",
                          side_effect=_routed((OL, {"docs": [EARTHSEA_HIT]}))):
            body = self._search(client, alice, "earthsea").get_json()
        assert body["source"] == "Open Library"
        assert body["close_matches"] is False

    def test_google_books_answers_when_open_library_is_down(
        self, client, alice, monkeypatch
    ):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, DOWN), (GOOGLE, {"items": [GOOGLE_VOLUME]}),
        )) as urlopen:
            response = self._search(client, alice, "earthsea")

        assert response.status_code == 200
        body = response.get_json()
        assert body["source"] == "Google Books"
        assert body["results"] == [{
            "title": "A Wizard of Earthsea",
            "authors": "Ursula K. Le Guin",
            "published_year": 2012,
            # A volume is one edition, so its own ISBN is the right one.
            "isbn": "9780547773742",
            "pages": 264,
            "ol_work_key": None,
            "cover_id": None,
            # GOOGLE_VOLUME lists no image.
            "google_cover_id": None,
            "calibre_id": None,
        }]
        google = urlopen.call_args_list[-1].args[0].full_url
        assert "key=server-key" in google and "q=earthsea" in google

    def test_a_google_hit_with_an_image_carries_its_volume_id(
        self, client, alice, monkeypatch
    ):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        no_image = {**GOOGLE_VOLUME, "id": "noImage00001"}
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, {"docs": []}),
            (GOOGLE, {"items": [GOOGLE_VOLUME_WITH_COVER, no_image]}),
        )):
            results = self._search(client, alice, "mage errant").get_json()["results"]
        # Only a volume that lists an image has one; the other would get
        # Google's "image not available" picture.
        assert [r["google_cover_id"] for r in results] == ["jdbf0QEACAAJ", None]

    def test_google_books_answers_when_open_library_has_nothing(
        self, client, alice, monkeypatch
    ):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, {"docs": []}), (GOOGLE, {"items": [GOOGLE_VOLUME]}),
        )):
            body = self._search(client, alice, "earthsea").get_json()
        assert body["source"] == "Google Books"

    def test_google_books_is_not_asked_without_a_key(self, client, alice):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, {"docs": []}), (INVENTAIRE_SEARCH, {"results": []}),
        )) as urlopen:
            body = self._search(client, alice, "earthsea").get_json()
        assert body == {"results": [], "source": None, "close_matches": False}
        assert not any(
            "googleapis" in call.args[0].full_url for call in urlopen.call_args_list
        )

    def test_a_google_hit_for_an_isbn_carries_that_isbn(self, client, alice, monkeypatch):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, {"docs": []}), (GOOGLE, {"items": [GOOGLE_VOLUME]}),
        )) as urlopen:
            body = self._search(client, alice, "0-547-77374-9").get_json()
        assert body["results"][0]["isbn"] == "0547773749"
        assert "q=isbn%3A0547773749" in urlopen.call_args_list[-1].args[0].full_url

    def test_a_typo_finds_close_matches_best_first(self, client, alice):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL_EXACT, {"docs": []}),
            (OL, {"docs": [UNRELATED_HIT, HOBBIT_HIT]}),
        )) as urlopen:
            body = self._search(client, alice, "hobit tolkein").get_json()

        assert body["source"] == "Open Library"
        assert body["close_matches"] is True
        # Hobson's Choice shares the wildcard prefix but not the words.
        assert [r["title"] for r in body["results"]] == ["The Hobbit"]
        assert body["results"][0]["cover_id"] == 14627509
        loose = urlopen.call_args_list[1].args[0].full_url
        assert "q=hob%2A+tol%2A" in loose

    def test_inventaire_is_the_last_resort(self, client, alice):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, DOWN),
            (INVENTAIRE_SEARCH, {"results": [
                {"uri": "wd:Q74287", "label": "The Hobbit"},
                {"uri": "wd:Q1", "label": "Something Else Entirely"},
            ]}),
            (INVENTAIRE_ENTITIES, [
                {"entities": {"wd:Q74287": {
                    "labels": {"en": "The Hobbit"},
                    "claims": {"wdt:P50": ["wd:Q892"], "wdt:P577": ["1937-09-21"]},
                }}},
                {"entities": {"wd:Q892": {"labels": {"en": "J. R. R. Tolkien"}}}},
            ]),
        )) as urlopen:
            response = self._search(client, alice, "hobit tolkein")

        assert response.status_code == 200
        body = response.get_json()
        assert body["source"] == "Inventaire"
        assert body["close_matches"] is True
        assert body["results"] == [{
            "title": "The Hobbit", "authors": "J. R. R. Tolkien",
            "published_year": 1937, "isbn": None, "pages": None,
            "ol_work_key": None, "cover_id": None, "google_cover_id": None, "calibre_id": None,
        }]
        # Open Library said it was down, so it was not asked a second time.
        ol_calls = [c for c in urlopen.call_args_list if OL in c.args[0].full_url]
        assert len(ol_calls) == 1

    def test_inventaire_hits_survive_without_their_details(self, client, alice):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, DOWN),
            (INVENTAIRE_SEARCH, {"results": [{"uri": "wd:Q74287", "label": "The Hobbit"}]}),
            (INVENTAIRE_ENTITIES, DOWN),
        )):
            body = self._search(client, alice, "the hobbit").get_json()
        assert body["source"] == "Inventaire"
        assert body["close_matches"] is False
        assert body["results"][0]["title"] == "The Hobbit"
        assert body["results"][0]["authors"] is None

    def test_nothing_close_is_an_empty_answer_not_an_error(self, client, alice):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL_EXACT, {"docs": []}),
            (OL, {"docs": [UNRELATED_HIT]}),
            (INVENTAIRE_SEARCH, DOWN),
        )):
            response = self._search(client, alice, "hobit tolkein")
        assert response.status_code == 200
        assert response.get_json()["results"] == []

    def test_an_isbn_is_never_matched_loosely(self, client, alice):
        with patch.object(book_http.urllib.request, "urlopen",
                          side_effect=_routed((OL, {"docs": []}))) as urlopen:
            body = self._search(client, alice, "9780547773742").get_json()
        assert body["results"] == []
        assert urlopen.call_count == 1

    def test_every_provider_down_is_a_502(self, client, alice, monkeypatch):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        with patch.object(book_http.urllib.request, "urlopen", side_effect=DOWN):
            response = self._search(client, alice, "earthsea")
        assert response.status_code == 502

    def test_a_spent_budget_stops_asking(self, client, alice):
        """The chain answers inside gunicorn's timeout however slow it gets."""
        clock = iter([0] + [book_lookup.SEARCH_BUDGET_SECONDS] * 10)
        with patch.object(book_http, "_now", side_effect=lambda: next(clock)), \
                patch.object(book_http.urllib.request, "urlopen") as urlopen:
            response = self._search(client, alice, "earthsea")
        assert response.status_code == 502
        urlopen.assert_not_called()


class TestFuzzyQuery:
    @pytest.mark.parametrize("query, loose", [
        ("hobit tolkein", "hob* tol*"),
        ("Earthsae, Le Guin", "eart* gui*"),
        ("The Lord of the Rings", "the lor* the rin*"),
        ("Dune and Messiah", "dun* mes*"),
        ("Ação", "açã*"),
    ])
    def test_long_words_become_prefixes(self, query, loose):
        assert openlibrary.fuzzy_query(query) == loose

    @pytest.mark.parametrize("query", ["9780547773742", "It", "the end of", "a b"])
    def test_nothing_to_loosen_is_none(self, query):
        assert openlibrary.fuzzy_query(query) is None

    def test_a_close_title_scores_above_the_threshold(self):
        hobbit = {"title": "The Hobbit", "authors": "J.R.R. Tolkien"}
        rings = {"title": "The Lord of the Rings", "authors": "J.R.R. Tolkien"}
        threshold = book_lookup.SEARCH_THRESHOLD
        assert book_lookup.match_score("hobit tolkein", hobbit) >= threshold
        assert book_lookup.match_score("hobit tolkein", rings) < threshold


# ─── Goodreads import ─────────────────────────────────────────────────────────

import goodreads  # noqa: E402

GOODREADS_HEADER = (
    "Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,"
    "Publisher,Binding,Number of Pages,Year Published,Original Publication Year,"
    "Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,"
    "My Review,Spoiler,Private Notes,Read Count,Owned Copies"
)


def _goodreads_row(title, author="Ursula K. Le Guin", isbn13="", pages="183",
                   year="2012", original_year="1968", date_read="", shelf="read"):
    return (
        f'1,"{title}",{author},"x",,"=""""","=""{isbn13}""",4,Pub,Paperback,'
        f"{pages},{year},{original_year},{date_read},2026/01/01,,,{shelf},,,,1,0"
    )


def _goodreads_csv(*rows):
    return "\n".join([GOODREADS_HEADER, *rows]) + "\n"


class TestGoodreadsParse:
    def test_columns_map_to_book_fields(self):
        (line, body, error), = goodreads.parse(_goodreads_csv(_goodreads_row(
            "A Wizard of Earthsea (Earthsea Cycle, #1)", isbn13="9780547773742",
            date_read="2026/03/09",
        )))
        assert (line, error) == (2, None)
        assert body == {
            "title": "A Wizard of Earthsea (Earthsea Cycle, #1)",
            "authors": "Ursula K. Le Guin",
            "published_year": 1968,
            "isbn": "9780547773742",
            "pages": 183,
            "status": "read",
            "finished_on": "2026-03-09",
        }

    def test_shelves_map_to_statuses(self):
        rows = goodreads.parse(_goodreads_csv(
            _goodreads_row("A", shelf="read"),
            _goodreads_row("B", shelf="currently-reading"),
            _goodreads_row("C", shelf="to-read"),
            _goodreads_row("D", shelf="abandoned"),
            _goodreads_row("E", shelf="favourites"),
        ))
        assert [e or b["status"] for _, b, e in rows] == [
            "read", "reading", "want", "on_hold", 'Unknown shelf "favourites"',
        ]
        # Only a read book carries a date read.
        assert "finished_on" not in rows[1][1] and "finished_on" not in rows[2][1]

    def test_odd_optional_cells_are_dropped_not_fatal(self):
        (_, body, error), = goodreads.parse(_goodreads_csv(_goodreads_row(
            "x", isbn13="12345", pages="0", year="", original_year="soon",
            date_read="last week",
        )))
        assert error is None
        assert body["isbn"] is None
        assert body["pages"] is None
        assert body["published_year"] is None
        assert body["finished_on"] is None

    def test_the_edition_year_stands_in_for_a_missing_original(self):
        (_, body, _), = goodreads.parse(_goodreads_csv(
            _goodreads_row("x", year="2012", original_year="")
        ))
        assert body["published_year"] == 2012

    def test_a_byte_order_mark_is_ignored(self):
        rows = goodreads.parse("﻿" + _goodreads_csv(_goodreads_row("x")))
        assert rows[0][1]["title"] == "x"

    def test_other_csv_is_refused(self):
        with pytest.raises(goodreads.NotAGoodreadsExport):
            goodreads.parse("name,price\nbread,3\n")


class TestGoodreadsImport:
    def _import(self, client, user, text):
        return client.post("/books/import/goodreads", headers=user[1], json={"csv": text})

    def test_books_are_shelved_with_their_status(self, client, alice):
        response = self._import(client, alice, _goodreads_csv(
            _goodreads_row("Read one", date_read="2026/03/09"),
            _goodreads_row("Reading one", shelf="currently-reading"),
            _goodreads_row("Wanted one", shelf="to-read"),
        ))

        assert response.status_code == 200
        assert response.get_json() == {"imported": 3, "skipped": [], "failed": []}
        books = {b["title"]: b for b in _listing(client, alice)}
        assert books["Read one"]["status"] == "read"
        assert books["Read one"]["finished_on"] == "2026-03-09"
        assert books["Reading one"]["status"] == "reading"
        assert books["Wanted one"]["status"] == "want"
        assert all(b["cover_id"] is None and not b["cover_checked"] for b in books.values())

    def test_the_newest_goodreads_additions_list_first(self, client, alice):
        """Goodreads lists newest first; with no dates, the shelf should too."""
        self._import(client, alice, _goodreads_csv(
            _goodreads_row("Added last"), _goodreads_row("Added first"),
        ))
        assert [b["title"] for b in _listing(client, alice)] == ["Added last", "Added first"]

    def test_importing_the_same_file_twice_adds_nothing(self, client, alice):
        text = _goodreads_csv(_goodreads_row("Once"), _goodreads_row("Twice"))
        self._import(client, alice, text)

        again = self._import(client, alice, text).get_json()
        assert again["imported"] == 0
        assert [s["title"] for s in again["skipped"]] == ["Once", "Twice"]
        assert len(_listing(client, alice)) == 2

    def test_a_book_already_shelved_by_isbn_is_skipped(self, client, alice):
        _book(client, alice, title="Earthsea, as typed", isbn="9780547773742")

        result = self._import(client, alice, _goodreads_csv(
            _goodreads_row("A Wizard of Earthsea", isbn13="9780547773742"),
        )).get_json()
        assert result["imported"] == 0
        assert result["skipped"][0]["reason"] == "Already on your shelf"

    def test_a_bad_row_is_reported_and_the_rest_go_in(self, client, alice):
        result = self._import(client, alice, _goodreads_csv(
            _goodreads_row("Good"),
            _goodreads_row("", author="Nobody"),
            _goodreads_row("Custom", shelf="favourites"),
        )).get_json()

        assert result["imported"] == 1
        assert [(f["line"], f["title"]) for f in result["failed"]] == [(3, ""), (4, "Custom")]
        assert "title" in result["failed"][0]["error"]
        assert [b["title"] for b in _listing(client, alice)] == ["Good"]

    def test_the_import_is_the_callers_alone(self, client, alice, bob):
        self._import(client, alice, _goodreads_csv(_goodreads_row("Alice's import")))
        assert _listing(client, bob) == []

    @pytest.mark.parametrize("body", [
        {}, {"csv": ""}, {"csv": 42}, {"csv": "name,price\nbread,3\n"},
    ])
    def test_a_missing_or_foreign_file_is_refused(self, client, alice, body):
        response = client.post("/books/import/goodreads", headers=alice[1], json=body)
        assert response.status_code == 400


# ─── Cover lookup ─────────────────────────────────────────────────────────────


def _answers(*payloads):
    """A urlopen stand-in answering each request with the next payload."""
    replies = iter(payloads)
    return lambda *args, **kwargs: _respond_with(next(replies))


class TestCoverFill:
    def _fill(self, client, user):
        return client.post("/books/covers/fill", headers=user[1])

    def test_an_isbn_match_sets_cover_and_work(self, client, alice):
        book = _book(client, alice, title="Earthsea", isbn="9780547773742")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_answers(
            {"docs": [{"key": "/works/OL59844W", "title": "A Wizard of Earthsea",
                       "cover_i": 8236472}]},
        )) as urlopen:
            response = self._fill(client, alice)

        assert response.get_json() == {"checked": 1, "found": 1, "remaining": 0}
        assert "isbn=9780547773742" in urlopen.call_args.args[0].full_url
        stored = next(b for b in _listing(client, alice) if b["id"] == book["id"])
        assert (stored["cover_id"], stored["ol_work_key"]) == (8236472, "OL59844W")
        assert stored["cover_checked"] is True

    def test_a_title_match_ignores_the_series_suffix(self, client, alice):
        _book(client, alice, title="Altered Carbon (Takeshi Kovacs, #1)",
              authors="Richard K. Morgan")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_answers(
            {"docs": [{"key": "/works/OL1W", "title": "Altered Carbon", "cover_i": 7}]},
        )) as urlopen:
            result = self._fill(client, alice).get_json()

        assert result["found"] == 1
        url = urlopen.call_args.args[0].full_url
        assert "title=Altered+Carbon&" in url and "author=Richard+K.+Morgan" in url

    def test_a_different_title_is_not_taken(self, client, alice):
        """Better the placeholder than another book's cover."""
        _book(client, alice, title="O Estrangeiro", authors="Albert Camus")

        near_miss = {"docs": [{"key": "/works/OL2W", "title": "L'étranger", "cover_i": 9}]}
        with patch.object(book_http.urllib.request, "urlopen",
                          side_effect=_answers(near_miss, near_miss)):
            result = self._fill(client, alice).get_json()

        assert result == {"checked": 1, "found": 0, "remaining": 0}
        stored = _listing(client, alice)[0]
        assert stored["cover_id"] is None and stored["cover_checked"] is True

    def test_free_text_finds_what_the_title_search_misses(self, client, alice):
        _book(client, alice, title="The Hobbit, or There and Back Again",
              authors="J.R.R. Tolkien")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_answers(
            {"docs": []},
            {"docs": [{"key": "/works/OL27482W", "title": "The Hobbit", "cover_i": 14627509}]},
        )) as urlopen:
            assert self._fill(client, alice).get_json()["found"] == 1

        assert "q=The+Hobbit" in urlopen.call_args.args[0].full_url
        assert _listing(client, alice)[0]["cover_id"] == 14627509

    def test_a_slow_batch_stops_starting_lookups_past_its_budget(self, client, alice):
        """A slow Open Library must not hold the worker past gunicorn's timeout."""
        from routes import books as books_routes
        for i in range(3):
            _book(client, alice, title=f"Slow {i}")

        clock = iter([0, 0, books_routes.COVER_BUDGET_SECONDS + 1] + [99] * 10)
        with patch.object(books_routes.time, "monotonic", side_effect=lambda: next(clock)), \
                patch.object(book_http.urllib.request, "urlopen",
                             side_effect=lambda *a, **k: _respond_with({"docs": []})):
            result = self._fill(client, alice).get_json()

        assert result == {"checked": 2, "found": 0, "remaining": 1}

    def test_each_book_is_asked_about_once(self, client, alice):
        _book(client, alice, title="Nowhere to be found")

        with patch.object(book_http.urllib.request, "urlopen",
                          side_effect=_answers({"docs": []}, {"docs": []})):
            self._fill(client, alice)
        with patch.object(book_http.urllib.request, "urlopen") as urlopen:
            assert self._fill(client, alice).get_json()["checked"] == 0
        urlopen.assert_not_called()

    def test_books_go_a_batch_at_a_time(self, client, alice):
        from routes import books as books_routes
        for i in range(books_routes.COVER_BATCH + 2):
            _book(client, alice, title=f"Book {i}")

        with patch.object(book_http.urllib.request, "urlopen",
                          side_effect=lambda *a, **k: _respond_with({"docs": []})):
            first = self._fill(client, alice).get_json()
            second = self._fill(client, alice).get_json()

        assert first["checked"] == books_routes.COVER_BATCH
        assert first["remaining"] == 2
        assert second == {"checked": 2, "found": 0, "remaining": 0}

    def test_a_work_already_shelved_keeps_only_the_cover(self, client, alice):
        _book(client, alice, title="Dune", ol_work_key="OL893415W", cover_id=10)
        _book(client, alice, title="Dune (another edition)")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_answers(
            {"docs": [{"key": "/works/OL893415W", "title": "Dune", "cover_i": 11}]},
        )):
            assert self._fill(client, alice).get_json()["found"] == 1

        other = next(b for b in _listing(client, alice) if b["title"].startswith("Dune ("))
        assert other["cover_id"] == 11
        assert other["ol_work_key"] is None

    def test_an_unreachable_open_library_leaves_books_unchecked(self, client, alice):
        _book(client, alice, title="x")

        with patch.object(book_http.urllib.request, "urlopen",
                          side_effect=urllib.error.URLError("down")):
            response = self._fill(client, alice)

        assert response.status_code == 502
        assert _listing(client, alice)[0]["cover_checked"] is False

    def test_only_the_callers_books_are_looked_up(self, client, alice, bob):
        _book(client, bob, title="Bob's")

        with patch.object(book_http.urllib.request, "urlopen") as urlopen:
            assert self._fill(client, alice).get_json() == {
                "checked": 0, "found": 0, "remaining": 0,
            }
        urlopen.assert_not_called()

    def test_a_close_title_by_the_same_author_is_taken(self, client, alice):
        _book(client, alice, title="The Hobit", authors="J.R.R. Tolkien")

        # The free-text search still runs, in case it has the exact title.
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_answers(
            {"docs": [HOBBIT_HIT]}, {"docs": []},
        )):
            assert self._fill(client, alice).get_json()["found"] == 1
        assert _listing(client, alice)[0]["cover_id"] == 14627509

    def test_an_exact_title_beats_a_close_one(self, client, alice):
        _book(client, alice, title="The Hobbit", authors="J.R.R. Tolkien")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_answers(
            {"docs": [
                {"key": "/works/OL2W", "title": "The Hobit",
                 "author_name": ["J.R.R. Tolkien"], "cover_i": 1},
                {**HOBBIT_HIT, "cover_i": 2},
            ]},
        )):
            self._fill(client, alice)
        assert _listing(client, alice)[0]["cover_id"] == 2

    def test_a_close_title_by_someone_else_is_not_taken(self, client, alice):
        _book(client, alice, title="The Hobit", authors="Someone Else")

        other = {"docs": [HOBBIT_HIT]}
        with patch.object(book_http.urllib.request, "urlopen",
                          side_effect=_answers(other, other)):
            assert self._fill(client, alice).get_json()["found"] == 0

    def test_google_books_supplies_an_isbn_open_library_has_a_cover_for(
        self, client, alice, monkeypatch
    ):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        _book(client, alice, title="A Wizard of Earthsea", authors="Ursula K. Le Guin")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_answers(
            {"docs": []},
            {"docs": []},
            {"items": [GOOGLE_VOLUME]},
            {"docs": [{"key": "/works/OL59844W", "title": "A Wizard of Earthsea",
                       "cover_i": 8236472}]},
        )) as urlopen:
            assert self._fill(client, alice).get_json()["found"] == 1

        assert "isbn=9780547773742" in urlopen.call_args.args[0].full_url
        stored = _listing(client, alice)[0]
        assert (stored["cover_id"], stored["ol_work_key"]) == (8236472, "OL59844W")

    def test_google_books_own_cover_when_open_library_has_none(
        self, client, alice, monkeypatch
    ):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        _book(client, alice, title="Mage Errant", authors="John Bierce")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, {"docs": []}), (GOOGLE, {"items": [GOOGLE_VOLUME_WITH_COVER]}),
        )):
            assert self._fill(client, alice).get_json() == {
                "checked": 1, "found": 1, "remaining": 0,
            }
        stored = _listing(client, alice)[0]
        assert stored["cover_id"] is None
        assert stored["google_cover_id"] == "jdbf0QEACAAJ"
        assert stored["cover_checked"] is True

    def test_open_library_by_googles_isbn_beats_googles_image(
        self, client, alice, monkeypatch
    ):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        _book(client, alice, title="A Wizard of Earthsea", authors="Ursula K. Le Guin")
        volume = {"id": "earthsea0001", "volumeInfo": {
            **GOOGLE_VOLUME["volumeInfo"], "imageLinks": {"thumbnail": "x"},
        }}

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_answers(
            {"docs": []},
            {"docs": []},
            {"items": [volume]},
            {"docs": [{"key": "/works/OL59844W", "title": "A Wizard of Earthsea",
                       "cover_i": 8236472}]},
        )):
            self._fill(client, alice)
        stored = _listing(client, alice)[0]
        assert (stored["cover_id"], stored["google_cover_id"]) == (8236472, None)

    def test_a_google_volume_with_another_title_lends_no_cover(
        self, client, alice, monkeypatch
    ):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        _book(client, alice, title="Against the Gods", authors="Mars Gravity")
        other = {**GOOGLE_VOLUME_WITH_COVER,
                 "volumeInfo": {**GOOGLE_VOLUME_WITH_COVER["volumeInfo"],
                                "title": "Twelve Against the Gods"}}

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, {"docs": []}), (GOOGLE, {"items": [other]}),
        )):
            assert self._fill(client, alice).get_json()["found"] == 0
        assert _listing(client, alice)[0]["google_cover_id"] is None

    def test_a_book_with_a_google_cover_is_not_looked_up_again(self, client, alice):
        _book(client, alice, title="Mage Errant", google_cover_id="jdbf0QEACAAJ")

        with patch.object(book_http.urllib.request, "urlopen") as urlopen:
            assert self._fill(client, alice).get_json()["checked"] == 0
        urlopen.assert_not_called()

    def test_a_failing_google_books_still_marks_the_book_checked(
        self, client, alice, monkeypatch
    ):
        monkeypatch.setenv("GOOGLE_BOOKS_API_KEY", "server-key")
        _book(client, alice, title="Nowhere to be found")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, {"docs": []}), (GOOGLE, DOWN),
        )):
            assert self._fill(client, alice).get_json()["checked"] == 1
        assert _listing(client, alice)[0]["cover_checked"] is True


# ─── Stored covers ────────────────────────────────────────────────────────────


def _jpeg(fill=b"\x01", size=64):
    """Enough of a JPEG for Flask's check: its magic, then anything."""
    return b"\xff\xd8\xff" + fill * size


def _key(book):
    """The book's cover as the page names it (lib/cover-url.ts coverKey)."""
    if book["cover_id"] is not None:
        return str(book["cover_id"])
    return f"g-{book['google_cover_id']}" if book["google_cover_id"] else None


EARTHSEA_KEY = str(EARTHSEA["cover_id"])
MAGE_ERRANT = {"title": "Mage Errant", "google_cover_id": "jdbf0QEACAAJ"}


def _store(client, user, book, size="M", image=None, cover=None):
    return client.put(
        f"/books/{book['id']}/cover/{size}",
        query_string={"cover": cover if cover is not None else _key(book)},
        headers={**user[1], "Content-Type": "image/jpeg"},
        data=image if image is not None else _jpeg(),
    )


def _upload(client, user, book, image=None):
    return client.put(
        f"/books/{book['id']}/cover/upload",
        headers={**user[1], "Content-Type": "image/jpeg"},
        data=image if image is not None else _jpeg(),
    )


def _cover_rows(book_id):
    with get_cursor() as cursor:
        cursor.execute(
            "SELECT size, cover_key FROM book_covers WHERE book_id = %s ORDER BY size",
            (book_id,),
        )
        return [(r["size"], r["cover_key"]) for r in cursor.fetchall()]


class TestCovers:
    """Open Library's images, kept by the Next.js cover route through Flask."""

    def test_a_stored_cover_is_served_back(self, client, alice):
        book = _book(client, alice, **EARTHSEA)

        assert _store(client, alice, book, "L", _jpeg(b"\x07")).status_code == 204
        response = client.get(f"/books/{book['id']}/cover/L", headers=alice[1])
        assert response.status_code == 200
        assert response.mimetype == "image/jpeg"
        assert response.data == _jpeg(b"\x07")

    def test_each_size_is_its_own_image(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        _store(client, alice, book, "S", _jpeg(b"\x01"))
        _store(client, alice, book, "M", _jpeg(b"\x02"))

        assert client.get(f"/books/{book['id']}/cover/S", headers=alice[1]).data == _jpeg(b"\x01")
        assert client.get(f"/books/{book['id']}/cover/M", headers=alice[1]).data == _jpeg(b"\x02")
        assert client.get(f"/books/{book['id']}/cover/L", headers=alice[1]).status_code == 404

    def test_storing_again_replaces_the_image(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        _store(client, alice, book, "M", _jpeg(b"\x01"))
        assert _store(client, alice, book, "M", _jpeg(b"\x02")).status_code == 204
        assert client.get(f"/books/{book['id']}/cover/M", headers=alice[1]).data == _jpeg(b"\x02")

    def test_nothing_stored_is_a_404(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        assert client.get(f"/books/{book['id']}/cover/M", headers=alice[1]).status_code == 404

    @pytest.mark.parametrize("size", ["X", "U", "m"])
    def test_an_unknown_size_is_refused(self, client, alice, size):
        book = _book(client, alice, **EARTHSEA)
        assert client.get(f"/books/{book['id']}/cover/{size}", headers=alice[1]).status_code == 404
        assert _store(client, alice, book, size).status_code == 400

    @pytest.mark.parametrize("image", [
        b"",
        b"\x89PNG\r\n\x1a\n" + b"\x00" * 64,
        b"<html>not an image</html>",
        b"\xff\xd8\xff" + b"\x00" * (5 * 1024 * 1024),
    ], ids=["empty", "png", "html", "over 5 MB"])
    def test_what_is_not_a_jpeg_within_5_mb_is_refused(self, client, alice, image):
        book = _book(client, alice, **EARTHSEA)
        assert _store(client, alice, book, "M", image).status_code == 400
        assert _cover_rows(book["id"]) == []

    @pytest.mark.parametrize("cover", ["", "abc", "0", "4294967296", "g-", "g-has.dot"])
    def test_a_bad_cover_key_is_refused(self, client, alice, cover):
        book = _book(client, alice, **EARTHSEA)
        response = client.put(
            f"/books/{book['id']}/cover/M?cover={cover}",
            headers={**alice[1], "Content-Type": "image/jpeg"},
            data=_jpeg(),
        )
        assert response.status_code == 400

    def test_an_image_of_another_cover_is_refused(self, client, alice):
        """A fetch for a cover the book has since dropped must not land on it."""
        book = _book(client, alice, **EARTHSEA)
        assert _store(client, alice, book, "M", cover="111").status_code == 409
        assert _cover_rows(book["id"]) == []

    def test_a_book_without_a_cover_id_keeps_nothing(self, client, alice):
        book = _book(client, alice, title="Typed in")
        assert _store(client, alice, book, "M", cover="8236472").status_code == 409

    def test_changing_the_cover_drops_the_old_images(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        _store(client, alice, book, "S")
        _store(client, alice, book, "M")

        client.patch(f"/books/{book['id']}", headers=alice[1], json={"cover_id": 999})
        assert _cover_rows(book["id"]) == []
        assert client.get(f"/books/{book['id']}/cover/M", headers=alice[1]).status_code == 404

    def test_editing_anything_else_keeps_them(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        _store(client, alice, book, "M")

        # The edit form sends every field back, the unchanged cover id included.
        client.patch(
            f"/books/{book['id']}", headers=alice[1],
            json={"title": "Earthsea", "cover_id": EARTHSEA["cover_id"]},
        )
        assert _cover_rows(book["id"]) == [("M", EARTHSEA_KEY)]

    def test_another_users_book_is_a_404_both_ways(self, client, alice, bob):
        book = _book(client, alice, **EARTHSEA)
        _store(client, alice, book, "M")

        assert client.get(f"/books/{book['id']}/cover/M", headers=bob[1]).status_code == 404
        assert _store(client, bob, book, "M", _jpeg(b"\x09")).status_code == 404
        assert client.get(f"/books/{book['id']}/cover/M", headers=alice[1]).data == _jpeg()

    def test_two_users_with_the_same_book_each_keep_their_own(self, client, alice, bob):
        mine = _book(client, alice, **EARTHSEA)
        theirs = _book(client, bob, **EARTHSEA)
        _store(client, alice, mine, "M", _jpeg(b"\x01"))

        assert client.get(f"/books/{theirs['id']}/cover/M", headers=bob[1]).status_code == 404
        _store(client, bob, theirs, "M", _jpeg(b"\x02"))
        assert client.get(f"/books/{mine['id']}/cover/M", headers=alice[1]).data == _jpeg(b"\x01")

    def test_deleting_the_book_deletes_its_images(self, client, alice):
        """migration 015's cascade."""
        book = _book(client, alice, **EARTHSEA)
        _store(client, alice, book, "M")
        _upload(client, alice, book)
        assert len(_cover_rows(book["id"])) == 2

        assert client.delete(f"/books/{book['id']}", headers=alice[1]).status_code == 200
        assert _cover_rows(book["id"]) == []

    def test_a_url_naming_an_old_cover_is_not_given_the_new_one(self, client, alice):
        """The Next.js route caches each URL forever, so it names the cover it
        wants; Flask serves only that one."""
        book = _book(client, alice, **EARTHSEA)
        _store(client, alice, book, "M")

        url = f"/books/{book['id']}/cover/M"
        assert client.get(url, headers=alice[1], query_string={"cover": EARTHSEA_KEY}).status_code == 200
        assert client.get(url, headers=alice[1], query_string={"cover": "111"}).status_code == 404

    def test_a_google_books_cover_is_kept_under_its_key(self, client, alice):
        book = _book(client, alice, **MAGE_ERRANT)

        assert _store(client, alice, book, "M", _jpeg(b"\x05")).status_code == 204
        assert _cover_rows(book["id"]) == [("M", "g-jdbf0QEACAAJ")]
        assert client.get(f"/books/{book['id']}/cover/M", headers=alice[1]).data == _jpeg(b"\x05")

    def test_a_google_book_refuses_an_open_library_image(self, client, alice):
        book = _book(client, alice, **MAGE_ERRANT)
        assert _store(client, alice, book, "M", cover="8236472").status_code == 409

    def test_open_library_winning_over_google_drops_googles_images(self, client, alice):
        """An Open Library cover found later takes over; Google's image is stale."""
        book = _book(client, alice, **MAGE_ERRANT)
        _store(client, alice, book, "M")

        client.patch(f"/books/{book['id']}", headers=alice[1], json={"cover_id": 8236472})
        assert _cover_rows(book["id"]) == []
        assert client.get(f"/books/{book['id']}/cover/M", headers=alice[1]).status_code == 404

    def test_a_google_id_beside_an_open_library_cover_changes_nothing(self, client, alice):
        """Open Library's cover wins, so the shown cover, and its images, stay."""
        book = _book(client, alice, **EARTHSEA)
        _store(client, alice, book, "M")

        client.patch(f"/books/{book['id']}", headers=alice[1], json={"google_cover_id": "jdbf0QEACAAJ"})
        assert _cover_rows(book["id"]) == [("M", EARTHSEA_KEY)]

    def test_a_cover_needs_a_token(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        assert client.get(f"/books/{book['id']}/cover/M").status_code == 401
        assert client.get(f"/books/{book['id']}/cover/upload").status_code == 401


class TestUploadedCovers:
    """A cover of the user's own, shown instead of Open Library's."""

    def test_a_book_starts_with_none(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        assert book["cover_upload"] is None
        assert client.get(f"/books/{book['id']}/cover/upload", headers=alice[1]).status_code == 404

    def test_each_upload_is_a_new_version_and_is_served_back(self, client, alice):
        book = _book(client, alice, **EARTHSEA)

        first = _upload(client, alice, book, _jpeg(b"\x01"))
        assert first.status_code == 200
        assert first.get_json()["book"]["cover_upload"] == 1

        second = _upload(client, alice, book, _jpeg(b"\x02"))
        assert second.get_json()["book"]["cover_upload"] == 2
        assert _listing(client, alice)[0]["cover_upload"] == 2

        response = client.get(f"/books/{book['id']}/cover/upload", headers=alice[1])
        assert response.status_code == 200
        assert response.mimetype == "image/jpeg"
        assert response.data == _jpeg(b"\x02")

    def test_a_book_typed_in_by_hand_can_have_one(self, client, alice):
        book = _book(client, alice, title="Typed in")
        assert _upload(client, alice, book).status_code == 200
        assert _cover_rows(book["id"]) == [("U", None)]

    def test_removing_it_goes_back_to_none(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        _upload(client, alice, book)

        response = client.delete(f"/books/{book['id']}/cover/upload", headers=alice[1])
        assert response.status_code == 200
        assert response.get_json()["book"]["cover_upload"] is None
        assert _cover_rows(book["id"]) == []
        assert client.get(f"/books/{book['id']}/cover/upload", headers=alice[1]).status_code == 404

    def test_removing_keeps_open_librarys_images(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        _store(client, alice, book, "M")
        _upload(client, alice, book)

        client.delete(f"/books/{book['id']}/cover/upload", headers=alice[1])
        assert _cover_rows(book["id"]) == [("M", EARTHSEA_KEY)]

    def test_changing_the_open_library_cover_keeps_the_upload(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        _upload(client, alice, book)

        client.patch(f"/books/{book['id']}", headers=alice[1], json={"cover_id": 999})
        assert client.get(f"/books/{book['id']}/cover/upload", headers=alice[1]).status_code == 200

    @pytest.mark.parametrize("image", [
        b"",
        b"\x89PNG\r\n\x1a\n" + b"\x00" * 64,
        b"\xff\xd8\xff" + b"\x00" * (2 * 1024 * 1024),
    ], ids=["empty", "png", "over 2 MB"])
    def test_what_is_not_a_jpeg_within_2_mb_is_refused(self, client, alice, image):
        book = _book(client, alice, **EARTHSEA)
        assert _upload(client, alice, book, image).status_code == 400
        assert _listing(client, alice)[0]["cover_upload"] is None

    def test_another_users_book_is_a_404(self, client, alice, bob):
        book = _book(client, alice, **EARTHSEA)
        _upload(client, alice, book, _jpeg(b"\x01"))

        assert _upload(client, bob, book, _jpeg(b"\x09")).status_code == 404
        assert client.get(f"/books/{book['id']}/cover/upload", headers=bob[1]).status_code == 404
        assert client.delete(f"/books/{book['id']}/cover/upload", headers=bob[1]).status_code == 404
        assert client.get(
            f"/books/{book['id']}/cover/upload", headers=alice[1]
        ).data == _jpeg(b"\x01")
        assert _listing(client, alice)[0]["cover_upload"] == 1


# ─── Calibre ──────────────────────────────────────────────────────────────────


CALIBRE_URL = "http://calibre.test:8081"
CALIBRE_SEARCH = "calibre.test:8081/ajax/search"
CALIBRE_BOOKS = "calibre.test:8081/ajax/books"

BLACKFLAME_META = {
    "title": "Blackflame",
    "authors": ["Will Wight"],
    "pubdate": "2018-05-31T04:00:00+00:00",
    "identifiers": {"isbn": "978-1-7321-1203-7", "google": "o9hJ0AEACAAJ"},
    "series": "Cradle Series",
    "series_index": 3.0,
    "pages": 0,
}
EARTHSEA_META = {
    "title": "A Wizard of Earthsea",
    "authors": ["Ursula K. Le Guin"],
    # Calibre's way of saying it does not know.
    "pubdate": "0101-01-01T00:00:00+00:00",
    "identifiers": {"openlibrary": "OL59844W"},
    "series": None,
    "pages": 183,
}


@pytest.fixture
def with_calibre(monkeypatch):
    monkeypatch.setenv("CALIBRE_URL", f"{CALIBRE_URL}/")
    monkeypatch.setenv("CALIBRE_LIBRARY", "Biblioteca")


def _calibre_found(*books):
    """The two answers a Calibre search gives: ids, then their metadata."""
    ids = [book_id for book_id, _ in books]
    return (
        (CALIBRE_SEARCH, [{"book_ids": ids}]),
        (CALIBRE_BOOKS, [{str(book_id): meta for book_id, meta in books}]),
    )


class TestCalibreSearch:
    def _search(self, client, user, q):
        return client.get("/books/search", query_string={"q": q}, headers=user[1])

    def test_the_library_answers_first_and_open_library_is_not_asked(
        self, client, alice, with_calibre
    ):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            *_calibre_found((146, BLACKFLAME_META)),
        )) as urlopen:
            response = self._search(client, alice, "blackflame wight")

        body = response.get_json()
        assert response.status_code == 200
        assert body["source"] == "Calibre" and body["close_matches"] is False
        assert body["results"] == [{
            # The series joins the title the way the shelf reads it.
            "title": "Blackflame (Cradle, #3)",
            "authors": "Will Wight",
            "published_year": 2018,
            "isbn": "9781732112037",
            # Calibre's 0 means unknown.
            "pages": None,
            "ol_work_key": None,
            "cover_id": None,
            "google_cover_id": None,
            "calibre_id": 146,
        }]
        query = urlopen.call_args_list[0].args[0].full_url
        assert query.startswith(f"{CALIBRE_URL}/ajax/search/Biblioteca?")
        # Every word must be in the title, an author or the series.
        assert "query=%28title%3A%22blackflame%22+or+authors%3A%22blackflame%22" in query
        assert "+and+%28title%3A%22wight%22" in query

    def test_an_unknown_date_is_no_year_and_an_open_library_key_is_kept(
        self, client, alice, with_calibre
    ):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            *_calibre_found((9, EARTHSEA_META)),
        )):
            hit = self._search(client, alice, "earthsea").get_json()["results"][0]
        assert hit["title"] == "A Wizard of Earthsea"
        assert hit["published_year"] is None
        assert (hit["pages"], hit["ol_work_key"], hit["calibre_id"]) == (183, "OL59844W", 9)

    def test_an_isbn_is_looked_up_by_identifier(self, client, alice, with_calibre):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            *_calibre_found((146, BLACKFLAME_META)),
        )) as urlopen:
            self._search(client, alice, "978-1-7321-1203-7")
        assert "query=identifiers%3Aisbn%3A9781732112037" in urlopen.call_args_list[0].args[0].full_url

    def test_nothing_in_the_library_moves_on_to_open_library(self, client, alice, with_calibre):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (CALIBRE_SEARCH, {"book_ids": []}),
            (OL, {"docs": [HOBBIT_HIT]}),
        )):
            body = self._search(client, alice, "the hobbit").get_json()
        assert body["source"] == "Open Library"
        assert body["results"][0]["cover_id"] == 14627509

    def test_an_unreachable_library_is_skipped(self, client, alice, with_calibre):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (CALIBRE_SEARCH, DOWN),
            (OL, {"docs": [HOBBIT_HIT]}),
        )):
            response = self._search(client, alice, "the hobbit")
        assert response.status_code == 200
        assert response.get_json()["source"] == "Open Library"

    def test_close_matches_ask_the_library_first(self, client, alice, with_calibre):
        hobbit = {"title": "The Hobbit", "authors": ["J.R.R. Tolkien"], "series": None}
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (CALIBRE_SEARCH, [{"book_ids": []}, {"book_ids": [3, 4]}]),
            (CALIBRE_BOOKS, {"3": hobbit, "4": {"title": "Holes", "authors": ["Louis Sachar"]}}),
            (OL, {"docs": []}),
            ("openlibrary.org/search.json", {"docs": []}),
        )) as urlopen:
            body = self._search(client, alice, "hobit tolkein").get_json()

        assert body["source"] == "Calibre" and body["close_matches"] is True
        assert [r["title"] for r in body["results"]] == ["The Hobbit"]
        fuzzy = [c.args[0].full_url for c in urlopen.call_args_list if CALIBRE_SEARCH in c.args[0].full_url][1]
        # Each word cut to a prefix, any of them enough.
        assert "%22hobi%22" in fuzzy and "%22tolk%22" in fuzzy and "+or+" in fuzzy

    def test_the_library_is_not_asked_without_a_url(self, client, alice):
        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (OL, {"docs": [HOBBIT_HIT]}),
        )) as urlopen:
            self._search(client, alice, "the hobbit")
        assert not any("calibre" in c.args[0].full_url for c in urlopen.call_args_list)


class TestCalibreBooks:
    def test_a_book_from_the_library_keeps_its_calibre_id(self, client, alice):
        book = _book(client, alice, title="Blackflame (Cradle, #3)", calibre_id=146)
        assert book["calibre_id"] == 146
        assert _listing(client, alice)[0]["calibre_id"] == 146

    @pytest.mark.parametrize("value", [0, -1, "146", 4294967296, True])
    def test_a_bad_calibre_id_is_refused(self, client, alice, value):
        response = _create(client, alice, title="x", calibre_id=value)
        assert response.status_code == 400
        assert "calibre_id" in response.get_json()["error"]

    def test_its_cover_is_stored_under_c_and_its_id_and_wins(self, client, alice):
        book = _book(client, alice, **{**EARTHSEA, "calibre_id": 146})

        assert _store(client, alice, book, "M", cover=EARTHSEA_KEY).status_code == 409
        assert _store(client, alice, book, "M", _jpeg(b"\x04"), cover="c-146").status_code == 204
        assert _cover_rows(book["id"]) == [("M", "c-146")]
        assert client.get(f"/books/{book['id']}/cover/M", headers=alice[1]).data == _jpeg(b"\x04")

    def test_matching_a_book_to_the_library_drops_its_old_images(self, client, alice):
        book = _book(client, alice, **EARTHSEA)
        _store(client, alice, book, "M")

        client.patch(f"/books/{book['id']}", headers=alice[1], json={"calibre_id": 146})
        assert _cover_rows(book["id"]) == []


class TestCalibreCoverFill:
    def _fill(self, client, user):
        return client.post("/books/covers/fill", headers=user[1])

    def test_a_book_in_the_library_takes_its_cover_from_there(self, client, alice, with_calibre):
        _book(client, alice, title="Blackflame (Cradle, #3)", authors="Will Wight")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            *_calibre_found((146, BLACKFLAME_META)),
        )) as urlopen:
            body = self._fill(client, alice).get_json()

        assert (body["checked"], body["found"]) == (1, 1)
        stored = _listing(client, alice)[0]
        assert (stored["calibre_id"], stored["cover_id"], stored["cover_checked"]) == (146, None, True)
        query = urlopen.call_args_list[0].args[0].full_url
        assert "title%3A%22Blackflame%22+and+authors%3A%22Will+Wight%22" in query

    def test_an_isbn_in_the_library_is_the_book_whatever_its_title(
        self, client, alice, with_calibre
    ):
        _book(client, alice, title="Cradle 3", isbn="9781732112037")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (CALIBRE_SEARCH, [{"book_ids": [146]}, {"book_ids": []}]),
            (CALIBRE_BOOKS, {"146": BLACKFLAME_META}),
        )):
            self._fill(client, alice)
        assert _listing(client, alice)[0]["calibre_id"] == 146

    def test_another_title_in_the_library_is_not_taken(self, client, alice, with_calibre):
        _book(client, alice, title="Dune", authors="Frank Herbert")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            *_calibre_found((7, {"title": "Dune Messiah", "authors": ["Frank Herbert"]})),
            (OL, {"docs": []}),
        )):
            self._fill(client, alice)
        stored = _listing(client, alice)[0]
        assert stored["calibre_id"] is None and stored["cover_checked"] is True

    def test_a_series_prefix_finds_the_book_not_its_sibling(self, client, alice, with_calibre):
        _book(client, alice, title="Mistborn: The Final Empire (Mistborn, #1)",
              authors="Brandon Sanderson")
        sanderson = ["Brandon Sanderson"]

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            # By the whole title, then "Mistborn", then "The Final Empire".
            (CALIBRE_SEARCH, [{"book_ids": [155]}, {"book_ids": [155]}, {"book_ids": [142]}]),
            (CALIBRE_BOOKS, [
                {"155": {"title": "Mistborn: Secret History", "authors": sanderson}},
                {"155": {"title": "Mistborn: Secret History", "authors": sanderson}},
                {"142": {"title": "The Final Empire", "authors": sanderson}},
            ]),
        )) as urlopen:
            self._fill(client, alice)

        assert _listing(client, alice)[0]["calibre_id"] == 142
        searched = [c.args[0].full_url for c in urlopen.call_args_list
                    if CALIBRE_SEARCH in c.args[0].full_url]
        assert "title%3A%22The+Final+Empire%22" in searched[2]

    def test_an_unreachable_library_falls_back_to_open_library(self, client, alice, with_calibre):
        _book(client, alice, title="The Hobbit", authors="J.R.R. Tolkien")

        with patch.object(book_http.urllib.request, "urlopen", side_effect=_routed(
            (CALIBRE_SEARCH, DOWN),
            (OL, {"docs": [HOBBIT_HIT]}),
        )):
            self._fill(client, alice)
        stored = _listing(client, alice)[0]
        assert (stored["calibre_id"], stored["cover_id"]) == (None, 14627509)

    def test_a_book_with_an_uploaded_cover_needs_no_lookup(self, client, alice, with_calibre):
        book = _book(client, alice, title="Typed in")
        _upload(client, alice, book)

        with patch.object(book_http.urllib.request, "urlopen") as urlopen:
            body = self._fill(client, alice).get_json()
        assert (body["checked"], body["remaining"]) == (0, 0)
        urlopen.assert_not_called()
