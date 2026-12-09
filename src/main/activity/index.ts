import { app, BrowserWindow, dialog, IpcMainInvokeEvent } from 'electron';
import fs from 'fs';
import { getSettings, saveSettings } from '../../db/settings';
import { getLocalDateString } from '../../shared/date';
import { yearActivityAggregator } from './aggregator';
import { getActivityDayDetail } from './dayDetail';
import { buildAllowlistedShareCardInput, renderShareCardPng } from './shareCard';
import {
  ActivityHeatmapMetric,
  ShareCardSaveResult,
  YearInBlipsIpcRequest
} from './types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_MILESTONES = new Set([7, 14, 30]);

export function parseYearInBlipsRequest(raw: unknown): YearInBlipsIpcRequest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid Year in Blips request payload.');
  }
  const obj = raw as Record<string, unknown>;
  const action = obj.action;

  if (action === 'summary') {
    const metric: ActivityHeatmapMetric = obj.metric === 'goals_done' ? 'goals_done' : 'focus_minutes';
    if (obj.metric !== undefined && obj.metric !== 'focus_minutes' && obj.metric !== 'goals_done') {
      throw new Error('Invalid heatmap metric.');
    }
    const localToday =
      typeof obj.localToday === 'string' && DATE_RE.test(obj.localToday) ? obj.localToday : undefined;
    if (obj.localToday !== undefined && !localToday) {
      throw new Error('Invalid localToday date string.');
    }
    return { action: 'summary', metric, localToday };
  }

  if (action === 'dayDetail') {
    if (typeof obj.dateStr !== 'string' || !DATE_RE.test(obj.dateStr)) {
      throw new Error('Invalid dayDetail dateStr.');
    }
    return { action: 'dayDetail', dateStr: obj.dateStr };
  }

  if (action === 'dismissMilestone') {
    const milestone = Number(obj.milestone);
    if (!ALLOWED_MILESTONES.has(milestone)) {
      throw new Error('Invalid streak milestone.');
    }
    return { action: 'dismissMilestone', milestone: milestone as 7 | 14 | 30 };
  }

  if (action === 'saveShareImage') {
    const metric: ActivityHeatmapMetric = obj.metric === 'goals_done' ? 'goals_done' : 'focus_minutes';
    if (obj.metric !== undefined && obj.metric !== 'focus_minutes' && obj.metric !== 'goals_done') {
      throw new Error('Invalid share metric.');
    }
    const localToday =
      typeof obj.localToday === 'string' && DATE_RE.test(obj.localToday) ? obj.localToday : undefined;
    return { action: 'saveShareImage', metric, localToday };
  }

  throw new Error('Unsupported Year in Blips action.');
}

export function isValidDashboardSender(
  event: IpcMainInvokeEvent,
  getDashboardWindow: () => BrowserWindow | null
): boolean {
  const dash = getDashboardWindow();
  if (!dash || dash.isDestroyed()) return false;
  if (event.sender.id !== dash.webContents.id) return false;
  const url = event.senderFrame?.url || '';
  return url.startsWith('file://') || url.startsWith('http://localhost:');
}

export async function handleYearInBlipsRequest(
  req: YearInBlipsIpcRequest,
  getDashboardWindow?: () => BrowserWindow | null
): Promise<unknown> {
  if (req.action === 'summary') {
    return await yearActivityAggregator.getHeatmap(
      req.metric || 'focus_minutes',
      req.localToday || getLocalDateString()
    );
  }

  if (req.action === 'dayDetail') {
    return getActivityDayDetail(req.dateStr);
  }

  if (req.action === 'dismissMilestone') {
    const current = getSettings();
    const prev = current.yearInBlips || {
      enabled: true,
      streakThresholdMin: 30,
      shownStreakMilestones: []
    };
    const nextMilestones = Array.from(new Set([...(prev.shownStreakMilestones || []), req.milestone])).slice(0, 10);
    saveSettings({
      yearInBlips: {
        ...prev,
        shownStreakMilestones: nextMilestones
      }
    });
    return { ok: true, shownStreakMilestones: nextMilestones };
  }

  if (req.action === 'saveShareImage') {
    const heatmap = await yearActivityAggregator.getHeatmap(
      req.metric || 'focus_minutes',
      req.localToday || getLocalDateString()
    );
    const shareInput = buildAllowlistedShareCardInput(heatmap);
    const pngBuffer = renderShareCardPng(shareInput);

    const parent = getDashboardWindow?.() || undefined;
    const defaultName = `blip-year-${heatmap.todayDate}.png`;
    const defaultPath = `${app.getPath('pictures')}/${defaultName}`;
    const res = await dialog.showSaveDialog(parent as BrowserWindow, {
      title: 'Save Year in Blips card',
      defaultPath,
      filters: [{ name: 'PNG Image', extensions: ['png'] }]
    });

    if (res.canceled || !res.filePath) {
      return { saved: false, canceled: true } as ShareCardSaveResult;
    }

    fs.writeFileSync(res.filePath, pngBuffer);
    return { saved: true, filePath: res.filePath } as ShareCardSaveResult;
  }

  throw new Error('Unhandled Year in Blips action.');
}
