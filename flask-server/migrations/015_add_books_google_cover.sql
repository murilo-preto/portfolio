-- A cover from Google Books, for a book Open Library has none for.
--
-- What is stored is the Google Books volume id ("1XIyEAAAQBAJ"), never an
-- image URL: the Next.js cover cache builds the URL itself, so a row can only
-- ever make it fetch from Google's own cover endpoint. cover_id (Open Library)
-- wins when a book has both; the lookup only sets this one when Open Library
-- has nothing.
ALTER TABLE books ADD COLUMN google_cover_id VARCHAR(20) NULL AFTER cover_id;
