-- Cover images for the bookshelf, stored with the books they belong to.
--
-- Until now a cover was only an Open Library cover id, and the image lived in a
-- disk cache in the Next.js container: evicted past its size cap, wiped with the
-- volume, and outside every MySQL backup. Here it is kept for good.
--
-- One row per book and size, not per cover id shared between users, so a book
-- owns its images: deleting it cascades to them, serving one is checked against
-- the book's owner, and nothing outlives the book that needed it. The same
-- cover shelved by two people is stored twice, which a shelf can afford.
--
-- size 'S', 'M' and 'L' are Open Library's images, fetched by the Next.js cover
-- route on first sight and stored through PUT /books/<id>/cover/<size>.
-- cover_id records which Open Library cover the row holds, so a book whose
-- cover_id changes stops matching its old images (routes/books.py also
-- deletes them). 'U' is a cover the user uploaded, with cover_id NULL; it is
-- shown at every size and wins over Open Library's.
--
-- Numbered 015 after 014_create_books; 008-013 belong to the Panopto branch.
CREATE TABLE IF NOT EXISTS book_covers (
  book_id INT UNSIGNED NOT NULL,
  size ENUM('S', 'M', 'L', 'U') NOT NULL,
  cover_id INT UNSIGNED NULL,
  image MEDIUMBLOB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (book_id, size),

  CONSTRAINT fk_book_covers_book
    FOREIGN KEY (book_id)
    REFERENCES books (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB;
