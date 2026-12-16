export type RegistrationPlan = 'pro' | 'personal';
export type RegistrationStatus = 'pending' | 'active' | 'revoked';
export type AccessGrantStatus = 'active' | 'revoked';

export interface RegistrationDoc {
  registrationId: string;
  plan: RegistrationPlan;
  status: RegistrationStatus;
  buyerLabel: string;
  claimedByUid: string;
  passwordSet: boolean;
  workspaceId: string;
  resetVersion: number;
  createdAt?: unknown;
  claimedAt?: unknown | null;
  updatedAt?: unknown;
}

export interface AccessGrantDoc {
  ownerId: string;
  registrationId: string;
  role: 'member' | 'admin';
  plan: RegistrationPlan;
  status: AccessGrantStatus;
  workspaceId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUserDoc {
  uid: string;
  role: 'admin';
  registrationId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LoginHistoryItem {
  registrationId: string;
  resetVersion: number;
  lastLoginAt: string;
}
