/** @jest-environment node */

import { NextRequest } from 'next/server';
import { PUT as putSettingsRoute } from '../settings/route';
import { POST as postScheduleRoute } from '../schedule/route';
import { GET as getQueueRoute, POST as postQueueRoute } from '../queue/route';
import { POST as postPublishRoute } from '../publish/route';
import { GET as getGenerationsRoute, POST as postGenerationsRoute } from '../generations/route';
import { POST as postAutopilotRoute } from '../autopilot/route';
import { POST as postConceptsRoute } from '../products/[id]/concepts/route';
import { POST as postAnalyzeRoute } from '../products/[id]/analyze/route';
import { saveBrandConfig } from '@/lib/ai-engine/config/brand-config';
import { updateLimits } from '@/lib/ai-engine/cost/cost-tracker';
import { scheduleForToday } from '@/lib/ai-engine/scheduler/content-scheduler';
import { addToQueue, getQueueItems } from '@/lib/ai-engine/queue/content-queue';
import { publishContent } from '@/lib/ai-engine/publishing/publishing-engine';
import { runPipeline, getPipelineStatus } from '@/lib/ai-engine/pipeline/media-pipeline';
import { updateAutopilotConfig } from '@/lib/ai-engine/pipeline/autopilot-engine';
import { generateContentPlan } from '@/lib/ai-engine/text/content-strategy';
import { fetchProductForAnalysis } from '@/lib/ai-engine/text/product-analyzer';

jest.mock('@/lib/ai-engine/config/feature-flag', () => ({
  withContentAdminAuth: (handler: unknown) => handler,
}));

jest.mock('@/lib/supabase/server', () => ({ createAdminSupabaseClient: jest.fn() }));
jest.mock('@/lib/ai-engine/config/brand-config', () => ({ saveBrandConfig: jest.fn() }));
jest.mock('@/lib/ai-engine/cost/cost-tracker', () => ({ updateLimits: jest.fn() }));
jest.mock('@/lib/ai-engine/router/ai-router', () => ({ getAIRouter: jest.fn() }));
jest.mock('@/lib/ai-engine/scheduler/content-scheduler', () => ({
  scheduleForToday: jest.fn(),
  getTodaySchedule: jest.fn(),
  loadScheduleConfig: jest.fn(),
}));
jest.mock('@/lib/ai-engine/queue/content-queue', () => ({
  addToQueue: jest.fn(),
  getQueueItems: jest.fn(),
  getQueueStats: jest.fn(),
}));
jest.mock('@/lib/ai-engine/publishing/publishing-engine', () => ({ publishContent: jest.fn() }));
jest.mock('@/lib/ai-engine/pipeline/media-pipeline', () => ({
  runPipeline: jest.fn(),
  getPipelineStatus: jest.fn(),
}));
jest.mock('@/lib/ai-engine/pipeline/autopilot-engine', () => ({
  getAutopilotStatus: jest.fn(),
  runAutopilotCycle: jest.fn(),
  pauseAutopilot: jest.fn(),
  resumeAutopilot: jest.fn(),
  updateAutopilotConfig: jest.fn(),
}));
jest.mock('@/lib/ai-engine/text/product-analyzer', () => ({
  analyzeProduct: jest.fn(),
  fetchProductForAnalysis: jest.fn(),
}));
jest.mock('@/lib/ai-engine/text/product-truth', () => ({
  createProductTruth: jest.fn(),
  getProductTruth: jest.fn(),
}));
jest.mock('@/lib/ai-engine/text/content-strategy', () => ({ generateContentPlan: jest.fn() }));

type ContentRouteHandler = (
  request: NextRequest,
  context: { params: Promise<Record<string, string>> }
) => Promise<Response>;

const oneArg = (handler: ContentRouteHandler) =>
  (request: NextRequest): Promise<Response> => handler(request, { params: Promise.resolve({}) });

const putSettings = oneArg(putSettingsRoute);
const postSchedule = oneArg(postScheduleRoute);
const getQueue = oneArg(getQueueRoute);
const postQueue = oneArg(postQueueRoute);
const postPublish = oneArg(postPublishRoute);
const getGenerations = oneArg(getGenerationsRoute);
const postGenerations = oneArg(postGenerationsRoute);
const postAutopilot = oneArg(postAutopilotRoute);
const postConcepts = oneArg(postConceptsRoute);
const postAnalyze = oneArg(postAnalyzeRoute);

const UUID = '550e8400-e29b-41d4-a716-446655440001';
const CONCEPT_UUID = '550e8400-e29b-41d4-a716-446655440002';

const req = (url: string, method: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

describe('content-engine strict body validation (API-009)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (addToQueue as jest.Mock).mockResolvedValue({ id: UUID });
    (getQueueItems as jest.Mock).mockResolvedValue([{ id: UUID, platform: 'tiktok' }]);
    (publishContent as jest.Mock).mockResolvedValue({ success: true, platformPostId: 'p-1', error: null });
    (runPipeline as jest.Mock).mockResolvedValue({ status: 'completed' });
    (getPipelineStatus as jest.Mock).mockResolvedValue({ status: 'completed' });
    (fetchProductForAnalysis as jest.Mock).mockResolvedValue(null);
  });

  it('settings rejects over-long/unknown brand fields and non-numeric limits', async () => {
    const longBrand = await putSettings(req('/api/content-engine/settings', 'PUT', {
      brand: { ...{ brandName: 'A'.repeat(300) } },
    }));
    expect(longBrand.status).toBe(400);

    const unknownField = await putSettings(req('/api/content-engine/settings', 'PUT', {
      brand: { brandName: 'Atémi', malicious: '<script>' },
    }));
    expect(unknownField.status).toBe(400);

    const badLimits = await putSettings(req('/api/content-engine/settings', 'PUT', {
      limits: { maxDailyCost: '5 USD' },
    }));
    expect(badLimits.status).toBe(400);
    expect(saveBrandConfig).not.toHaveBeenCalled();
    expect(updateLimits).not.toHaveBeenCalled();
  });

  it('settings forwards only validated brand/limits to the engine', async () => {
    const response = await putSettings(req('/api/content-engine/settings', 'PUT', {
      brand: {
        brandName: 'Atémi',
        primaryColor: '#C5A880',
        secondaryColor: '#1A1919',
        accentColor: '#D4A0A0',
        defaultLanguage: 'fr',
        defaultCTA: 'Commandez maintenant',
      },
      limits: { maxDailyCost: 5, maxMonthlyCost: 50, maxDailyGenerations: 100, maxMonthlyGenerations: 2000 },
    }));

    expect(response.status).toBe(200);
    expect(saveBrandConfig).toHaveBeenCalledWith(expect.objectContaining({ brandName: 'Atémi' }));
    expect(updateLimits).toHaveBeenCalledWith(expect.objectContaining({ maxDailyCost: 5 }));
  });

  it('schedule rejects an unknown platform and invalid ids', async () => {
    const badPlatform = await postSchedule(req('/api/content-engine/schedule', 'POST', {
      projectId: UUID, conceptId: CONCEPT_UUID, platform: 'myspace',
    }));
    expect(badPlatform.status).toBe(400);

    const badId = await postSchedule(req('/api/content-engine/schedule', 'POST', {
      projectId: 'not-a-uuid', conceptId: CONCEPT_UUID, platform: 'tiktok',
    }));
    expect(badId.status).toBe(400);
    expect(scheduleForToday).not.toHaveBeenCalled();
  });

  it('queue POST validates ids, platform, caption and scheduledAt', async () => {
    const badDate = await postQueue(req('/api/content-engine/queue', 'POST', {
      projectId: UUID, platform: 'tiktok', scheduledAt: 'hier',
    }));
    expect(badDate.status).toBe(400);

    const response = await postQueue(req('/api/content-engine/queue', 'POST', {
      projectId: UUID,
      conceptId: CONCEPT_UUID,
      platform: 'instagram',
      caption: 'Bonjour',
      hashtags: ['atemi'],
      scheduledAt: '2026-12-01T10:00:00.000Z',
    }));
    expect(response.status).toBe(200);
    const args = (addToQueue as jest.Mock).mock.calls[0][0];
    expect(args.platform).toBe('instagram');
    expect(args.scheduledAt).toBeInstanceOf(Date);
    expect(args.scheduledAt.toISOString()).toBe('2026-12-01T10:00:00.000Z');
  });

  it('queue GET rejects an invalid status filter', async () => {
    const response = await getQueue(req('/api/content-engine/queue?status=bogus', 'GET'));
    expect(response.status).toBe(400);
    expect(getQueueItems).not.toHaveBeenCalled();
  });

  it('publish rejects a traversal videoPath before publishing', async () => {
    const response = await postPublish(req('/api/content-engine/publish', 'POST', {
      queueItemId: UUID, videoPath: '../../etc/passwd',
    }));
    expect(response.status).toBe(400);
    expect(publishContent).not.toHaveBeenCalled();
  });

  it('generations validates productId in body and query', async () => {
    const badBody = await postGenerations(req('/api/content-engine/generations', 'POST', {
      productId: 'DROP TABLE products',
    }));
    expect(badBody.status).toBe(400);

    const badQuery = await getGenerations(req('/api/content-engine/generations?productId=oops', 'GET'));
    expect(badQuery.status).toBe(400);
    expect(runPipeline).not.toHaveBeenCalled();
    expect(getPipelineStatus).not.toHaveBeenCalled();
  });

  it('autopilot validates action and update_config payload', async () => {
    expect((await postAutopilot(req('/api/content-engine/autopilot', 'POST', { action: 'nuke' }))).status).toBe(400);
    expect((await postAutopilot(req('/api/content-engine/autopilot', 'POST', {
      action: 'update_config', config: { postsPerDay: 'many' },
    }))).status).toBe(400);
    expect(updateAutopilotConfig).not.toHaveBeenCalled();
  });

  it('concepts and analyze reject a non-UUID product id from the URL', async () => {
    const concepts = await postConcepts(req('/api/content-engine/products/not-a-uuid/concepts', 'POST', {}));
    expect(concepts.status).toBe(400);
    const analyze = await postAnalyze(req('/api/content-engine/products/not-a-uuid/analyze', 'POST'));
    expect(analyze.status).toBe(400);
    expect(generateContentPlan).not.toHaveBeenCalled();
    expect(fetchProductForAnalysis).not.toHaveBeenCalled();
  });
});
