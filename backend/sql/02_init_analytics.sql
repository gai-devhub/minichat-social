-- 02_init_analytics.sql
-- Tier 3: Database B — Analytics / Logs DB (`minichat_analytics_db`)
-- Run against `minichat_analytics_db` after creating the database:
--   createdb minichat_analytics_db
--   psql -d minichat_analytics_db -f backend/sql/02_init_analytics.sql

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
