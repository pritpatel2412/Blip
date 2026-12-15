import type { DailySummaryData, OpenUiHostBindings } from '../types';
import { OPENUI_CAPS } from './spec';
import { buildAllowedNumbersSet, checkNumbersInText } from './validator';

function pickGroundedPlainText(
  candidate: string | undefined,
  safeFallback: string,
  bindings: OpenUiHostBindings,
  allowedNumbers: Set<number>,
  maxLen: number
): string {
  const cleanCandidate = escapeOpenUiString(candidate || '', maxLen);
  if (cleanCandidate && checkNumbersInText(cleanCandidate, allowedNumbers, bindings, false) === null) {
    return cleanCandidate;
  }
  return escapeOpenUiString(safeFallback, maxLen);
}

export function escapeOpenUiString(raw: string, maxLen: number = OPENUI_CAPS.MAX_TEXT_PROP): string {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .trim()
    .slice(0, maxLen);
}

export type DayProfileShape = 'light-day' | 'deep-focus' | 'high-switch' | 'balanced';

export function classifyDayProfileShape(bindings: OpenUiHostBindings): DayProfileShape {
  if (bindings.$activeMinutes < 15) return 'light-day';
  if (bindings.$focusScore >= 75 || bindings.$longestStreakMin >= 45) return 'deep-focus';
  if (bindings.$contextSwitches >= 35) return 'high-switch';
  return 'balanced';
}

export interface PlainSummaryNotes {
  wins?: string[];
  time_sinks?: string[];
  one_experiment_for_tomorrow?: string;
  pet_message?: string;
}

/**
 * Generates a deterministic, layout-adaptive OpenUI Lang recap strictly bound to host $variables.
 * Used when offline, key missing, rate-limited, timed out, or on any LLM validation failure.
 */
export function buildDeterministicOpenUiRecap(
  bindings: OpenUiHostBindings,
  plainNotes?: PlainSummaryNotes
): string {
  const shape = classifyDayProfileShape(bindings);
  const allowedNumbers = buildAllowedNumbersSet(bindings);

  const topWin = pickGroundedPlainText(
    plainNotes?.wins?.[0],
    shape === 'deep-focus'
      ? 'Sustained a strong focus rhythm across your main work blocks.'
      : 'Steady progress logged across your active sessions today.',
    bindings,
    allowedNumbers,
    240
  );
  const driftNote = pickGroundedPlainText(
    plainNotes?.time_sinks?.[0],
    'Frequent context switches split deep focus windows during parts of the day.',
    bindings,
    allowedNumbers,
    240
  );
  const petBubble = pickGroundedPlainText(
    plainNotes?.pet_message,
    shape === 'light-day'
      ? 'Quiet day on the desk — rest well and start fresh whenever you are ready.'
      : 'You showed up today. Rest up and let us keep tomorrow calm and steady.',
    bindings,
    allowedNumbers,
    OPENUI_CAPS.MAX_PET_SAYS
  );
  const nextExperiment = pickGroundedPlainText(
    plainNotes?.one_experiment_for_tomorrow,
    'Start tomorrow with one uninterrupted deep-focus block on your top priority.',
    bindings,
    allowedNumbers,
    220
  );
  const actionStep = escapeOpenUiString(nextExperiment, OPENUI_CAPS.MAX_GOAL_TEXT);

  const lines: string[] = [];
  const meetingMinutes = Math.max(0, Math.round(bindings.$meetingMinutes || 0));
  const meetingCount = Math.max(0, Math.round(bindings.$meetingCount || 0));
  const hasMeetings = meetingMinutes > 0;
  const blockIds: string[] = [];
  const statIds =
    shape === 'light-day'
      ? ['s1', 's2']
      : shape === 'high-switch'
      ? ['s_sw', 's1', 's2', 's4']
      : ['s1', 's2', 's3', 's4'];

  if (shape === 'light-day') {
    blockIds.push(
      'c_light',
      ...(hasMeetings ? ['c_meet'] : []),
      ...(bindings.$goalsTotal > 0 ? ['goals1'] : []),
      'p1',
      'next1'
    );
  } else if (shape === 'deep-focus') {
    blockIds.push(
      ...(bindings.$timelineSegments.length > 0 ? ['tl1'] : []),
      ...(hasMeetings ? ['c_meet'] : []),
      ...(bindings.$categoryItems.length > 0 ? ['bars1'] : []),
      ...(bindings.$goalsTotal > 0 ? ['goals1'] : []),
      'c_win',
      'p1',
      'next1'
    );
  } else if (shape === 'high-switch') {
    blockIds.push(
      'c_drift',
      ...(hasMeetings ? ['c_meet'] : []),
      ...(bindings.$categoryItems.length > 0 ? ['bars1'] : []),
      ...(bindings.$timelineSegments.length > 0 ? ['tl1'] : []),
      ...(bindings.$goalsTotal > 0 ? ['goals1'] : []),
      'p1',
      'next1'
    );
  } else {
    blockIds.push(
      ...(bindings.$timelineSegments.length > 0 ? ['tl1'] : []),
      ...(hasMeetings ? ['c_meet'] : []),
      ...(bindings.$categoryItems.length > 0 ? ['bars1'] : []),
      ...(bindings.$goalsTotal > 0 ? ['goals1'] : []),
      'c_win',
      'c_drift',
      'p1',
      'next1'
    );
  }

  lines.push(`root = RecapLayout(hdr, [${statIds.join(', ')}], [${blockIds.join(', ')}])`);
  lines.push('hdr = RecapHeader($petName, $petMood, $dateLabel)');

  if (shape === 'light-day') {
    lines.push('s1 = StatTile("Active Time", $activeMinutes, "min")');
    lines.push('s2 = StatTile("Goals Done", $goalsDone, "goals")');
    lines.push('c_light = Callout("neutral", "Light activity logged today. Take a cozy breather and pick one gentle goal for tomorrow.")');
  } else {
    if (statIds.includes('s_sw')) {
      lines.push('s_sw = StatTile("Context Switches", $contextSwitches, "switches")');
    }
    lines.push('s1 = StatTile("Focus Score", $focusScore, "/100")');
    lines.push('s2 = StatTile("Focused Time", $focusMinutes, "min")');
    if (statIds.includes('s3')) {
      lines.push('s3 = StatTile("Best Streak", $longestStreakMin, "min")');
    }
    if (statIds.includes('s4')) {
      lines.push('s4 = StatTile("Goal Progress", $goalProgress, "%")');
    }
  }

  if (blockIds.includes('tl1')) {
    lines.push('tl1 = FocusTimeline($timelineSegments)');
  }
  if (blockIds.includes('bars1')) {
    lines.push('bars1 = CategoryBars($categoryItems)');
  }
  if (blockIds.includes('goals1')) {
    lines.push('goals1 = GoalChecklist($goals)');
  }
  if (blockIds.includes('c_win')) {
    lines.push(`c_win = Callout("win", "${topWin}")`);
  }
  if (blockIds.includes('c_meet')) {
    const plural = meetingCount === 1 ? 'session' : 'sessions';
    lines.push(`c_meet = Callout("neutral", "Meetings: ${meetingMinutes} min (${meetingCount} ${plural}) kept neutral toward goals.")`);
  }
  if (blockIds.includes('c_drift')) {
    lines.push(`c_drift = Callout("drift", "${driftNote}")`);
  }

  lines.push(`p1 = PetSays("${petBubble}")`);
  lines.push(
    `next1 = NextStepCard("${nextExperiment}", "Set as tomorrow's first step", @SetFirstStep("${actionStep}"))`
  );

  return lines.join('\n');
}

export function buildDeterministicPlainSummaryFromBindings(
  bindings: OpenUiHostBindings,
  base: DailySummaryData
): DailySummaryData {
  return {
    ...base,
    openui: {
      lang: buildDeterministicOpenUiRecap(bindings, base),
      hostBindings: bindings,
      sourceHash: '',
      status: 'fallback',
      fallbackReason: 'deterministic_template',
      generatedAtTs: Date.now()
    }
  };
}
