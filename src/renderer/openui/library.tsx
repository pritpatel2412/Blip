import React, { createContext, useContext } from 'react';
import { Check, Sparkles, AlertTriangle, Info, ArrowRight, CircleCheck } from 'lucide-react';
import { useTriggerAction } from '@openuidev/react-lang';
import { createOpenUiRecapLibrary } from '../../shared/openui/spec';
import { getPetHeatmapPalette } from '../../main/activity/levels';
import type {
  OpenUiCategoryItem,
  OpenUiGoalItem,
  OpenUiTimelineSegment
} from '../../shared/types';

export interface OpenUiRecapContextValue {
  petId: string;
  accent: string;
  savedNextStep: string | null;
}

export const OpenUiRecapThemeContext = createContext<OpenUiRecapContextValue>({
  petId: 'cat',
  accent: '#FF6B4A',
  savedNextStep: null
});

const CATEGORY_COLORS: Record<string, string> = {
  coding: '#a855f7',
  learning: '#0099ff',
  writing: '#22c55e',
  communication: '#e2e8f0',
  entertainment: '#fb923c',
  social: '#f43f5e',
  'browsing-unknown': '#64748b',
  admin: '#737373',
  idle: '#404040',
  unknown: '#52525b'
};

export function useRecapPalette(petId: string) {
  return getPetHeatmapPalette(petId || 'cat');
}

const PIXEL_CARD: React.CSSProperties = {
  background: '#111114',
  border: '1px solid #262630',
  borderRadius: 10,
  boxShadow: '0 4px 0 rgba(0, 0, 0, 0.45)'
};

export const openuiRecapLibrary = createOpenUiRecapLibrary<React.ReactNode>({
  RecapHeader: ({ props }) => {
    const { petId, accent } = useContext(OpenUiRecapThemeContext);
    return (
      <div
        data-openui-component="RecapHeader"
        style={{
          ...PIXEL_CARD,
          padding: '14px 18px',
          borderTop: `3px solid ${accent}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 8,
              background: '#1a1a1f',
              border: `1px solid ${accent}66`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <img
              src={`./assets/pets/${petId || 'cat'}/idle.png`}
              alt={String(props.petName || 'Blip')}
              style={{ width: 32, height: 32, imageRendering: 'pixelated' }}
            />
          </div>
          <div>
            <div style={{ fontSize: 12, color: '#a1a1aa', fontWeight: 500 }}>
              {String(props.dateLabel || '')}
            </div>
            <h3 style={{ fontSize: 18, fontWeight: 600, color: '#F6F3EE', letterSpacing: '-0.02em' }}>
              {String(props.petName || 'Blip')}&apos;s Daily Recap
            </h3>
          </div>
        </div>
        <span
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: '#F6F3EE',
            background: '#1a1a1f',
            border: `1px solid ${accent}88`,
            borderRadius: 999,
            padding: '5px 12px'
          }}
        >
          Mood · {String(props.mood || 'Steady')}
        </span>
      </div>
    );
  },

  StatTile: ({ props }) => {
    const { accent } = useContext(OpenUiRecapThemeContext);
    const valStr = props.value === null || props.value === undefined ? '0' : String(props.value);
    return (
      <div
        data-openui-component="StatTile"
        style={{
          ...PIXEL_CARD,
          padding: '12px 14px',
          borderBottom: `2px solid ${accent}88`,
          minWidth: 0
        }}
      >
        <div style={{ fontSize: 12, color: '#a1a1aa', marginBottom: 6 }}>
          {String(props.label || '')}
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
          <span
            className="tnum"
            style={{ fontSize: 26, fontWeight: 700, color: '#F6F3EE', letterSpacing: '-0.03em' }}
          >
            {valStr}
          </span>
          {props.unit ? (
            <span style={{ fontSize: 12, color: accent, fontWeight: 600 }}>
              {String(props.unit)}
            </span>
          ) : null}
        </div>
        {props.trend ? (
          <div style={{ fontSize: 12, color: '#a1a1aa', marginTop: 4 }}>{String(props.trend)}</div>
        ) : null}
      </div>
    );
  },

  FocusTimeline: ({ props }) => {
    const rawSegs: OpenUiTimelineSegment[] = Array.isArray(props.segments) ? props.segments : [];
    const total = rawSegs.reduce((sum, s) => sum + (Number(s?.minutes) || 0), 0);
    return (
      <div data-openui-component="FocusTimeline" style={{ ...PIXEL_CARD, padding: '14px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#F6F3EE' }}>Focus Distribution</span>
          <span className="tnum" style={{ fontSize: 12, color: '#a1a1aa' }}>
            {total}m tracked across top apps
          </span>
        </div>
        {rawSegs.length === 0 ? (
          <div style={{ fontSize: 13, color: '#a1a1aa' }}>No focused sessions recorded for this day.</div>
        ) : (
          <>
            <div
              style={{
                display: 'flex',
                gap: 3,
                height: 14,
                borderRadius: 4,
                overflow: 'hidden',
                background: '#1a1a1f',
                padding: 2
              }}
            >
              {rawSegs.map((seg, idx) => {
                const mins = Math.max(1, Number(seg.minutes) || 1);
                const pct = total > 0 ? Math.max(4, (mins / total) * 100) : 100 / rawSegs.length;
                const color = CATEGORY_COLORS[seg.category] || '#a855f7';
                return (
                  <div
                    key={`${seg.label}-${idx}`}
                    title={`${seg.label}: ${mins}m`}
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      borderRadius: 2,
                      background: color
                    }}
                  />
                );
              })}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {rawSegs.slice(0, 6).map((seg, idx) => (
                <span
                  key={`${seg.label}-chip-${idx}`}
                  style={{
                    fontSize: 12,
                    color: '#e4e4e7',
                    background: '#1a1a1f',
                    border: '1px solid #262630',
                    borderRadius: 6,
                    padding: '4px 8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 2,
                      background: CATEGORY_COLORS[seg.category] || '#a855f7'
                    }}
                  />
                  <span>{String(seg.label)}</span>
                  <span className="tnum" style={{ color: '#a1a1aa' }}>
                    {Number(seg.minutes) || 0}m
                  </span>
                </span>
              ))}
            </div>
          </>
        )}
      </div>
    );
  },

  CategoryBars: ({ props }) => {
    const items: OpenUiCategoryItem[] = Array.isArray(props.items) ? props.items : [];
    return (
      <div data-openui-component="CategoryBars" style={{ ...PIXEL_CARD, padding: '14px 16px' }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#F6F3EE', marginBottom: 10 }}>
          Category Breakdown
        </div>
        {items.length === 0 ? (
          <div style={{ fontSize: 13, color: '#a1a1aa' }}>No categorized intervals yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {items.map((item, idx) => {
              const cat = String(item.category || 'other');
              const pct = Math.max(0, Math.min(100, Number(item.pct) || 0));
              const mins = Math.max(0, Number(item.minutes) || 0);
              const barColor = CATEGORY_COLORS[cat] || '#64748b';
              return (
                <div key={`${cat}-${idx}`} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: '#F6F3EE', textTransform: 'capitalize', fontWeight: 500 }}>
                      {cat}
                    </span>
                    <span className="tnum" style={{ color: '#a1a1aa' }}>
                      {mins}m · {pct}%
                    </span>
                  </div>
                  <div style={{ height: 7, borderRadius: 3, background: '#1a1a1f', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.max(2, pct)}%`,
                        height: '100%',
                        background: barColor,
                        borderRadius: 3
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  },

  GoalChecklist: ({ props }) => {
    const goals: OpenUiGoalItem[] = Array.isArray(props.goals) ? props.goals : [];
    return (
      <div data-openui-component="GoalChecklist" style={{ ...PIXEL_CARD, padding: '14px 16px' }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#F6F3EE', marginBottom: 10 }}>
          Daily Goals (Read-only)
        </div>
        {goals.length === 0 ? (
          <div style={{ fontSize: 13, color: '#a1a1aa' }}>No goals pinned for this day.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {goals.map((g, idx) => (
              <div
                key={`goal-${idx}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: 13,
                  color: g.done ? '#a1a1aa' : '#F6F3EE'
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 4,
                    border: `1px solid ${g.done ? '#22c55e' : '#3f3f46'}`,
                    background: g.done ? 'rgba(34, 197, 94, 0.16)' : '#1a1a1f',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  {g.done ? <Check size={12} color="#22c55e" /> : null}
                </span>
                <span style={{ textDecoration: g.done ? 'line-through' : 'none' }}>
                  {String(g.text || '')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  },

  Callout: ({ props }) => {
    const { accent } = useContext(OpenUiRecapThemeContext);
    const tone = props.tone === 'win' || props.tone === 'drift' ? props.tone : 'neutral';
    const toneColor = tone === 'win' ? '#22c55e' : tone === 'drift' ? '#fb923c' : accent;
    const toneLabel = tone === 'win' ? 'Win' : tone === 'drift' ? 'Focus Drift' : 'Note';
    const Icon = tone === 'win' ? Sparkles : tone === 'drift' ? AlertTriangle : Info;
    return (
      <div
        data-openui-component="Callout"
        style={{
          ...PIXEL_CARD,
          borderLeft: `4px solid ${toneColor}`,
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: 10
        }}
      >
        <Icon size={16} color={toneColor} style={{ marginTop: 2, flexShrink: 0 }} />
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: toneColor, marginBottom: 3 }}>
            {toneLabel}
          </div>
          <div style={{ fontSize: 14, color: '#F6F3EE', lineHeight: 1.45 }}>
            {String(props.text || '')}
          </div>
        </div>
      </div>
    );
  },

  PetSays: ({ props }) => {
    const { petId, accent } = useContext(OpenUiRecapThemeContext);
    return (
      <div
        data-openui-component="PetSays"
        style={{
          ...PIXEL_CARD,
          borderColor: `${accent}55`,
          background: '#16161c',
          padding: '14px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: 14
        }}
      >
        <img
          src={`./assets/pets/${petId || 'cat'}/celebrate.png`}
          alt="Buddy reaction"
          style={{ width: 48, height: 48, imageRendering: 'pixelated', flexShrink: 0 }}
        />
        <div>
          <div style={{ fontSize: 12, color: accent, fontWeight: 600, marginBottom: 4 }}>
            Note from your buddy
          </div>
          <p style={{ fontSize: 14, fontWeight: 500, color: '#F6F3EE', lineHeight: 1.45 }}>
            &ldquo;{String(props.text || '')}&rdquo;
          </p>
        </div>
      </div>
    );
  },

  NextStepCard: ({ props }) => {
    const triggerAction = useTriggerAction();
    const { accent, savedNextStep } = useContext(OpenUiRecapThemeContext);
    const label = String(props.actionLabel || "Set as tomorrow's first step");
    const actionObj = props.action as any;
    const stepText =
      actionObj?.steps?.[0]?.params?.stepText ||
      actionObj?.params?.stepText ||
      String(props.text || '');
    const isSaved = Boolean(savedNextStep && (savedNextStep === String(props.text) || savedNextStep === String(stepText)));

    return (
      <div
        data-openui-component="NextStepCard"
        style={{
          ...PIXEL_CARD,
          borderColor: `${accent}66`,
          padding: '14px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ flex: '1 1 260px' }}>
          <div style={{ fontSize: 12, color: '#a1a1aa', marginBottom: 4 }}>
            Tomorrow&apos;s First Experiment
          </div>
          <div style={{ fontSize: 14, fontWeight: 600, color: '#F6F3EE', lineHeight: 1.4 }}>
            {String(props.text || '')}
          </div>
        </div>
        <button
          type="button"
          data-openui-action="SetFirstStep"
          disabled={!props.action && !stepText}
          onClick={() => {
            const payload =
              actionObj && (Array.isArray(actionObj.steps) || actionObj.type)
                ? actionObj
                : { type: 'SetFirstStep', params: { stepText: String(stepText).slice(0, 160) } };
            void triggerAction(label, undefined, payload);
          }}
          style={{
            background: isSaved ? '#163322' : accent,
            color: isSaved ? '#86efac' : '#050507',
            border: isSaved ? '1px solid #22c55e' : 'none',
            borderRadius: 999,
            padding: '8px 14px',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            flexShrink: 0
          }}
        >
          {isSaved ? <CircleCheck size={14} /> : <ArrowRight size={14} />}
          {isSaved ? 'Saved for tomorrow' : label}
        </button>
      </div>
    );
  },

  RecapLayout: ({ props, renderNode }) => (
    <div
      data-openui-component="RecapLayout"
      style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
    >
      {props.header ? renderNode(props.header) : null}
      {Array.isArray(props.stats) && props.stats.length > 0 ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))',
            gap: 10
          }}
        >
          {props.stats.map((tile: unknown, i: number) => (
            <React.Fragment key={`stat-${i}`}>{renderNode(tile)}</React.Fragment>
          ))}
        </div>
      ) : null}
      {Array.isArray(props.blocks) && props.blocks.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {props.blocks.map((block: unknown, i: number) => (
            <React.Fragment key={`block-${i}`}>{renderNode(block)}</React.Fragment>
          ))}
        </div>
      ) : null}
    </div>
  )
});
