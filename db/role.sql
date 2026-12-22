-- Run once per database, before the app first connects. Replace :password.
-- The app's role can read and write rows in the nightcrew schema and nothing else.
create role nightcrew_app login password :password noinherit;
grant usage on schema nightcrew to nightcrew_app;
grant select, insert, update, delete on all tables in schema nightcrew to nightcrew_app;
alter default privileges in schema nightcrew grant select, insert, update, delete on tables to nightcrew_app;
-- The app checks which migrations have run before it touches a job.
grant select on nightcrew.migrations to nightcrew_app;
