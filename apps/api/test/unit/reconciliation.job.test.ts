import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startReconciliationJob } from '../../src/features/reconciliation/reconciliation.job';
import { reconcilePendingTips } from '../../src/features/reconciliation/reconciliation.service';
import { loadConfig } from '../../src/shared/config';
import type { AppDeps } from '../../src/shared/deps';
import { captureLogs } from '../helpers';

vi.mock('../../src/features/reconciliation/reconciliation.service', () => ({
  reconcilePendingTips: vi.fn(async () => 0),
}));

function depsWith(logger = captureLogs().logger): AppDeps {
  return { config: loadConfig({ DEMO_MODE: 'true', RECONCILE_INTERVAL_MS: '30000' }), logger } as AppDeps;
}

describe('startReconciliationJob', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(reconcilePendingTips).mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs the reconciliation every 30 seconds', async () => {
    const stop = startReconciliationJob(depsWith());

    await vi.advanceTimersByTimeAsync(29_999);
    expect(reconcilePendingTips).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(reconcilePendingTips).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reconcilePendingTips).toHaveBeenCalledTimes(3);
    stop();
  });

  it('stops when the API shuts down', async () => {
    const stop = startReconciliationJob(depsWith());

    stop();
    await vi.advanceTimersByTimeAsync(120_000);

    expect(reconcilePendingTips).toHaveBeenCalledTimes(0);
  });

  it('a failing run is logged and the job keeps going', async () => {
    const { lines, logger } = captureLogs();
    vi.mocked(reconcilePendingTips).mockRejectedValueOnce(new Error('database down'));
    const stop = startReconciliationJob(depsWith(logger));

    await vi.advanceTimersByTimeAsync(60_000);

    expect(lines.find((line) => line.event === 'reconcile.failed')).toMatchObject({ level: 'error' });
    expect(reconcilePendingTips).toHaveBeenCalledTimes(2);
    stop();
  });
});
