BEGIN;

CREATE TEMP VIEW pab_rounds AS
SELECT DISTINCT g.tournament_id, g.round_number
FROM game g
JOIN tournament t ON t.id = g.tournament_id
WHERE t.started_at IS NOT NULL;

CREATE TEMP VIEW pab_units AS
SELECT u.id, u.tournament_id, u.is_out, u.is_pab_received,
  t.closed_at IS NOT NULL AS is_closed, COALESCE((
    SELECT max(g.round_number)
    FROM game g
    WHERE g.white_unit_id = u.id OR g.black_unit_id = u.id
  ), 0) AS last_round
FROM tournament_units u
JOIN tournament t ON t.id = u.tournament_id;

CREATE TEMP VIEW pab_empty AS
SELECT u.id, u.tournament_id, u.is_out, u.is_pab_received, u.is_closed, u.last_round,
  r.round_number
FROM pab_units u
JOIN pab_rounds r ON r.tournament_id = u.tournament_id
WHERE (NOT u.is_out OR r.round_number <= u.last_round + 1)
  AND NOT EXISTS (
    SELECT 1
    FROM game g
    WHERE g.tournament_id = r.tournament_id
      AND g.round_number = r.round_number
      AND (g.white_unit_id = u.id OR g.black_unit_id = u.id)
  );

CREATE TEMP VIEW pab_byes AS
SELECT id, tournament_id, round_number
FROM pab_empty
WHERE NOT is_out OR (NOT is_closed AND round_number <= greatest(last_round, 1));

CREATE TEMP VIEW pab_unresolved AS
SELECT id AS unit_id, tournament_id,
  'unpaired in rounds ' || string_agg(round_number::text, ', ' ORDER BY round_number) AS reason
FROM pab_byes
GROUP BY id, tournament_id
HAVING count(*) > 1
UNION ALL
SELECT e.id, e.tournament_id,
  'withdrew after round ' || e.last_round || ' or got the bye in round ' || e.round_number
FROM pab_empty e
WHERE e.is_out
  AND NOT e.is_closed
  AND e.last_round > 0
  AND e.round_number = e.last_round + 1
  AND NOT e.is_pab_received
  AND NOT EXISTS (
    SELECT 1
    FROM pab_byes b
    WHERE b.id = e.id
      OR (b.tournament_id = e.tournament_id AND b.round_number = e.round_number)
  );

UPDATE tournament_units
SET is_pab_received = false
WHERE is_pab_received AND id NOT IN (SELECT id FROM pab_empty);

UPDATE tournament_units
SET is_pab_received = true
WHERE id IN (SELECT id FROM pab_byes) AND NOT is_pab_received;

SELECT * FROM pab_unresolved ORDER BY tournament_id, unit_id;

\if :{?accept_unresolved}
\else
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pab_unresolved) THEN
    RAISE EXCEPTION 'pab backfill: unresolved units listed above, nothing written';
  END IF;
END $$;
\endif

COMMIT;
