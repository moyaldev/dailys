export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  { id: 1, name: 'Unauthenticated read on license doc', operation: 'get', path: '/lifesync_licenses/LS-1111-2222-3333', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Non-admin list scrape on licenses', operation: 'list', path: '/lifesync_licenses', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Non-admin create license', operation: 'create', path: '/lifesync_licenses/LS-FAKE-0001', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field injection on license update', operation: 'update', path: '/lifesync_licenses/LS-1111-2222-3333', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Plan escalation during license activation', operation: 'update', path: '/lifesync_licenses/LS-1111-2222-3333', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Non-atomic grant creation', operation: 'create', path: '/lifesync_grants/attacker123', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Workspace hijacking on activation', operation: 'update', path: '/lifesync_licenses/LS-1111-2222-3333', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Overwrite locked adminConfig/lifesync_config', operation: 'update', path: '/adminConfig/lifesync_config', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Self-admin privilege escalation', operation: 'create', path: '/lifesync_admin/attacker123', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Revoked user accessing workspace tasks', operation: 'get', path: '/lifesync_workspaces/ws123/tasks/t1', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Invalid task document ID poisoning', operation: 'create', path: '/lifesync_workspaces/ws123/tasks/bad..id', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Spoofed createdAt timestamp on habit create', operation: 'create', path: '/lifesync_workspaces/ws123/habits/h1', expected: 'PERMISSION_DENIED' },
];
