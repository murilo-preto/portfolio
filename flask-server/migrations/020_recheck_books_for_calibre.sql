-- Books looked up before the Calibre library was asked found nothing on Open
-- Library or Google Books; mark them unchecked so the next cover fill asks
-- Calibre too. Books with any cover, an uploaded one included, are left alone.
UPDATE books SET cover_checked = FALSE WHERE cover_id IS NULL AND google_cover_id IS NULL AND calibre_id IS NULL AND cover_upload IS NULL;
