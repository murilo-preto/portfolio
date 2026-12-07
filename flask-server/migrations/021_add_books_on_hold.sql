-- A fourth shelf, "on hold", for books put down: paused for now or dropped.
-- Like "reading" it may keep the date it was started and never a finished
-- date; routes/books.py holds that rule, as it does the other three's.
ALTER TABLE books
  MODIFY COLUMN status ENUM('want', 'reading', 'read', 'on_hold') NOT NULL DEFAULT 'read';
