// local only: reads Overture's Morocco places from its public bucket and refreshes our `places` table.
// pnpm places:import [release]; the latest release from the STAC catalog when none is given
import { DuckDBInstance } from "@duckdb/node-api";

import { env } from "@/env";

const STAC_URL = "https://stac.overturemaps.org";
// Morocco with its southern provinces; the country code below drops the neighbours the box still catches
const BOX = { xmin: -17.2, xmax: -0.9, ymin: 20.7, ymax: 36.0 };
// a broken read must never empty the table: release 2026-11-18 had 131,737 places
const MIN_ROWS = 100_000;
const RELEASE_PATTERN = /^\d{4}-\d{2}-\d{2}\.\d+$/;

const COLUMNS = [
  "id",
  "name",
  "basic_category",
  "taxonomy_primary",
  "taxonomy_alternates",
  "confidence",
  "operating_status",
  "websites",
  "socials",
  "emails",
  "phones",
  "address",
  "locality",
  "postcode",
  "region",
  "lat",
  "lon",
  "source_datasets",
  "source_updated_at",
  "release",
  "imported_at",
] as const;

const latestRelease = async () => {
  const response = await fetch(STAC_URL);
  if (!response.ok) throw new Error(`STAC catalog answered ${response.status}`);
  const catalog = (await response.json()) as { latest?: unknown };
  if (typeof catalog.latest !== "string") throw new Error("STAC catalog has no `latest` release");
  return catalog.latest;
};

const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;

// duckdb's bundled libpq refuses neon's channel_binding parameter; sslmode=require still encrypts the connection
const attachUrl = (raw: string) => {
  const url = new URL(raw);
  url.searchParams.delete("channel_binding");
  if (!url.searchParams.has("sslmode")) url.searchParams.set("sslmode", "require");
  return url.href;
};

// duckdb may echo the attach string in an error: never let the database url reach the terminal
const redact = (message: string) =>
  message.replaceAll(env.DATABASE_URL_UNPOOLED, "<database url>").replaceAll(attachUrl(env.DATABASE_URL_UNPOOLED), "<database url>");

const main = async () => {
  const release = process.argv[2] ?? (await latestRelease());
  if (!RELEASE_PATTERN.test(release)) throw new Error(`not a release name: ${release}`);
  console.log(`Overture release ${release}`);

  const instance = await DuckDBInstance.create(":memory:");
  const duck = await instance.connect();
  const run = (sql: string) => duck.run(sql);
  const rows = async (sql: string) => (await duck.runAndReadAll(sql)).getRowObjectsJS();
  const pg = (sql: string) => run(`CALL postgres_execute('pg', ${quote(sql)})`);
  const pgRows = (sql: string) => rows(`SELECT * FROM postgres_query('pg', ${quote(sql)})`);

  try {
    await run("INSTALL httpfs; LOAD httpfs; INSTALL postgres; LOAD postgres;");
    await run("SET s3_region = 'us-west-2'; SET s3_access_key_id = ''; SET s3_secret_access_key = '';");
    await run(`ATTACH ${quote(attachUrl(env.DATABASE_URL_UNPOOLED))} AS pg (TYPE postgres)`);

    await pg("TRUNCATE places_staging");
    console.log("Reading the Morocco row groups (a few minutes on the first run)…");
    const started = Date.now();
    await run(`
      INSERT INTO pg.places_staging (${COLUMNS.join(", ")})
      SELECT
        id,
        names.primary,
        basic_category,
        taxonomy.primary,
        coalesce(taxonomy.alternates, []),
        confidence,
        operating_status,
        coalesce(websites, []),
        coalesce(socials, []),
        coalesce(emails, []),
        coalesce(phones, []),
        addresses[1].freeform,
        addresses[1].locality,
        addresses[1].postcode,
        addresses[1].region,
        -- points: the bbox centre is the point itself, so the spatial extension isn't needed
        (bbox.ymin + bbox.ymax) / 2,
        (bbox.xmin + bbox.xmax) / 2,
        coalesce(list_distinct(list_transform(sources, lambda s: s.dataset)), []),
        try_cast(list_max(list_transform(sources, lambda s: s.update_time)) AS TIMESTAMPTZ),
        ${quote(release)},
        now()
      FROM read_parquet(${quote(`s3://overturemaps-us-west-2/release/${release}/theme=places/type=place/*`)}, hive_partitioning = 1)
      WHERE bbox.xmin BETWEEN ${BOX.xmin} AND ${BOX.xmax}
        AND bbox.ymin BETWEEN ${BOX.ymin} AND ${BOX.ymax}
        AND addresses[1].country = 'MA'
        AND names.primary IS NOT NULL
    `);
    console.log(`Read in ${Math.round((Date.now() - started) / 1000)} s`);

    const [staged] = await pgRows("SELECT count(*)::int AS n FROM places_staging");
    const imported = Number(staged?.n ?? 0);
    if (imported < MIN_ROWS) {
      throw new Error(`only ${imported} places read (expected at least ${MIN_ROWS}): places left as they were`);
    }

    const [before] = await pgRows("SELECT count(*)::int AS n FROM places");
    const updates = COLUMNS.filter((column) => column !== "id")
      .map((column) => `${column} = excluded.${column}`)
      .join(", ");
    await pg(`
      INSERT INTO places (${COLUMNS.join(", ")})
      SELECT ${COLUMNS.join(", ")} FROM places_staging
      ON CONFLICT (id) DO UPDATE SET ${updates}
    `);
    await pg("DELETE FROM places p WHERE NOT EXISTS (SELECT 1 FROM places_staging s WHERE s.id = p.id)");
    const [after] = await pgRows("SELECT count(*)::int AS n FROM places");
    await pg("TRUNCATE places_staging");
    await pg("ANALYZE places");

    const deleted = Number(before?.n ?? 0) + imported - Number(after?.n ?? 0);
    console.log(`\nRows imported: ${imported}`);
    console.log(`Rows deleted (gone from this release): ${Math.max(deleted, 0)}`);

    const [stats] = await pgRows(`
      SELECT
        count(*) FILTER (WHERE confidence >= 0.9)::int AS c90,
        count(*) FILTER (WHERE confidence >= 0.77 AND confidence < 0.9)::int AS c77,
        count(*) FILTER (WHERE confidence >= 0.5 AND confidence < 0.77)::int AS c50,
        count(*) FILTER (WHERE confidence < 0.5)::int AS clow,
        count(*) FILTER (WHERE cardinality(websites) > 0)::int AS with_website,
        count(*) FILTER (WHERE cardinality(socials) > 0)::int AS with_social,
        count(*) FILTER (WHERE cardinality(phones) > 0)::int AS with_phone,
        count(*)::int AS total,
        pg_size_pretty(pg_total_relation_size('places')) AS size
      FROM places
    `);
    if (stats) {
      const total = Number(stats.total) || 1;
      const share = (value: unknown) => `${Number(value)} (${Math.round((Number(value) / total) * 100)} %)`;
      console.log("\nConfidence");
      console.log(`  >= 0.9      ${stats.c90}`);
      console.log(`  0.77 - 0.9  ${stats.c77}`);
      console.log(`  0.5 - 0.77  ${stats.c50}`);
      console.log(`  < 0.5       ${stats.clow}`);
      console.log(`\nWith a website field: ${share(stats.with_website)}`);
      console.log(`With a social link:   ${share(stats.with_social)}`);
      console.log(`With a phone:         ${share(stats.with_phone)}`);
      console.log(`\nTable size (with indexes): ${stats.size}`);
    }

    const top = await pgRows(
      "SELECT coalesce(basic_category, '(none)') AS category, count(*)::int AS n FROM places GROUP BY 1 ORDER BY 2 DESC LIMIT 50",
    );
    console.log("\nTop 50 basic_category");
    for (const row of top) console.log(`  ${String(row.n).padStart(7)}  ${row.category}`);
  } finally {
    duck.closeSync();
    instance.closeSync();
  }
};

main().catch((error: unknown) => {
  console.error(redact(error instanceof Error ? error.message : String(error)));
  process.exit(1);
});
