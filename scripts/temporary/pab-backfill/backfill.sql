BEGIN;

CREATE TEMP VIEW pab_rounds AS
SELECT DISTINCT g.tournament_id, g.round_number
FROM game g
JOIN tournament t ON t.id = g.tournament_id
WHERE t.started_at IS NOT NULL;

CREATE TEMP VIEW pab_units AS
SELECT u.id, u.tournament_id, u.is_out, u.is_pab_received, COALESCE((
  SELECT max(g.round_number)
  FROM game g
  WHERE g.white_unit_id = u.id OR g.black_unit_id = u.id
), 0) AS last_round
FROM tournament_units u;

CREATE TEMP VIEW pab_byes AS
SELECT u.id, u.tournament_id, r.round_number
FROM pab_units u
JOIN pab_rounds r ON r.tournament_id = u.tournament_id
WHERE (NOT u.is_out OR r.round_number <= greatest(u.last_round, 1))
  AND NOT EXISTS (
    SELECT 1
    FROM game g
    WHERE g.tournament_id = r.tournament_id
      AND g.round_number = r.round_number
      AND (g.white_unit_id = u.id OR g.black_unit_id = u.id)
  );

CREATE TEMP VIEW pab_unresolved AS
SELECT id AS unit_id, tournament_id,
  'unpaired in rounds ' || string_agg(round_number::text, ', ' ORDER BY round_number) AS reason
FROM pab_byes
GROUP BY id, tournament_id
HAVING count(*) > 1
UNION ALL
SELECT u.id, u.tournament_id,
  'withdrew after round ' || u.last_round || ' or got the bye in round ' || r.round_number
FROM pab_units u
JOIN pab_rounds r
  ON r.tournament_id = u.tournament_id AND r.round_number = u.last_round + 1
WHERE u.is_out
  AND u.last_round > 0
  AND NOT u.is_pab_received
  AND NOT EXISTS (
    SELECT 1
    FROM pab_byes b
    WHERE b.id = u.id
      OR (b.tournament_id = r.tournament_id AND b.round_number = r.round_number)
  );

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
