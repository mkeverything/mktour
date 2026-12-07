BEGIN;

LOCK TABLE tournament_units IN SHARE ROW EXCLUSIVE MODE;

UPDATE tournament_units AS tu
SET nickname = p.nickname
FROM players_to_units AS ptu
JOIN player AS p ON p.id = ptu.player_id
WHERE ptu.unit_id = tu.id
  AND tu.size = 1
  AND tu.nickname <> p.nickname;

COMMIT;

SELECT count(*) AS remaining_stale_solo_units
FROM tournament_units AS tu
JOIN players_to_units AS ptu ON ptu.unit_id = tu.id
JOIN player AS p ON p.id = ptu.player_id
WHERE tu.size = 1
  AND tu.nickname <> p.nickname;
