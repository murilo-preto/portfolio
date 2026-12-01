"""
Bookshelf tests (routes/books.py, openlibrary.py)
=================================================

The bookshelf keeps metadata about the books a user has read, is reading or
wants to read. These run against the real database and cover validation, the
status and date rules, the duplicate-work refusal, that one user can never see,
change or remove another's books, and that deleting a user takes their books
with them.

The Open Library search is covered with `urlopen` patched, so no test ever
reaches the network.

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

    def test_a_title_alone_is_enough_and_defaults_to_read(self, client, alice):
        book = _book(client, alice, title="  Typed by hand  ")

        assert book["title"] == "Typed by hand"
        assert book["status"] == "read"
        for key in ("authors", "published_year", "isbn", "pages", "ol_work_key",
                    "cover_id", "started_on", "finished_on"):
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

    def test_the_listing_orders_reading_then_read_newest_first_then_wanted(
        self, client, alice
    ):
        _book(client, alice, title="Wanted", status="want")
        _book(client, alice, title="Old read", finished_on="2025-01-01")
        _book(client, alice, title="Reading", status="reading")
        _book(client, alice, title="New read", finished_on="2026-01-01")

        titles = [b["title"] for b in _listing(client, alice)]
        assert titles == ["Reading", "New read", "Old read", "Wanted"]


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
            openlibrary.urllib.request, "urlopen",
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
        }
        assert bare["title"] == "Bare"
        assert bare["ol_work_key"] is None and bare["cover_id"] is None

        request = urlopen.call_args.args[0]
        assert request.full_url.startswith("https://openlibrary.org/search.json?")
        assert "q=earthsea" in request.full_url
        assert urlopen.call_args.kwargs["timeout"] == openlibrary.TIMEOUT_SECONDS

    def test_an_isbn_search_carries_that_isbn_onto_its_results(self, client, alice):
        with patch.object(
            openlibrary.urllib.request, "urlopen",
            return_value=_respond_with({"docs": [EARTHSEA_HIT]}),
        ):
            response = client.get(
                "/books/search", query_string={"q": "978-0-547-77374-2"}, headers=alice[1]
            )

        assert response.get_json()["results"][0]["isbn"] == "9780547773742"

    def test_the_request_carries_nothing_about_the_user(self, client, alice):
        with patch.object(
            openlibrary.urllib.request, "urlopen", return_value=_respond_with({"docs": []})
        ) as urlopen:
            client.get("/books/search?q=dune", headers=alice[1])

        request = urlopen.call_args.args[0]
        assert alice[0] not in request.full_url
        assert request.get_header("User-agent") == openlibrary.USER_AGENT
        assert request.get_header("Authorization") is None

    def test_a_search_hit_can_be_shelved_as_is(self, client, alice):
        with patch.object(
            openlibrary.urllib.request, "urlopen",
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
        with patch.object(openlibrary.urllib.request, "urlopen") as urlopen:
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
        with patch.object(openlibrary.urllib.request, "urlopen", side_effect=failure):
            response = client.get("/books/search?q=dune", headers=alice[1])
        assert response.status_code == 502
        assert response.get_json() == {"error": "Book search is unavailable"}

    @pytest.mark.parametrize("payload", [["not", "an", "object"], {"no_docs": True}])
    def test_an_unexpected_answer_is_a_502(self, client, alice, payload):
        with patch.object(
            openlibrary.urllib.request, "urlopen", return_value=_respond_with(payload)
        ):
            response = client.get("/books/search?q=dune", headers=alice[1])
        assert response.status_code == 502

    def test_a_non_json_answer_is_a_502(self, client, alice):
        with patch.object(
            openlibrary.urllib.request, "urlopen",
            return_value=_Response(b"<html>Bad gateway</html>"),
        ):
            response = client.get("/books/search?q=dune", headers=alice[1])
        assert response.status_code == 502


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
        ))
        assert [e or b["status"] for _, b, e in rows] == [
            "read", "reading", "want", 'Unknown shelf "abandoned"',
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
            _goodreads_row("Custom", shelf="did-not-finish"),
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

        with patch.object(openlibrary.urllib.request, "urlopen", side_effect=_answers(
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

        with patch.object(openlibrary.urllib.request, "urlopen", side_effect=_answers(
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
        with patch.object(openlibrary.urllib.request, "urlopen",
                          side_effect=_answers(near_miss, near_miss)):
            result = self._fill(client, alice).get_json()

        assert result == {"checked": 1, "found": 0, "remaining": 0}
        stored = _listing(client, alice)[0]
        assert stored["cover_id"] is None and stored["cover_checked"] is True

    def test_free_text_finds_what_the_title_search_misses(self, client, alice):
        _book(client, alice, title="The Hobbit, or There and Back Again",
              authors="J.R.R. Tolkien")

        with patch.object(openlibrary.urllib.request, "urlopen", side_effect=_answers(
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
                patch.object(openlibrary.urllib.request, "urlopen",
                             side_effect=lambda *a, **k: _respond_with({"docs": []})):
            result = self._fill(client, alice).get_json()

        assert result == {"checked": 2, "found": 0, "remaining": 1}

    def test_each_book_is_asked_about_once(self, client, alice):
        _book(client, alice, title="Nowhere to be found")

        with patch.object(openlibrary.urllib.request, "urlopen",
                          side_effect=_answers({"docs": []}, {"docs": []})):
            self._fill(client, alice)
        with patch.object(openlibrary.urllib.request, "urlopen") as urlopen:
            assert self._fill(client, alice).get_json()["checked"] == 0
        urlopen.assert_not_called()

    def test_books_go_a_batch_at_a_time(self, client, alice):
        from routes import books as books_routes
        for i in range(books_routes.COVER_BATCH + 2):
            _book(client, alice, title=f"Book {i}")

        with patch.object(openlibrary.urllib.request, "urlopen",
                          side_effect=lambda *a, **k: _respond_with({"docs": []})):
            first = self._fill(client, alice).get_json()
            second = self._fill(client, alice).get_json()

        assert first["checked"] == books_routes.COVER_BATCH
        assert first["remaining"] == 2
        assert second == {"checked": 2, "found": 0, "remaining": 0}

    def test_a_work_already_shelved_keeps_only_the_cover(self, client, alice):
        _book(client, alice, title="Dune", ol_work_key="OL893415W", cover_id=10)
        _book(client, alice, title="Dune (another edition)")

        with patch.object(openlibrary.urllib.request, "urlopen", side_effect=_answers(
            {"docs": [{"key": "/works/OL893415W", "title": "Dune", "cover_i": 11}]},
        )):
            assert self._fill(client, alice).get_json()["found"] == 1

        other = next(b for b in _listing(client, alice) if b["title"].startswith("Dune ("))
        assert other["cover_id"] == 11
        assert other["ol_work_key"] is None

    def test_an_unreachable_open_library_leaves_books_unchecked(self, client, alice):
        _book(client, alice, title="x")

        with patch.object(openlibrary.urllib.request, "urlopen",
                          side_effect=urllib.error.URLError("down")):
            response = self._fill(client, alice)

        assert response.status_code == 502
        assert _listing(client, alice)[0]["cover_checked"] is False

    def test_only_the_callers_books_are_looked_up(self, client, alice, bob):
        _book(client, bob, title="Bob's")

        with patch.object(openlibrary.urllib.request, "urlopen") as urlopen:
            assert self._fill(client, alice).get_json() == {
                "checked": 0, "found": 0, "remaining": 0,
            }
        urlopen.assert_not_called()
