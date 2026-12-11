-- leads saved before the history existed get their «found» event, dated when they were saved
INSERT INTO "lead_events" ("id", "user_id", "lead_id", "type", "search_id", "created_at", "updated_at")
SELECT gen_random_uuid()::text, l."user_id", l."id", 'found', l."search_id", l."created_at", l."created_at"
FROM "leads" l
WHERE NOT EXISTS (SELECT 1 FROM "lead_events" e WHERE e."lead_id" = l."id" AND e."type" = 'found');
