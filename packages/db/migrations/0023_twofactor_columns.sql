-- Better Auth twoFactor plugin columns required by current better-auth release.
alter table "twoFactor"
  add column if not exists "verified" boolean default false,
  add column if not exists "failedVerificationCount" integer default 0,
  add column if not exists "lockedUntil" timestamptz;
