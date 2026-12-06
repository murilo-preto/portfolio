-- Books looked up before Google Books covers existed found nothing on Open
-- Library; mark them unchecked so the next cover fill asks Google too.
UPDATE books SET cover_checked = FALSE WHERE cover_id IS NULL AND google_cover_id IS NULL;
