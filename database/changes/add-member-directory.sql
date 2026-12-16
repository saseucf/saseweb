-- Add an opt-in directory table without changing existing member profiles.
BEGIN;

CREATE TABLE IF NOT EXISTS public.member_directory_profiles (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    is_listed BOOLEAN NOT NULL DEFAULT FALSE,
    display_name TEXT NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 100),
    bio TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 1200),
    major TEXT NOT NULL DEFAULT '' CHECK (char_length(major) <= 120),
    school TEXT NOT NULL DEFAULT '' CHECK (char_length(school) <= 160),
    graduation_year TEXT NOT NULL DEFAULT '' CHECK (char_length(graduation_year) <= 24),
    github_url TEXT CHECK (github_url IS NULL OR (github_url ~* '^https?://' AND github_url !~ '[[:space:]]')),
    linkedin_url TEXT CHECK (linkedin_url IS NULL OR (linkedin_url ~* '^https?://' AND linkedin_url !~ '[[:space:]]')),
    portfolio_url TEXT CHECK (portfolio_url IS NULL OR (portfolio_url ~* '^https?://' AND portfolio_url !~ '[[:space:]]')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.member_directory_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.member_directory_profiles FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS member_directory_profiles_listed_name_idx
    ON public.member_directory_profiles (display_name)
    WHERE is_listed = TRUE;

CREATE OR REPLACE FUNCTION public.get_my_member_directory_profile()
RETURNS TABLE (
    is_listed BOOLEAN,
    display_name TEXT,
    bio TEXT,
    major TEXT,
    school TEXT,
    graduation_year TEXT,
    github_url TEXT,
    linkedin_url TEXT,
    portfolio_url TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT
        directory.is_listed,
        directory.display_name,
        directory.bio,
        directory.major,
        directory.school,
        directory.graduation_year,
        directory.github_url,
        directory.linkedin_url,
        directory.portfolio_url
    FROM public.member_directory_profiles AS directory
    WHERE directory.user_id = auth.uid()
      AND auth.uid() IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.list_member_directory_profiles()
RETURNS TABLE (
    display_name TEXT,
    bio TEXT,
    major TEXT,
    school TEXT,
    graduation_year TEXT,
    github_url TEXT,
    linkedin_url TEXT,
    portfolio_url TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT
        directory.display_name,
        directory.bio,
        directory.major,
        directory.school,
        directory.graduation_year,
        directory.github_url,
        directory.linkedin_url,
        directory.portfolio_url
    FROM public.member_directory_profiles AS directory
    WHERE directory.is_listed = TRUE
      AND auth.uid() IS NOT NULL
      AND EXISTS (
          SELECT 1
          FROM public.profiles AS profile
          WHERE profile.id = auth.uid()
      )
    ORDER BY directory.display_name;
$$;

CREATE OR REPLACE FUNCTION public.save_my_member_directory_profile(
    p_is_listed BOOLEAN,
    p_display_name TEXT,
    p_bio TEXT,
    p_major TEXT,
    p_school TEXT,
    p_graduation_year TEXT,
    p_github_url TEXT,
    p_linkedin_url TEXT,
    p_portfolio_url TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    current_user_id UUID := auth.uid();
    clean_display_name TEXT := btrim(COALESCE(p_display_name, ''));
    clean_bio TEXT := btrim(COALESCE(p_bio, ''));
    clean_major TEXT := btrim(COALESCE(p_major, ''));
    clean_school TEXT := btrim(COALESCE(p_school, ''));
    clean_graduation_year TEXT := btrim(COALESCE(p_graduation_year, ''));
    clean_github_url TEXT := NULLIF(btrim(COALESCE(p_github_url, '')), '');
    clean_linkedin_url TEXT := NULLIF(btrim(COALESCE(p_linkedin_url, '')), '');
    clean_portfolio_url TEXT := NULLIF(btrim(COALESCE(p_portfolio_url, '')), '');
BEGIN
    IF current_user_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.profiles AS profile WHERE profile.id = current_user_id
    ) THEN
        RAISE EXCEPTION 'A signed-in SASE member is required.';
    END IF;
    IF char_length(clean_display_name) NOT BETWEEN 1 AND 100
        OR char_length(clean_bio) > 1200
        OR char_length(clean_major) > 120
        OR char_length(clean_school) > 160
        OR char_length(clean_graduation_year) > 24
    THEN
        RAISE EXCEPTION 'Directory profile values exceed their allowed lengths.';
    END IF;
    IF (clean_github_url IS NOT NULL AND (clean_github_url !~* '^https?://' OR clean_github_url ~ '[[:space:]]'))
        OR (clean_linkedin_url IS NOT NULL AND (clean_linkedin_url !~* '^https?://' OR clean_linkedin_url ~ '[[:space:]]'))
        OR (clean_portfolio_url IS NOT NULL AND (clean_portfolio_url !~* '^https?://' OR clean_portfolio_url ~ '[[:space:]]'))
    THEN
        RAISE EXCEPTION 'Directory links must use HTTP or HTTPS.';
    END IF;

    INSERT INTO public.member_directory_profiles (
        user_id,
        is_listed,
        display_name,
        bio,
        major,
        school,
        graduation_year,
        github_url,
        linkedin_url,
        portfolio_url,
        updated_at
    )
    VALUES (
        current_user_id,
        COALESCE(p_is_listed, FALSE),
        clean_display_name,
        clean_bio,
        clean_major,
        clean_school,
        clean_graduation_year,
        clean_github_url,
        clean_linkedin_url,
        clean_portfolio_url,
        NOW()
    )
    ON CONFLICT (user_id) DO UPDATE SET
        is_listed = EXCLUDED.is_listed,
        display_name = EXCLUDED.display_name,
        bio = EXCLUDED.bio,
        major = EXCLUDED.major,
        school = EXCLUDED.school,
        graduation_year = EXCLUDED.graduation_year,
        github_url = EXCLUDED.github_url,
        linkedin_url = EXCLUDED.linkedin_url,
        portfolio_url = EXCLUDED.portfolio_url,
        updated_at = NOW();
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_member_directory_profile() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_member_directory_profiles() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.save_my_member_directory_profile(BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_member_directory_profile() TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_member_directory_profiles() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_my_member_directory_profile(BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

COMMIT;
