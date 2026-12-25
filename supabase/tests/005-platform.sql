begin;
select plan(3);
select ok(exists (select 1 from pg_extension where extname = 'pg_trgm'), 'pg_trgm is installed');
select is(lower('ӘҒҚҢӨҰҮҺІЁ'), 'әғқңөұүһіё', 'lower() folds Kazakh and Russian capitals');
select ok(to_tsvector('simple', 'Қадам') @@ to_tsquery('simple', 'қадам'), 'simple full-text search ignores case in Kazakh');
select * from finish();
rollback;
