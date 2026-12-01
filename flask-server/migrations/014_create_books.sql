-- The Namu bookshelf: books a user has read, is reading or wants to read.
-- Metadata only. No book file is ever stored; the cover is an Open Library
-- cover id, and the page builds the image URL from it.
--
-- Numbered 014, not 008, although main stops at 007: the Panopto branch has
-- 008-013, and test_migrations.py requires every prefix to be unique. The
-- runner applies whatever is missing by name, so the gap is harmless.
--
-- user_id cascades from users and is the table's only foreign key, so deleting
-- a user deletes their books and nothing on that path can RESTRICT it (see
-- CLAUDE.md, "Category and tag tables are per user").
--
-- ol_work_key is the Open Library work ("OL45804W"). UNIQUE with user_id so the
-- same work cannot be shelved twice; books typed in by hand leave it NULL, and
-- MySQL allows any number of NULLs in a unique index.
--
-- cover_checked records that a cover lookup has run for a book that arrived
-- without one (a Goodreads import, a book typed in by hand), found or not, so
-- POST /books/covers/fill asks Open Library about each book once.
--
-- Which dates a status allows (none for want, no finish while reading) is
-- checked in routes/books.py. The CHECK here covers only the ordering.
CREATE TABLE IF NOT EXISTS books (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,

  user_id INT UNSIGNED NOT NULL,

  title VARCHAR(255) NOT NULL,
  authors VARCHAR(500) NULL,
  published_year SMALLINT NULL,
  isbn VARCHAR(13) NULL,
  pages SMALLINT UNSIGNED NULL,

  ol_work_key VARCHAR(32) NULL,
  cover_id INT UNSIGNED NULL,
  cover_checked BOOLEAN NOT NULL DEFAULT FALSE,

  status ENUM('want', 'reading', 'read') NOT NULL DEFAULT 'read',
  started_on DATE NULL,
  finished_on DATE NULL,

  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uk_books_user_work (user_id, ol_work_key),
  KEY idx_books_user_status (user_id, status),

  CONSTRAINT fk_books_user
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT chk_books_dates
    CHECK (finished_on IS NULL OR started_on IS NULL OR finished_on >= started_on)
) ENGINE=InnoDB;
