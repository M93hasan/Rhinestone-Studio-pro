export type LicenseType = 'quota' | 'timed' | 'lifetime';
export type LicenseStatus = 'active' | 'suspended' | 'revoked';
export type UserStatus = 'active' | 'suspended';
export type EffectiveLicenseState =
  | 'active'
  | 'expired'
  | 'quota_exhausted'
  | 'suspended'
  | 'revoked'
  | 'user_suspended';

export interface EvaluatedLicense {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  company: string;
  userStatus: UserStatus;
  licenseKey: string;
  licenseType: LicenseType;
  status: LicenseStatus;
  effectiveState: EffectiveLicenseState;
  canDownload: boolean;
  downloadLimit: number | null;
  downloadsUsed: number;
  remainingDownloads: number | null;
  startsAt: string;
  expiresAt: string | null;
  remainingDays: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserLicensePayload {
  fullName: string;
  email: string;
  company?: string;
  licenseType: LicenseType;
  downloadLimit?: number | null;
  durationDays?: number;
  notes?: string;
}

export interface UpdateLicensePayload {
  licenseType?: LicenseType;
  status?: LicenseStatus;
  downloadLimit?: number | null;
  resetUsage?: boolean;
  durationDays?: number;
  extendDays?: number;
  notes?: string;
}

export type BackendMode = 'local' | 'cloudflare';
