import {
  authSessionResponseSchema,
  financeAccountRecordSchema,
  financeBudgetRecordSchema,
  financeCategoryRecordSchema,
  financeNetWorthRecordSchema,
  financeTransactionRecordSchema,
  goalCheckInRecordSchema,
  goalRecordSchema,
  habitLogRecordSchema,
  habitRecordSchema,
  healthRecordSchema,
  healthResponseSchema,
  journalEntryRecordSchema,
  lifeEraRecordSchema,
  lifeMilestoneRecordSchema,
  mediaItemRecordSchema,
  mediaSessionRecordSchema,
  meResponseSchema,
  refreshResponseSchema,
  retrospectiveRecordSchema,
  syncResponseSchema,
  tripRecordSchema,
  tripStopRecordSchema,
  vaultEnvelopeResponseSchema,
  type Argon2idParams,
  type AuthSessionResponse,
  type CiphertextEnvelopeV1,
  type DatePrecision,
  type FinanceAccountRecord,
  type FinanceBudgetRecord,
  type FinanceCategoryRecord,
  type FinanceNetWorthRecord,
  type FinanceTransactionRecord,
  type GoalCheckInRecord,
  type GoalGranularity,
  type GoalRecord,
  type HabitLogRecord,
  type HabitRecord,
  type HealthRecordItem,
  type HealthResponse,
  type JournalEntryRecord,
  type LifeEraRecord,
  type LifeMilestoneRecord,
  type MediaItemRecord,
  type MediaSessionRecord,
  type MeResponse,
  type RetrospectivePeriodType,
  type RetrospectiveRecord,
  type SyncResponse,
  type TripRecord,
  type TripStopRecord,
  type VaultEnvelopeResponse,
} from '@life-tracker/contracts';

const REFRESH_STORAGE_KEY = 'lt_refresh_token';

// Access token lives in RAM only; refresh token lives in sessionStorage (cleared on tab close/logout).
let accessTokenInMemory: string | null = null;
let inflightRefresh: Promise<string | null> | null = null;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  return 'http://localhost:4000/api/v1';
}

export function setSessionTokens(accessToken: string, refreshToken: string): void {
  accessTokenInMemory = accessToken;
  sessionStorage.setItem(REFRESH_STORAGE_KEY, refreshToken);
}

export function clearSessionTokens(): void {
  accessTokenInMemory = null;
  sessionStorage.removeItem(REFRESH_STORAGE_KEY);
}

export function getStoredRefreshToken(): string | null {
  return sessionStorage.getItem(REFRESH_STORAGE_KEY);
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as {
      error?: { code?: string; message?: string };
    };
    const code = body.error?.code ?? `HTTP_${response.status}`;
    const message = body.error?.message ?? `Request failed (${response.status})`;
    return new ApiError(response.status, code, message);
  } catch {
    return new ApiError(
      response.status,
      `HTTP_${response.status}`,
      `Request failed (${response.status})`,
    );
  }
}

async function performRefresh(): Promise<string | null> {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) {
    return null;
  }

  const response = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  if (!response.ok) {
    clearSessionTokens();
    return null;
  }

  const json: unknown = await response.json();
  const parsed = refreshResponseSchema.safeParse(json);
  if (!parsed.success) {
    clearSessionTokens();
    return null;
  }

  setSessionTokens(parsed.data.accessToken, parsed.data.refreshToken);
  return parsed.data.accessToken;
}

export async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (!inflightRefresh) {
    inflightRefresh = performRefresh().finally(() => {
      inflightRefresh = null;
    });
  }
  return inflightRefresh;
}

async function requestJson(
  path: string,
  options: RequestInit & { auth?: boolean } = {},
  isRetry = false,
): Promise<unknown> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.auth !== false && accessTokenInMemory) {
    headers.set('Authorization', `Bearer ${accessTokenInMemory}`);
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401 && options.auth !== false && !isRetry) {
    const renewed = await refreshAccessTokenSingleFlight();
    if (renewed) {
      return requestJson(path, options, true);
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined;
  }

  return response.json();
}

export async function fetchApiHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${getApiBaseUrl()}/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  const data: unknown = await response.json();
  const parsed = healthResponseSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(`Invalid health response (${response.status})`);
  }
  return parsed.data;
}

export async function apiSignup(
  username: string,
  password: string,
): Promise<AuthSessionResponse> {
  const data = await requestJson('/auth/signup', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ username, password }),
  });
  const session = authSessionResponseSchema.parse(data);
  setSessionTokens(session.accessToken, session.refreshToken);
  return session;
}

export async function apiLogin(
  username: string,
  password: string,
): Promise<AuthSessionResponse> {
  const data = await requestJson('/auth/login', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ username, password }),
  });
  const session = authSessionResponseSchema.parse(data);
  setSessionTokens(session.accessToken, session.refreshToken);
  return session;
}

export async function apiLogout(): Promise<void> {
  const refreshToken = getStoredRefreshToken();
  clearSessionTokens();
  if (!refreshToken) return;
  try {
    await fetch(`${getApiBaseUrl()}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    // Best effort remote revocation; local session is already cleared.
  }
}

export async function apiLogoutAll(): Promise<void> {
  await requestJson('/auth/logout-all', { method: 'POST' });
  clearSessionTokens();
}

export async function apiGetMe(): Promise<MeResponse> {
  const data = await requestJson('/me', { method: 'GET' });
  return meResponseSchema.parse(data);
}

export async function apiUpdateProfile(payload: {
  encryptedProfile: CiphertextEnvelopeV1;
  expectedVersion: number;
  keyVersion?: number;
}): Promise<MeResponse> {
  const data = await requestJson('/me/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return meResponseSchema.parse(data);
}

export async function apiGetVaultEnvelope(): Promise<VaultEnvelopeResponse> {
  const data = await requestJson('/vault/envelope', { method: 'GET' });
  return vaultEnvelopeResponseSchema.parse(data);
}

export async function apiSetupVault(payload: {
  kdfParams: Argon2idParams;
  kdfSalt: string;
  encryptedVmk: CiphertextEnvelopeV1;
  recoveryKdfSalt: string;
  recoveryEncryptedVmk: CiphertextEnvelopeV1;
  encryptedProfile: CiphertextEnvelopeV1;
}): Promise<VaultEnvelopeResponse> {
  const data = await requestJson('/vault/setup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return vaultEnvelopeResponseSchema.parse(data);
}

export async function apiRotatePassphrase(payload: {
  kdfParams: Argon2idParams;
  kdfSalt: string;
  encryptedVmk: CiphertextEnvelopeV1;
}): Promise<VaultEnvelopeResponse> {
  const data = await requestJson('/vault/rotate-passphrase', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return vaultEnvelopeResponseSchema.parse(data);
}

export async function apiRotateRecoveryKey(payload: {
  recoveryKdfSalt: string;
  recoveryEncryptedVmk: CiphertextEnvelopeV1;
}): Promise<VaultEnvelopeResponse> {
  const data = await requestJson('/vault/rotate-recovery-key', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return vaultEnvelopeResponseSchema.parse(data);
}

export async function apiRecordAudit(
  eventType:
    | 'RECOVERY_USED'
    | 'ENCRYPTED_EXPORT_CREATED'
    | 'PLAINTEXT_EXPORT_CONFIRMED',
): Promise<void> {
  await requestJson('/vault/audit', {
    method: 'POST',
    body: JSON.stringify({ eventType }),
  });
}

// ---------------------------------------------------------------------------
// Milestone M2: Life Eras, Milestones & Delta Sync
// ---------------------------------------------------------------------------

export async function apiDeltaSync(
  cursor: string,
  limit = 500,
): Promise<SyncResponse> {
  const params = new URLSearchParams({ cursor, limit: String(limit) });
  const data = await requestJson(`/sync?${params.toString()}`, { method: 'GET' });
  return syncResponseSchema.parse(data);
}

export async function apiCreateEra(payload: {
  id: string;
  startYear: number;
  endYear: number | null;
  datePrecision: DatePrecision;
  sortOrder: number;
  keyVersion: number;
  encryptedPayload: CiphertextEnvelopeV1;
}): Promise<LifeEraRecord> {
  const data = await requestJson('/eras', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return lifeEraRecordSchema.parse(data);
}

export async function apiUpdateEra(
  id: string,
  payload: {
    startYear: number;
    endYear: number | null;
    datePrecision: DatePrecision;
    sortOrder: number;
    keyVersion: number;
    expectedVersion: number;
    encryptedPayload: CiphertextEnvelopeV1;
  },
): Promise<LifeEraRecord> {
  const data = await requestJson(`/eras/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return lifeEraRecordSchema.parse(data);
}

export async function apiDeleteEra(
  id: string,
  expectedVersion: number,
): Promise<LifeEraRecord> {
  const data = await requestJson(
    `/eras/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`,
    { method: 'DELETE' },
  );
  return lifeEraRecordSchema.parse(data);
}

export async function apiCreateMilestone(payload: {
  id: string;
  periodKey: string;
  occurredYear: number;
  datePrecision: DatePrecision;
  keyVersion: number;
  encryptedPayload: CiphertextEnvelopeV1;
}): Promise<LifeMilestoneRecord> {
  const data = await requestJson('/milestones', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return lifeMilestoneRecordSchema.parse(data);
}

export async function apiUpdateMilestone(
  id: string,
  payload: {
    periodKey: string;
    occurredYear: number;
    datePrecision: DatePrecision;
    keyVersion: number;
    expectedVersion: number;
    encryptedPayload: CiphertextEnvelopeV1;
  },
): Promise<LifeMilestoneRecord> {
  const data = await requestJson(`/milestones/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return lifeMilestoneRecordSchema.parse(data);
}

export async function apiDeleteMilestone(
  id: string,
  expectedVersion: number,
): Promise<LifeMilestoneRecord> {
  const data = await requestJson(
    `/milestones/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`,
    { method: 'DELETE' },
  );
  return lifeMilestoneRecordSchema.parse(data);
}

// ---------------------------------------------------------------------------
// Milestone M3: Historical Weekly Journal
// ---------------------------------------------------------------------------

export async function apiUpsertWeeklyJournal(
  periodKey: string,
  payload: {
    id: string;
    datePrecision: DatePrecision;
    isBackfilled: boolean;
    keyVersion: number;
    expectedVersion?: number;
    encryptedPayload: CiphertextEnvelopeV1;
  },
): Promise<JournalEntryRecord> {
  const data = await requestJson(`/journal/period/${encodeURIComponent(periodKey)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return journalEntryRecordSchema.parse(data);
}

export async function apiDeleteJournalEntry(
  id: string,
  expectedVersion: number,
): Promise<JournalEntryRecord> {
  const data = await requestJson(
    `/journal/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`,
    { method: 'DELETE' },
  );
  return journalEntryRecordSchema.parse(data);
}

// ---------------------------------------------------------------------------
// Milestone M4: Cascading Goals & Habit Tracker
// ---------------------------------------------------------------------------

export async function apiCreateGoal(payload: {
  id: string;
  parentGoalId: string | null;
  granularity: GoalGranularity;
  periodKey: string;
  occurredYear: number;
  sortOrder: number;
  keyVersion: number;
  encryptedPayload: CiphertextEnvelopeV1;
}): Promise<GoalRecord> {
  const data = await requestJson('/goals', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return goalRecordSchema.parse(data);
}

export async function apiUpdateGoal(
  id: string,
  payload: {
    parentGoalId: string | null;
    granularity: GoalGranularity;
    periodKey: string;
    occurredYear: number;
    sortOrder: number;
    keyVersion: number;
    expectedVersion: number;
    encryptedPayload: CiphertextEnvelopeV1;
  },
): Promise<GoalRecord> {
  const data = await requestJson(`/goals/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return goalRecordSchema.parse(data);
}

export async function apiDeleteGoal(
  id: string,
  expectedVersion: number,
): Promise<GoalRecord> {
  const data = await requestJson(
    `/goals/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`,
    { method: 'DELETE' },
  );
  return goalRecordSchema.parse(data);
}

export async function apiCreateGoalCheckIn(
  goalId: string,
  payload: {
    id: string;
    periodKey: string;
    occurredYear: number;
    keyVersion: number;
    encryptedPayload: CiphertextEnvelopeV1;
  },
): Promise<GoalCheckInRecord> {
  const data = await requestJson(`/goals/${encodeURIComponent(goalId)}/check-ins`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return goalCheckInRecordSchema.parse(data);
}

export async function apiCreateHabit(payload: {
  id: string;
  sortOrder: number;
  isArchived: boolean;
  keyVersion: number;
  encryptedPayload: CiphertextEnvelopeV1;
}): Promise<HabitRecord> {
  const data = await requestJson('/habits', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return habitRecordSchema.parse(data);
}

export async function apiUpdateHabit(
  id: string,
  payload: {
    sortOrder: number;
    isArchived: boolean;
    keyVersion: number;
    expectedVersion: number;
    encryptedPayload: CiphertextEnvelopeV1;
  },
): Promise<HabitRecord> {
  const data = await requestJson(`/habits/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return habitRecordSchema.parse(data);
}

export async function apiDeleteHabit(
  id: string,
  expectedVersion: number,
): Promise<HabitRecord> {
  const data = await requestJson(
    `/habits/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`,
    { method: 'DELETE' },
  );
  return habitRecordSchema.parse(data);
}

export async function apiUpsertHabitLog(
  habitId: string,
  periodKey: string,
  payload: {
    id: string;
    keyVersion: number;
    expectedVersion?: number;
    encryptedPayload: CiphertextEnvelopeV1;
  },
): Promise<HabitLogRecord> {
  const data = await requestJson(
    `/habits/${encodeURIComponent(habitId)}/logs/${encodeURIComponent(periodKey)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
  );
  return habitLogRecordSchema.parse(data);
}

// ---------------------------------------------------------------------------
// Milestone M5: Health Records & Measurements
// ---------------------------------------------------------------------------

export async function apiCreateHealthRecord(payload: {
  id: string;
  periodKey: string;
  occurredYear: number;
  datePrecision: DatePrecision;
  keyVersion: number;
  encryptedPayload: CiphertextEnvelopeV1;
}): Promise<HealthRecordItem> {
  const data = await requestJson('/health-records', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return healthRecordSchema.parse(data);
}

export async function apiUpdateHealthRecord(
  id: string,
  payload: {
    periodKey: string;
    occurredYear: number;
    datePrecision: DatePrecision;
    keyVersion: number;
    expectedVersion: number;
    encryptedPayload: CiphertextEnvelopeV1;
  },
): Promise<HealthRecordItem> {
  const data = await requestJson(`/health-records/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return healthRecordSchema.parse(data);
}

export async function apiDeleteHealthRecord(
  id: string,
  expectedVersion: number,
): Promise<HealthRecordItem> {
  const data = await requestJson(
    `/health-records/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`,
    { method: 'DELETE' },
  );
  return healthRecordSchema.parse(data);
}

// ---------------------------------------------------------------------------
// Milestone M6: Personal Finance Tracking
// ---------------------------------------------------------------------------

export async function apiCreateFinanceAccount(payload: { id: string; isArchived: boolean; keyVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<FinanceAccountRecord> {
  return financeAccountRecordSchema.parse(await requestJson('/finance/accounts', { method: 'POST', body: JSON.stringify(payload) }));
}
export async function apiDeleteFinanceAccount(id: string, expectedVersion: number): Promise<FinanceAccountRecord> {
  return financeAccountRecordSchema.parse(await requestJson(`/finance/accounts/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, { method: 'DELETE' }));
}
export async function apiCreateFinanceCategory(payload: { id: string; isArchived: boolean; keyVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<FinanceCategoryRecord> {
  return financeCategoryRecordSchema.parse(await requestJson('/finance/categories', { method: 'POST', body: JSON.stringify(payload) }));
}
export async function apiDeleteFinanceCategory(id: string, expectedVersion: number): Promise<FinanceCategoryRecord> {
  return financeCategoryRecordSchema.parse(await requestJson(`/finance/categories/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, { method: 'DELETE' }));
}
export async function apiCreateFinanceTransaction(payload: { id: string; periodKey: string; occurredYear: number; datePrecision: DatePrecision; keyVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<FinanceTransactionRecord> {
  return financeTransactionRecordSchema.parse(await requestJson('/finance/transactions', { method: 'POST', body: JSON.stringify(payload) }));
}
export async function apiUpdateFinanceTransaction(id: string, payload: { periodKey: string; occurredYear: number; datePrecision: DatePrecision; keyVersion: number; expectedVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<FinanceTransactionRecord> {
  return financeTransactionRecordSchema.parse(await requestJson(`/finance/transactions/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }));
}
export async function apiDeleteFinanceTransaction(id: string, expectedVersion: number): Promise<FinanceTransactionRecord> {
  return financeTransactionRecordSchema.parse(await requestJson(`/finance/transactions/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, { method: 'DELETE' }));
}
export async function apiCreateFinanceBudget(payload: { id: string; periodKey: string; occurredYear: number; keyVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<FinanceBudgetRecord> {
  return financeBudgetRecordSchema.parse(await requestJson('/finance/budgets', { method: 'POST', body: JSON.stringify(payload) }));
}
export async function apiDeleteFinanceBudget(id: string, expectedVersion: number): Promise<FinanceBudgetRecord> {
  return financeBudgetRecordSchema.parse(await requestJson(`/finance/budgets/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, { method: 'DELETE' }));
}
export async function apiUpsertFinanceNetWorth(periodKey: string, payload: { id: string; keyVersion: number; expectedVersion?: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<FinanceNetWorthRecord> {
  return financeNetWorthRecordSchema.parse(await requestJson(`/finance/net-worth/${encodeURIComponent(periodKey)}`, { method: 'PUT', body: JSON.stringify(payload) }));
}
export async function apiDeleteFinanceNetWorth(id: string, expectedVersion: number): Promise<FinanceNetWorthRecord> {
  return financeNetWorthRecordSchema.parse(await requestJson(`/finance/net-worth/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, { method: 'DELETE' }));
}

// ---------------------------------------------------------------------------
// Milestone M7: Travel History & Interactive Maps
// ---------------------------------------------------------------------------

export async function apiCreateTrip(payload: { id: string; periodKey: string; occurredYear: number; datePrecision: DatePrecision; keyVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<TripRecord> {
  return tripRecordSchema.parse(await requestJson('/trips', { method: 'POST', body: JSON.stringify(payload) }));
}
export async function apiUpdateTrip(id: string, payload: { periodKey: string; occurredYear: number; datePrecision: DatePrecision; keyVersion: number; expectedVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<TripRecord> {
  return tripRecordSchema.parse(await requestJson(`/trips/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }));
}
export async function apiDeleteTrip(id: string, expectedVersion: number): Promise<TripRecord> {
  return tripRecordSchema.parse(await requestJson(`/trips/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, { method: 'DELETE' }));
}
export async function apiCreateTripStop(tripId: string, payload: { id: string; stopOrder: number; occurredYear: number; datePrecision: DatePrecision; keyVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<TripStopRecord> {
  return tripStopRecordSchema.parse(await requestJson(`/trips/${encodeURIComponent(tripId)}/stops`, { method: 'POST', body: JSON.stringify(payload) }));
}
export async function apiUpdateTripStop(id: string, payload: { stopOrder: number; occurredYear: number; datePrecision: DatePrecision; keyVersion: number; expectedVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<TripStopRecord> {
  return tripStopRecordSchema.parse(await requestJson(`/trip-stops/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }));
}
export async function apiDeleteTripStop(id: string, expectedVersion: number): Promise<TripStopRecord> {
  return tripStopRecordSchema.parse(await requestJson(`/trip-stops/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, { method: 'DELETE' }));
}
export async function apiReorderTripStops(tripId: string, orderedStopIds: string[]): Promise<TripStopRecord[]> {
  const rows = (await requestJson(`/trips/${encodeURIComponent(tripId)}/stops/reorder`, {
    method: 'PUT',
    body: JSON.stringify({ orderedStopIds }),
  })) as unknown[];
  return rows.map((r) => tripStopRecordSchema.parse(r));
}

// ---------------------------------------------------------------------------
// Milestone M8: Library (Books, Movies, Learning & Experiences)
// ---------------------------------------------------------------------------

export async function apiCreateMediaItem(payload: { id: string; occurredYear?: number | null; datePrecision: DatePrecision; keyVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<MediaItemRecord> {
  return mediaItemRecordSchema.parse(await requestJson('/media', { method: 'POST', body: JSON.stringify(payload) }));
}
export async function apiUpdateMediaItem(id: string, payload: { occurredYear?: number | null; datePrecision: DatePrecision; keyVersion: number; expectedVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<MediaItemRecord> {
  return mediaItemRecordSchema.parse(await requestJson(`/media/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }));
}
export async function apiDeleteMediaItem(id: string, expectedVersion: number): Promise<MediaItemRecord> {
  return mediaItemRecordSchema.parse(await requestJson(`/media/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, { method: 'DELETE' }));
}
export async function apiCreateMediaSession(mediaItemId: string, payload: { id: string; periodKey: string; occurredYear: number; keyVersion: number; encryptedPayload: CiphertextEnvelopeV1 }): Promise<MediaSessionRecord> {
  return mediaSessionRecordSchema.parse(await requestJson(`/media/${encodeURIComponent(mediaItemId)}/sessions`, { method: 'POST', body: JSON.stringify(payload) }));
}
export async function apiDeleteMediaSession(id: string, expectedVersion: number): Promise<MediaSessionRecord> {
  return mediaSessionRecordSchema.parse(await requestJson(`/media-sessions/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, { method: 'DELETE' }));
}

// ---------------------------------------------------------------------------
// Milestone M9: Monthly & Yearly Retrospectives
// ---------------------------------------------------------------------------

export async function apiUpsertRetrospective(
  periodType: RetrospectivePeriodType,
  periodKey: string,
  payload: { id: string; keyVersion: number; expectedVersion?: number; encryptedPayload: CiphertextEnvelopeV1 },
): Promise<RetrospectiveRecord> {
  return retrospectiveRecordSchema.parse(
    await requestJson(`/retrospectives/${periodType}/${encodeURIComponent(periodKey)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  );
}

export async function apiDeleteRetrospective(id: string, expectedVersion: number): Promise<RetrospectiveRecord> {
  return retrospectiveRecordSchema.parse(
    await requestJson(`/retrospectives/${encodeURIComponent(id)}?expectedVersion=${expectedVersion}`, {
      method: 'DELETE',
    }),
  );
}
