-- 00_init_core.sql
-- Tier 1: Main / Central Master DB (`minichat_core_db`)
-- Run against `minichat_core_db` after creating the database:
--   createdb minichat_core_db
--   psql -d minichat_core_db -f backend/sql/00_init_core.sql

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
