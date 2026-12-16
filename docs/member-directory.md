# Member directory

The member directory is opt-in and visible only to signed-in accounts with a
SASE profile. Members manage their display name, bio, major, school, graduation
year, GitHub, LinkedIn, and portfolio link from their membership profile. Use
the Directory link in the member navigation to browse opted-in profiles.

The directory stores these fields in `public.member_directory_profiles`, a
separate table. It does not update, backfill, or expose existing profile rows.
Email, phone number, dues status, resume, and profile identifiers are not
returned by the directory RPC functions. Turning off listing keeps the saved
details private to the member.

Before deploying the application changes, review and apply
[`database/changes/add-member-directory.sql`](../database/changes/add-member-directory.sql)
to the SASE Supabase project. This migration adds the isolated table and the
authenticated RPC functions used to read and save directory data. The migration
has not been run against the production database as part of this change.
