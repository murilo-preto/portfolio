-- The book's id in the user's own Calibre library (calibre.py), for a book
-- added from it or matched to it by the cover fill. Its cover is the user's
-- own edition's, so it wins over Open Library's and Google's: the page names it
-- "c-<id>" (lib/cover-url.ts coverKey) and the Next.js cover route fetches it
-- from the Calibre content server once, into book_covers (017).
ALTER TABLE books ADD COLUMN calibre_id INT UNSIGNED NULL AFTER google_cover_id;
