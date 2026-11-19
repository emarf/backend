-- Task 05. One page of events, 20 rows, sorted by starts_at, then id.
-- $1 and $2 are starts_at and id of the last event of the previous page.
-- For the first page the tests pass '-infinity' and 0.
-- Return: id, title, starts_at

SELECT id, title, starts_at FROM events
WHERE (starts_at, id) > ($1, $2)
ORDER BY starts_at, id
LIMIT 20;