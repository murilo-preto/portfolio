-- Cover images for the bookshelf, stored with the books they belong to.
--
-- Until now a cover was only an id, Open Library's cover id or Google Books'
-- volume id (015), and the image lived in a disk cache in the Next.js
-- container: evicted past its size cap, wiped with the volume, and outside
-- every MySQL backup. Here it is kept for good.
--
-- One row per book and size, not per cover shared between users, so a book
-- owns its images: deleting it cascades to them, serving one is checked against
-- the book's owner, and nothing outlives the book that needed it. The same
-- cover shelved by two people is stored twice, which a shelf can afford.
--
-- size 'S', 'M' and 'L' are the images of the book's cover id, fetched by the
-- Next.js cover route on first sight and stored through
-- PUT /books/<id>/cover/<size>. cover_key says which cover the row holds, as
-- the page names it (lib/cover-url.ts coverKey): the Open Library cover id in
-- digits, or "g-" and the Google Books volume id. A book whose cover changes
-- stops matching its old images (routes/books.py also deletes them). 'U' is a
-- cover the user uploaded, with cover_key NULL; it is shown at every size and
-- wins over either source's.
--
-- Numbered 017: 015 and 016 are the Google Books covers, and 008-013 belong to
-- the Panopto branch.
CREATE TABLE IF NOT EXISTS book_covers (
  book_id INT UNSIGNED NOT NULL,
  size ENUM('S', 'M', 'L', 'U') NOT NULL,
  cover_key VARCHAR(24) NULL,
  image MEDIUMBLOB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (book_id, size),

  CONSTRAINT fk_book_covers_book
    FOREIGN KEY (book_id)
    REFERENCES books (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB;
