-- A host name serving the page at its root, e.g. status.example.com
ALTER TABLE StatusPages ADD COLUMN domain TEXT;

-- NULLs don't collide, so only pages with a domain must differ
CREATE UNIQUE INDEX StatusPages_domain ON StatusPages(domain);
