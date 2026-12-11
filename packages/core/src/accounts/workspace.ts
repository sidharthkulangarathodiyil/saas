/** Only a current, eligible membership may become the active workspace. */
export function activeWorkspace<T extends { orgId: string }>(memberships: readonly T[], selectedOrgId?: string): T | null {
  if (selectedOrgId) {
    const selected = memberships.find(({ orgId }) => orgId === selectedOrgId);
    if (selected) return selected;
    // If a workspace was explicitly selected, never send its stale requests to a different tenant.
    return null;
  }
  return memberships.length === 1 ? memberships[0]! : null;
}
