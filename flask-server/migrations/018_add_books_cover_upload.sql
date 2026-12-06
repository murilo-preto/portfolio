-- Which uploaded cover a book shows, as a version number: NULL when it has
-- none, bumped by every upload. The page puts it in the image's URL, so a new
-- upload is a new URL and the browser may cache each one forever. The image
-- itself is the book's 'U' row in book_covers (migration 017).
ALTER TABLE books ADD COLUMN cover_upload INT UNSIGNED NULL;
