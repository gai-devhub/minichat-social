-- 01_init_users.sql
-- Tier 2: Database A — App / Users DB (`minichat_users_db`)
-- Run against `minichat_users_db` after creating the database:
--   createdb minichat_users_db
--   psql -d minichat_users_db -f backend/sql/01_init_users.sql

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
