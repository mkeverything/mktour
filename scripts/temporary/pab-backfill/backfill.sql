CREATE TEMP VIEW empty_rounds AS
SELECT u.id, count(*) AS rounds
FROM tournament_units u
JOIN tournament t ON t.id = u.tournament_id
JOIN (SELECT DISTINCT tournament_id, round_number FROM game) r
  ON r.tournament_id = u.tournament_id
WHERE t.started_at IS NOT NULL
  AND (NOT u.is_out OR r.round_number <= COALESCE((
    SELECT max(g.round_number)
    FROM game g
    WHERE g.white_unit_id = u.id OR g.black_unit_id = u.id
  ), 1))
  AND NOT EXISTS (
    SELECT 1
    FROM game g
    WHERE g.round_number = r.round_number
      AND (g.white_unit_id = u.id OR g.black_unit_id = u.id)
  )
GROUP BY u.id;

UPDATE tournament_units
SET is_pab_received = id IN (SELECT id FROM empty_rounds);

SELECT id AS unit_id, rounds AS empty_rounds
FROM empty_rounds
WHERE rounds > 1;
