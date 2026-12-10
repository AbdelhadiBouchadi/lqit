CREATE TABLE "places" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"basic_category" text,
	"taxonomy_primary" text,
	"taxonomy_alternates" text[] DEFAULT '{}'::text[] NOT NULL,
	"confidence" real NOT NULL,
	"operating_status" text,
	"websites" text[] DEFAULT '{}'::text[] NOT NULL,
	"socials" text[] DEFAULT '{}'::text[] NOT NULL,
	"emails" text[] DEFAULT '{}'::text[] NOT NULL,
	"phones" text[] DEFAULT '{}'::text[] NOT NULL,
	"address" text,
	"locality" text,
	"postcode" text,
	"region" text,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"source_datasets" text[] DEFAULT '{}'::text[] NOT NULL,
	"source_updated_at" timestamp with time zone,
	"release" text NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "places_staging" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"basic_category" text,
	"taxonomy_primary" text,
	"taxonomy_alternates" text[] DEFAULT '{}'::text[] NOT NULL,
	"confidence" real NOT NULL,
	"operating_status" text,
	"websites" text[] DEFAULT '{}'::text[] NOT NULL,
	"socials" text[] DEFAULT '{}'::text[] NOT NULL,
	"emails" text[] DEFAULT '{}'::text[] NOT NULL,
	"phones" text[] DEFAULT '{}'::text[] NOT NULL,
	"address" text,
	"locality" text,
	"postcode" text,
	"region" text,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"source_datasets" text[] DEFAULT '{}'::text[] NOT NULL,
	"source_updated_at" timestamp with time zone,
	"release" text NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "places_lat_lon_idx" ON "places" USING btree ("lat","lon");--> statement-breakpoint
CREATE INDEX "places_basic_category_idx" ON "places" USING btree ("basic_category");--> statement-breakpoint
CREATE INDEX "places_taxonomy_primary_idx" ON "places" USING btree ("taxonomy_primary");--> statement-breakpoint
CREATE INDEX "places_taxonomy_alternates_idx" ON "places" USING gin ("taxonomy_alternates");