-- Task 03. Orders created on one day, in UTC. $1 is the day as text, for example '2025-03-10'.
-- This version is correct but slow: rewrite it so an index on created_at can be used.
SELECT id, user_id, status, created_at
FROM orders
WHERE created_at >= $1::timestamp AT TIME ZONE 'UTC' AND created_at < ($1::timestamp + interval '1 day') AT TIME ZONE 'UTC'
ORDER BY id;
