-- Accepting an invite happens before the user belongs to the org, so RLS would hide the invite.
-- This function checks the token hash, expiry, single use and email, then creates the membership.
create function accept_invite(p_token_hash text, p_user_id uuid, p_email text) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare inv invites%rowtype;
begin
  select * into inv from invites where token_hash = p_token_hash for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if inv.accepted_at is not null then return jsonb_build_object('ok', false, 'reason', 'used'); end if;
  if inv.expires_at < now() then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
  if lower(inv.email) <> lower(p_email) then return jsonb_build_object('ok', false, 'reason', 'email_mismatch'); end if;

  insert into memberships (org_id, user_id, role, keyline_role, office_id, works_for_user_id)
  values (inv.org_id, p_user_id,
          case when inv.role in ('broker_of_record') then 'owner'::member_role
               when inv.role in ('office_manager') then 'admin'::member_role
               else 'agent'::member_role end,
          inv.role, inv.office_id, inv.works_for_user_id)
  on conflict (org_id, user_id) do update
    set keyline_role = excluded.keyline_role, office_id = excluded.office_id, works_for_user_id = excluded.works_for_user_id;

  update invites set accepted_at = now() where id = inv.id;
  insert into audit_log (org_id, actor_user_id, action, target)
  values (inv.org_id, p_user_id, 'invite.accepted', jsonb_build_object('invite_id', inv.id, 'role', inv.role));
  return jsonb_build_object('ok', true, 'orgId', inv.org_id, 'role', inv.role);
end $$;
