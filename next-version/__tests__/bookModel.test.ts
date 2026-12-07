/**
 * What the bookshelf sends when a book changes shelf, and what a form sends
 * (components/books/model.ts). Flask enforces the date rules; these check the
 * page doesn't send a body Flask would refuse.
 */
import { describe, expect, it } from "vitest";
import { bodyFromForm, formFromBook, statusChangeBody } from "@/components/books/model";
import type { Book } from "@/lib/types";

function book(fields: Partial<Book> = {}): Book {
  return {
    id: 1,
    title: "Book",
    authors: null,
    published_year: null,
    isbn: null,
    pages: null,
    ol_work_key: null,
    cover_id: null,
    google_cover_id: null,
    calibre_id: null,
    cover_checked: false,
    cover_upload: null,
    status: "read",
    started_on: "2025-03-01",
    finished_on: "2025-04-01",
    ...fields,
  };
}

describe("statusChangeBody", () => {
  it("puts a book on hold keeping its start and dropping its finish", () => {
    expect(statusChangeBody(book(), "on_hold")).toEqual({
      status: "on_hold",
      finished_on: null,
    });
  });

  it("resumes a book on hold from the month it was started", () => {
    const held = book({ status: "on_hold", finished_on: null });
    expect(statusChangeBody(held, "reading")).toEqual({
      status: "reading",
      started_on: "2025-03-01",
      finished_on: null,
    });
  });

  it("clears both dates for the wish list", () => {
    expect(statusChangeBody(book(), "want")).toEqual({
      status: "want",
      started_on: null,
      finished_on: null,
    });
  });
});

describe("bodyFromForm", () => {
  it("sends a book on hold with its start and no finish", () => {
    const form = { ...formFromBook(book()), status: "on_hold" as const };
    const body = bodyFromForm(form);
    expect(body.started_on).toBe("2025-03-01");
    expect(body.finished_on).toBeNull();
  });
});
