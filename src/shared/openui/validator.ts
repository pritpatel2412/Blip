import type { ElementNode } from '@openuidev/lang-core';
import type { OpenUiHostBindings } from '../types';
import {
  ALLOWED_OPENUI_COMPONENTS,
  OPENUI_CAPS,
  getHeadlessOpenUiParser
} from './spec';

const ALLOWED_SET = new Set<string>(ALLOWED_OPENUI_COMPONENTS);

const HTML_TAG_RE = /<\s*\/?[a-z!][^>]*>/i;
const URL_RE = /(?:https?:\/\/|javascript:|data:text\/html)/i;
const MD_LINK_RE = /\[[^\]]{1,200}\]\(\s*(?:https?:\/\/|javascript:|data:)[^)]+\)/i;
const DISALLOWED_AT_ACTION_RE = /@(?!SetFirstStep\b)[A-Za-z_][A-Za-z0-9_]*/;
const DISALLOWED_TOOL_RE = /\b(?:Query|Mutation)\s*\(/;
const STATE_ASSIGN_LINE_RE = /^\s*\$[A-Za-z0-9_]+\s*=/m;

export interface OpenUiValidationResult {
  valid: boolean;
  lang: string;
  reason?: string;
}

export function stripOpenUiCodeFences(raw: string): string {
  let text = String(raw || '').trim();
  const fenced = text.match(/^```(?:openui(?:-lang)?|txt)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  if (fenced && fenced[1]) {
    text = fenced[1].trim();
  }
  return text;
}

/**
 * Derives the exact allowlist of numeric values present in host aggregates.
 * Never pulls numbers from untrusted user goal titles so prompt-injected numbers cannot pass.
 */
export function buildAllowedNumbersSet(bindings: OpenUiHostBindings): Set<number> {
  const allowed = new Set<number>();
  const addNum = (n: number) => {
    if (Number.isFinite(n)) {
      allowed.add(n);
    }
  };

  addNum(bindings.$focusMinutes);
  addNum(bindings.$activeMinutes);
  addNum(bindings.$activeHours);
  addNum(Math.floor(bindings.$activeMinutes / 60));
  addNum(bindings.$activeMinutes % 60);
  addNum(bindings.$focusScore);
  addNum(bindings.$longestStreakMin);
  addNum(bindings.$contextSwitches);
  addNum(bindings.$goalProgress);
  addNum(bindings.$goalsDone);
  addNum(bindings.$goalsTotal);
  if (typeof bindings.$meetingMinutes === 'number') addNum(bindings.$meetingMinutes);
  if (typeof bindings.$meetingCount === 'number') addNum(bindings.$meetingCount);

  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bindings.$dateLabel);
  if (dateMatch) {
    addNum(Number(dateMatch[1]));
    addNum(Number(dateMatch[2]));
    addNum(Number(dateMatch[3]));
  }

  for (const label of [bindings.$bestHourLabel, bindings.$worstHourLabel]) {
    const h = Number(String(label || '').split(':')[0]);
    if (Number.isFinite(h)) addNum(h);
  }

  for (const seg of bindings.$timelineSegments || []) {
    addNum(seg.minutes);
  }
  for (const item of bindings.$categoryItems || []) {
    addNum(item.minutes);
    addNum(item.pct);
  }

  return allowed;
}

function assertSafePlainString(text: string, maxLen: number, fieldName: string): string | null {
  if (text.length > maxLen) {
    return `text_cap_exceeded:${fieldName}`;
  }
  if (HTML_TAG_RE.test(text)) {
    return `html_not_allowed:${fieldName}`;
  }
  if (URL_RE.test(text) || MD_LINK_RE.test(text)) {
    return `url_not_allowed:${fieldName}`;
  }
  return null;
}

export function checkNumbersInText(
  text: string,
  allowedNumbers: Set<number>,
  bindings: OpenUiHostBindings,
  isScaleUnit: boolean
): string | null {
  // Exact HH:00 labels matching host best/worst hour are permitted as whole tokens
  let scrubbed = text
    .replace(bindings.$bestHourLabel, ' ')
    .replace(bindings.$worstHourLabel, ' ');

  if (isScaleUnit && (scrubbed.trim() === '/100' || scrubbed.trim() === '%')) {
    return null;
  }

  // Strip "/100" suffix only when attached directly to a valid percentage/score expression
  scrubbed = scrubbed.replace(/(\d+)\s*\/\s*100\b/g, '$1 ');

  const matches = scrubbed.match(/-?\d+(?:\.\d+)?/g);
  if (!matches) return null;

  for (const token of matches) {
    const num = Number(token);
    if (!Number.isFinite(num) || !allowedNumbers.has(num)) {
      return `ungrounded_number:${token}`;
    }
  }
  return null;
}

function isAstCompNode(val: unknown): val is { k: string; name?: string; args?: unknown[]; mappedProps?: Record<string, unknown> } {
  return Boolean(val && typeof val === 'object' && (val as any).k === 'Comp');
}

function isAstStrNode(val: unknown): val is { k: 'Str'; v: string } {
  return Boolean(val && typeof val === 'object' && (val as any).k === 'Str' && typeof (val as any).v === 'string');
}

function isAstNumNode(val: unknown): val is { k: 'Num'; v: number } {
  return Boolean(val && typeof val === 'object' && (val as any).k === 'Num' && typeof (val as any).v === 'number');
}

function isAstStateRef(val: unknown): val is { k: 'StateRef'; n: string } {
  return Boolean(val && typeof val === 'object' && (val as any).k === 'StateRef');
}

export function validateOpenUiProgram(
  rawLang: string,
  bindings: OpenUiHostBindings
): OpenUiValidationResult {
  const cleaned = stripOpenUiCodeFences(rawLang);
  if (!cleaned) {
    return { valid: false, lang: '', reason: 'empty_program' };
  }
  if (cleaned.length > OPENUI_CAPS.MAX_CHARS) {
    return { valid: false, lang: cleaned, reason: 'max_chars_exceeded' };
  }
  if (HTML_TAG_RE.test(cleaned)) {
    return { valid: false, lang: cleaned, reason: 'html_not_allowed' };
  }
  if (URL_RE.test(cleaned) || MD_LINK_RE.test(cleaned)) {
    return { valid: false, lang: cleaned, reason: 'url_not_allowed' };
  }
  if (DISALLOWED_AT_ACTION_RE.test(cleaned)) {
    return { valid: false, lang: cleaned, reason: 'disallowed_action_reference' };
  }
  if (DISALLOWED_TOOL_RE.test(cleaned)) {
    return { valid: false, lang: cleaned, reason: 'disallowed_tool_call' };
  }
  if (STATE_ASSIGN_LINE_RE.test(cleaned)) {
    return { valid: false, lang: cleaned, reason: 'state_assignment_not_allowed' };
  }

  let parsed;
  try {
    parsed = getHeadlessOpenUiParser().parse(cleaned);
  } catch (err: any) {
    return { valid: false, lang: cleaned, reason: `parser_exception:${err?.message || 'unknown'}` };
  }

  if (!parsed.root) {
    return { valid: false, lang: cleaned, reason: 'missing_root' };
  }
  if (parsed.root.typeName !== 'RecapLayout') {
    return { valid: false, lang: cleaned, reason: `invalid_root_type:${parsed.root.typeName}` };
  }
  if (parsed.meta.incomplete) {
    return { valid: false, lang: cleaned, reason: 'incomplete_program' };
  }
  if (parsed.meta.errors.length > 0) {
    return { valid: false, lang: cleaned, reason: `parse_error:${parsed.meta.errors[0].message}` };
  }
  if (parsed.meta.unresolved.length > 0) {
    return { valid: false, lang: cleaned, reason: `unresolved_refs:${parsed.meta.unresolved.join(',')}` };
  }
  if (parsed.meta.statementCount > OPENUI_CAPS.MAX_STATEMENTS) {
    return { valid: false, lang: cleaned, reason: 'statement_cap_exceeded' };
  }

  for (const [varName, declValue] of Object.entries(parsed.stateDeclarations || {})) {
    if (declValue !== null && declValue !== undefined) {
      return { valid: false, lang: cleaned, reason: `state_declaration_forbidden:${varName}` };
    }
  }

  const allowedNumbers = buildAllowedNumbersSet(bindings);
  let nodeCount = 0;
  let failureReason: string | null = null;

  const inspectValue = (val: unknown, componentName: string, propName: string): void => {
    if (failureReason || val === null || val === undefined) return;
    if (isAstStateRef(val)) return;

    if (typeof val === 'string') {
      const cap =
        componentName === 'PetSays' && propName === 'text'
          ? OPENUI_CAPS.MAX_PET_SAYS
          : componentName === 'GoalChecklist'
          ? OPENUI_CAPS.MAX_GOAL_TEXT
          : OPENUI_CAPS.MAX_TEXT_PROP;
      failureReason =
        assertSafePlainString(val, cap, `${componentName}.${propName}`) ||
        checkNumbersInText(val, allowedNumbers, bindings, componentName === 'StatTile' && propName === 'unit');
      return;
    }

    if (typeof val === 'number') {
      if (!Number.isFinite(val) || !allowedNumbers.has(val)) {
        failureReason = `ungrounded_number:${val}`;
      }
      return;
    }

    if (isAstStrNode(val)) {
      inspectValue(val.v, componentName, propName);
      return;
    }
    if (isAstNumNode(val)) {
      inspectValue(val.v, componentName, propName);
      return;
    }

    if (isAstCompNode(val)) {
      if (val.name !== 'SetFirstStep') {
        failureReason = `disallowed_action:${String(val.name || 'unknown')}`;
        return;
      }
      if (val.mappedProps?.stepText !== undefined) {
        inspectValue(val.mappedProps.stepText, 'SetFirstStep', 'stepText');
      }
      if (Array.isArray(val.args)) {
        for (const arg of val.args) inspectValue(arg, 'SetFirstStep', 'arg');
      }
      return;
    }

    if (Array.isArray(val)) {
      for (const item of val) {
        if (item && typeof item === 'object' && (item as any).type === 'element') continue;
        inspectValue(item, componentName, propName);
      }
      return;
    }

    if (typeof val === 'object' && (val as any).type !== 'element') {
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        inspectValue(v, componentName, `${propName}.${k}`);
      }
    }
  };

  const visitElementTree = (node: ElementNode) => {
    if (failureReason) return;
    nodeCount++;
    if (nodeCount > OPENUI_CAPS.MAX_NODES) {
      failureReason = 'node_cap_exceeded';
      return;
    }
    if (!ALLOWED_SET.has(node.typeName)) {
      failureReason = `disallowed_component:${node.typeName}`;
      return;
    }
    for (const [propName, propVal] of Object.entries(node.props || {})) {
      inspectValue(propVal, node.typeName, propName);
      if (failureReason) return;
      if (propVal && typeof propVal === 'object' && (propVal as any).type === 'element') {
        visitElementTree(propVal as ElementNode);
      } else if (Array.isArray(propVal)) {
        for (const item of propVal) {
          if (item && typeof item === 'object' && (item as any).type === 'element') {
            visitElementTree(item as ElementNode);
          }
        }
      }
    }
  };

  visitElementTree(parsed.root);

  if (failureReason) {
    return { valid: false, lang: cleaned, reason: failureReason };
  }

  return { valid: true, lang: cleaned };
}
