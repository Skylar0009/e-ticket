-- Database initialization script
-- This script will be executed when the PostgreSQL container starts

-- Create the database if it doesn't exist
CREATE DATABASE IF NOT EXISTS echallan_db;

-- Create the user if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'echallan_user') THEN
        CREATE USER echallan_user WITH PASSWORD 'echallan_password';
    END IF;
END
$$;

-- Grant permissions to the user
GRANT ALL PRIVILEGES ON DATABASE echallan_db TO echallan_user;

-- Connect to the database
\c echallan_db;

-- Grant schema permissions
GRANT ALL ON SCHEMA public TO echallan_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO echallan_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO echallan_user;

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create a health check function
CREATE OR REPLACE FUNCTION health_check() RETURNS TEXT AS $$
BEGIN
    RETURN 'OK';
END;
$$ LANGUAGE plpgsql;

-- Grant execute permission on the health check function
GRANT EXECUTE ON FUNCTION health_check() TO echallan_user;