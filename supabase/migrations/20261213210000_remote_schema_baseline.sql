-- Local baseline snapshot of the hosted public schema, captured 2026-12-13.
-- It is for clean local rebuilds. On the linked project, mark this baseline applied; do not execute it there.




SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."club_role" AS ENUM (
    'MEMBER',
    'ADMIN',
    'OWNER'
);


ALTER TYPE "public"."club_role" OWNER TO "postgres";


CREATE TYPE "public"."season_status" AS ENUM (
    'PROPOSAL',
    'CHALLENGE',
    'INTEREST_VOTING',
    'ACTIVE',
    'REVIEW',
    'REVEALED',
    'FINISHED'
);


ALTER TYPE "public"."season_status" OWNER TO "postgres";


CREATE TYPE "public"."user_role" AS ENUM (
    'USER',
    'ADMIN'
);


ALTER TYPE "public"."user_role" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."debug_auth_uid"() RETURNS "uuid"
    LANGUAGE "sql" STABLE
    AS $$
  select auth.uid();
$$;


ALTER FUNCTION "public"."debug_auth_uid"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_review_submission_count"("p_season_id" "uuid") RETURNS integer
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select count(*)::int
  from final_reviews
  where season_id = p_season_id;
$$;


ALTER FUNCTION "public"."get_review_submission_count"("p_season_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    split_part(new.email, '@', 1)
  );

  return new;
end;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reveal_season_reviews"("p_season_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_club_id uuid;
  v_is_owner boolean;
  v_updated_count int;
begin
  select club_id into v_club_id
  from seasons
  where id = p_season_id;

  if v_club_id is null then
    raise exception 'Season not found';
  end if;

  select exists (
    select 1
    from club_members
    where club_id = v_club_id
      and user_id = auth.uid()
      and role = 'OWNER'
  ) into v_is_owner;

  if not v_is_owner then
    raise exception 'Only the owner can reveal reviews';
  end if;

  update final_reviews
  set revealed = true
  where season_id = p_season_id;

  get diagnostics v_updated_count = row_count;

  return v_updated_count;
end;
$$;


ALTER FUNCTION "public"."reveal_season_reviews"("p_season_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."start_season_after_interest_votes"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  member_count integer;
  response_count integer;
begin
  select count(*) into member_count
  from club_members
  where club_id = (
    select club_id from seasons where id = new.season_id
  );

  select count(*) into response_count
  from interest_votes
  where season_id = new.season_id;

  if member_count > 0 and response_count >= member_count then
    update seasons
    set status = 'ACTIVE'
    where id = new.season_id
      and status = 'INTEREST_VOTING';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."start_season_after_interest_votes"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."anime" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "mal_id" integer NOT NULL,
    "title" "text" NOT NULL,
    "image_url" "text",
    "synopsis" "text",
    "episodes" integer,
    "genres" "text"[],
    "aired_year" integer,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"())
);


ALTER TABLE "public"."anime" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."anime_proposals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "season_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "anime_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "revealed" boolean DEFAULT false NOT NULL
);


ALTER TABLE "public"."anime_proposals" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."challenge_results" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "season_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "placement" integer,
    "won" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"())
);


ALTER TABLE "public"."challenge_results" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."club_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."club_role" DEFAULT 'MEMBER'::"public"."club_role" NOT NULL,
    "joined_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"())
);


ALTER TABLE "public"."club_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."clubs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "invite_code" "text" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "current_season_id" "uuid"
);


ALTER TABLE "public"."clubs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."episode_progress" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "season_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "episodes_watched" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"())
);


ALTER TABLE "public"."episode_progress" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."final_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "season_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "story" integer NOT NULL,
    "characters" integer NOT NULL,
    "animation" integer NOT NULL,
    "soundtrack" integer NOT NULL,
    "pacing" integer NOT NULL,
    "revealed" boolean DEFAULT false NOT NULL,
    "locked" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "world_building" integer,
    "emotional_impact" integer,
    "overall" numeric(4,2),
    "review" "text",
    CONSTRAINT "final_reviews_animation_check" CHECK ((("animation" >= 1) AND ("animation" <= 10))),
    CONSTRAINT "final_reviews_characters_check" CHECK ((("characters" >= 1) AND ("characters" <= 10))),
    CONSTRAINT "final_reviews_engagement_check" CHECK ((("pacing" >= 1) AND ("pacing" <= 10))),
    CONSTRAINT "final_reviews_soundtrack_check" CHECK ((("soundtrack" >= 1) AND ("soundtrack" <= 10))),
    CONSTRAINT "final_reviews_story_check" CHECK ((("story" >= 1) AND ("story" <= 10)))
);


ALTER TABLE "public"."final_reviews" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."interest_votes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "season_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "score" integer NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "anime_id" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "interest_votes_score_check" CHECK ((("score" >= 0) AND ("score" <= 10)))
);


ALTER TABLE "public"."interest_votes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "username" "text" NOT NULL,
    "avatar_url" "text",
    "role" "public"."user_role" DEFAULT 'USER'::"public"."user_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"())
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."season_challenges" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "season_id" "uuid" NOT NULL,
    "winner_user_id" "uuid" NOT NULL,
    "method" "text" NOT NULL,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."season_challenges" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."seasons" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "minimum_episodes" integer DEFAULT 0 NOT NULL,
    "deadline" timestamp with time zone,
    "challenge_name" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "selected_anime_id" "uuid",
    "club_id" "uuid",
    "status" "public"."season_status" DEFAULT 'PROPOSAL'::"public"."season_status" NOT NULL
);


ALTER TABLE "public"."seasons" OWNER TO "postgres";


ALTER TABLE ONLY "public"."anime"
    ADD CONSTRAINT "anime_mal_id_key" UNIQUE ("mal_id");



ALTER TABLE ONLY "public"."anime"
    ADD CONSTRAINT "anime_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."anime_proposals"
    ADD CONSTRAINT "anime_proposals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."anime_proposals"
    ADD CONSTRAINT "anime_proposals_season_id_anime_id_key" UNIQUE ("season_id", "anime_id");



ALTER TABLE ONLY "public"."anime_proposals"
    ADD CONSTRAINT "anime_proposals_season_id_user_id_key" UNIQUE ("season_id", "user_id");



ALTER TABLE ONLY "public"."challenge_results"
    ADD CONSTRAINT "challenge_results_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."club_members"
    ADD CONSTRAINT "club_members_club_id_user_id_key" UNIQUE ("club_id", "user_id");



ALTER TABLE ONLY "public"."club_members"
    ADD CONSTRAINT "club_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."clubs"
    ADD CONSTRAINT "clubs_invite_code_key" UNIQUE ("invite_code");



ALTER TABLE ONLY "public"."clubs"
    ADD CONSTRAINT "clubs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."clubs"
    ADD CONSTRAINT "clubs_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."episode_progress"
    ADD CONSTRAINT "episode_progress_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."episode_progress"
    ADD CONSTRAINT "episode_progress_season_id_user_id_key" UNIQUE ("season_id", "user_id");



ALTER TABLE ONLY "public"."final_reviews"
    ADD CONSTRAINT "final_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."final_reviews"
    ADD CONSTRAINT "final_reviews_season_id_user_id_key" UNIQUE ("season_id", "user_id");



ALTER TABLE ONLY "public"."interest_votes"
    ADD CONSTRAINT "interest_votes_one_vote_per_user_per_season" UNIQUE ("season_id", "user_id");



ALTER TABLE ONLY "public"."interest_votes"
    ADD CONSTRAINT "interest_votes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."interest_votes"
    ADD CONSTRAINT "interest_votes_season_id_user_id_key" UNIQUE ("season_id", "user_id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_username_key" UNIQUE ("username");



ALTER TABLE ONLY "public"."season_challenges"
    ADD CONSTRAINT "season_challenges_one_per_season" UNIQUE ("season_id");



ALTER TABLE ONLY "public"."season_challenges"
    ADD CONSTRAINT "season_challenges_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."seasons"
    ADD CONSTRAINT "seasons_pkey" PRIMARY KEY ("id");



CREATE OR REPLACE TRIGGER "start_season_after_interest_votes" AFTER INSERT OR UPDATE ON "public"."interest_votes" FOR EACH ROW EXECUTE FUNCTION "public"."start_season_after_interest_votes"();



ALTER TABLE ONLY "public"."anime_proposals"
    ADD CONSTRAINT "anime_proposals_anime_id_fkey" FOREIGN KEY ("anime_id") REFERENCES "public"."anime"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."anime_proposals"
    ADD CONSTRAINT "anime_proposals_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."anime_proposals"
    ADD CONSTRAINT "anime_proposals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."challenge_results"
    ADD CONSTRAINT "challenge_results_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."challenge_results"
    ADD CONSTRAINT "challenge_results_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."club_members"
    ADD CONSTRAINT "club_members_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."club_members"
    ADD CONSTRAINT "club_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."clubs"
    ADD CONSTRAINT "clubs_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."clubs"
    ADD CONSTRAINT "clubs_current_season_id_fkey" FOREIGN KEY ("current_season_id") REFERENCES "public"."seasons"("id");



ALTER TABLE ONLY "public"."episode_progress"
    ADD CONSTRAINT "episode_progress_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."episode_progress"
    ADD CONSTRAINT "episode_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."final_reviews"
    ADD CONSTRAINT "final_reviews_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."final_reviews"
    ADD CONSTRAINT "final_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."interest_votes"
    ADD CONSTRAINT "interest_votes_anime_id_fkey" FOREIGN KEY ("anime_id") REFERENCES "public"."anime"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."interest_votes"
    ADD CONSTRAINT "interest_votes_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."interest_votes"
    ADD CONSTRAINT "interest_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."season_challenges"
    ADD CONSTRAINT "season_challenges_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."season_challenges"
    ADD CONSTRAINT "season_challenges_winner_user_id_fkey" FOREIGN KEY ("winner_user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."seasons"
    ADD CONSTRAINT "seasons_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id");



ALTER TABLE ONLY "public"."seasons"
    ADD CONSTRAINT "seasons_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."seasons"
    ADD CONSTRAINT "seasons_selected_anime_id_fkey" FOREIGN KEY ("selected_anime_id") REFERENCES "public"."anime"("id");



CREATE POLICY "Authenticated users can insert anime" ON "public"."anime" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Members can read challenges" ON "public"."season_challenges" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Members can read own or revealed reviews" ON "public"."final_reviews" FOR SELECT TO "authenticated" USING ((("user_id" = "auth"."uid"()) OR ("revealed" = true)));



CREATE POLICY "Owners can create challenges" ON "public"."season_challenges" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."seasons" "s"
     JOIN "public"."club_members" "cm" ON (("cm"."club_id" = "s"."club_id")))
  WHERE (("s"."id" = "season_challenges"."season_id") AND ("cm"."user_id" = "auth"."uid"()) AND ("cm"."role" = 'OWNER'::"public"."club_role")))));



CREATE POLICY "Owners can reveal reviews" ON "public"."final_reviews" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."seasons" "s"
     JOIN "public"."club_members" "cm" ON (("cm"."club_id" = "s"."club_id")))
  WHERE (("s"."id" = "final_reviews"."season_id") AND ("cm"."user_id" = "auth"."uid"()) AND ("cm"."role" = 'OWNER'::"public"."club_role"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."seasons" "s"
     JOIN "public"."club_members" "cm" ON (("cm"."club_id" = "s"."club_id")))
  WHERE (("s"."id" = "final_reviews"."season_id") AND ("cm"."user_id" = "auth"."uid"()) AND ("cm"."role" = 'OWNER'::"public"."club_role")))));



CREATE POLICY "Profiles are viewable by authenticated users" ON "public"."profiles" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Progress viewable by authenticated users" ON "public"."episode_progress" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Seasons are viewable by authenticated users" ON "public"."seasons" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Users can create own interest vote" ON "public"."interest_votes" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can create own review" ON "public"."final_reviews" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can manage own progress" ON "public"."episode_progress" TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can read interest votes" ON "public"."interest_votes" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Users can update own interest vote" ON "public"."interest_votes" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update own profile" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "id"));



CREATE POLICY "Users can update unlocked own reviews" ON "public"."final_reviews" FOR UPDATE TO "authenticated" USING ((("auth"."uid"() = "user_id") AND ("locked" = false))) WITH CHECK ((("auth"."uid"() = "user_id") AND ("locked" = false)));



ALTER TABLE "public"."anime" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."anime_proposals" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "authenticated_users_can_create_clubs" ON "public"."clubs" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "created_by"));



CREATE POLICY "authenticated_users_can_create_memberships" ON "public"."club_members" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "authenticated_users_can_create_proposals" ON "public"."anime_proposals" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "authenticated_users_can_read_clubs" ON "public"."clubs" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "authenticated_users_can_read_memberships" ON "public"."club_members" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "authenticated_users_can_view_anime" ON "public"."anime" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "authenticated_users_can_view_proposals" ON "public"."anime_proposals" FOR SELECT TO "authenticated" USING (true);



ALTER TABLE "public"."challenge_results" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."club_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."clubs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."episode_progress" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."final_reviews" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."interest_votes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "owners_can_create_seasons" ON "public"."seasons" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."club_members" "cm"
  WHERE (("cm"."club_id" = "cm"."club_id") AND ("cm"."user_id" = "auth"."uid"()) AND ("cm"."role" = 'OWNER'::"public"."club_role")))));



CREATE POLICY "owners_can_update_seasons" ON "public"."seasons" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."club_members" "cm"
  WHERE (("cm"."club_id" = "seasons"."club_id") AND ("cm"."user_id" = "auth"."uid"()) AND ("cm"."role" = 'OWNER'::"public"."club_role"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."club_members" "cm"
  WHERE (("cm"."club_id" = "seasons"."club_id") AND ("cm"."user_id" = "auth"."uid"()) AND ("cm"."role" = 'OWNER'::"public"."club_role")))));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."season_challenges" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."seasons" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."debug_auth_uid"() TO "anon";
GRANT ALL ON FUNCTION "public"."debug_auth_uid"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."debug_auth_uid"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_review_submission_count"("p_season_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_review_submission_count"("p_season_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_review_submission_count"("p_season_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."reveal_season_reviews"("p_season_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."reveal_season_reviews"("p_season_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."reveal_season_reviews"("p_season_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."start_season_after_interest_votes"() TO "anon";
GRANT ALL ON FUNCTION "public"."start_season_after_interest_votes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."start_season_after_interest_votes"() TO "service_role";



GRANT ALL ON TABLE "public"."anime" TO "anon";
GRANT ALL ON TABLE "public"."anime" TO "authenticated";
GRANT ALL ON TABLE "public"."anime" TO "service_role";



GRANT ALL ON TABLE "public"."anime_proposals" TO "anon";
GRANT ALL ON TABLE "public"."anime_proposals" TO "authenticated";
GRANT ALL ON TABLE "public"."anime_proposals" TO "service_role";



GRANT ALL ON TABLE "public"."challenge_results" TO "anon";
GRANT ALL ON TABLE "public"."challenge_results" TO "authenticated";
GRANT ALL ON TABLE "public"."challenge_results" TO "service_role";



GRANT ALL ON TABLE "public"."club_members" TO "anon";
GRANT ALL ON TABLE "public"."club_members" TO "authenticated";
GRANT ALL ON TABLE "public"."club_members" TO "service_role";



GRANT ALL ON TABLE "public"."clubs" TO "anon";
GRANT ALL ON TABLE "public"."clubs" TO "authenticated";
GRANT ALL ON TABLE "public"."clubs" TO "service_role";



GRANT ALL ON TABLE "public"."episode_progress" TO "anon";
GRANT ALL ON TABLE "public"."episode_progress" TO "authenticated";
GRANT ALL ON TABLE "public"."episode_progress" TO "service_role";



GRANT ALL ON TABLE "public"."final_reviews" TO "anon";
GRANT ALL ON TABLE "public"."final_reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."final_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."interest_votes" TO "anon";
GRANT ALL ON TABLE "public"."interest_votes" TO "authenticated";
GRANT ALL ON TABLE "public"."interest_votes" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."season_challenges" TO "anon";
GRANT ALL ON TABLE "public"."season_challenges" TO "authenticated";
GRANT ALL ON TABLE "public"."season_challenges" TO "service_role";



GRANT ALL ON TABLE "public"."seasons" TO "anon";
GRANT ALL ON TABLE "public"."seasons" TO "authenticated";
GRANT ALL ON TABLE "public"."seasons" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
