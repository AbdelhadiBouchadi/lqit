-- Custom SQL migration file, put your code below! --
-- 00-foundation: proves the generate → read → migrate → commit workflow without creating any table.
-- pg_trgm (trigram similarity) is used later for fuzzy company-name search and dedupe. Available on Neon.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
