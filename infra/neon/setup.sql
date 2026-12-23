-- One-time setup of the cloud database (Neon), run in Neon's SQL Editor on the default "neondb" database,
-- as the default owner role. Same roles as infra/postgres/init/01-roles.sh (ADR 0004):
--   app_migrator: owns the database and tables; runs EF migrations.
--   app_runtime : used by the API; not owner, NO BYPASSRLS, so Row-Level Security always applies.
-- Replace both passwords first (long and random; Neon rejects weak ones). Guide: docs/deploy.md

CREATE ROLE app_migrator LOGIN NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD 'CHANGE-ME-MIGRATOR';
CREATE ROLE app_runtime  LOGIN NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD 'CHANGE-ME-RUNTIME';

-- Postgres 16+: creating a database owned by another role requires being able to SET ROLE to it.
GRANT app_migrator TO CURRENT_USER;

CREATE DATABASE turnero OWNER app_migrator;
GRANT CONNECT ON DATABASE turnero TO app_runtime;

-- Then, connected to the "turnero" database (database selector of the SQL Editor):
--   REVOKE ALL ON SCHEMA public FROM PUBLIC;
-- Schema and table grants for app_runtime are applied by the EF migrations when the API starts.
