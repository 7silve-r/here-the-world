ALTER TABLE works ADD COLUMN featured BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX idx_works_featured_published ON works(status, featured, published_at, id);
