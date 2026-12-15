import React, { createContext, useContext } from 'react';
import { Check, Sparkles, ArrowRight, CircleCheck, Info } from 'lucide-react';
import { useTriggerAction } from '@openuidev/react-lang';
import { createOpenUiRecapLibrary } from '../../shared/openui/spec';
import { getPetThemeColors } from '../../shared/petPalettes';
import type {
  OpenUiCategoryItem,
  OpenUiGoalItem,
  OpenUiTimelineSegment
} from '../../shared/types';

export interface OpenUiRecapContextValue {
  petId: string;
  savedNextStep: string | null;
}

export const OpenUiRecapThemeContext = createContext<OpenUiRecapContextValue>({
  petId: 'cat',
  savedNextStep: null
});

const CATEGORY_COLORS: Record<string, string> = {
  coding: '#a855f7',
  learning: '#0099ff',
  writing: '#22c55e',
  communication: '#e2e8f0',
  meeting: '#38bdf8',
  entertainment: '#fb923c',
  social: '#f43f5e',
  'browsing-unknown': '#64748b',
  admin: '#737373',
  idle: '#404040',
  unknown: '#52525b'
};

export const openuiRecapLibrary = createOpenUiRecapLibrary<React.ReactNode>({
  RecapHeader: ({ props }) => {
    const { petId } = useContext(OpenUiRecapThemeContext);
    const { accent } = getPetThemeColors(petId);
    return (
      <div
        data-openui-component="RecapHeader"
        className="framer-card-featured"
        style={{
          padding: '18px 22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 'var(--rounded-md)',
              background: 'rgba(5, 5, 7, 0.4)',
              border: `1px solid ${accent}44`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <img
              src={`./assets/pets/${petId || 'cat'}/idle.png`}
              alt={String(props.petName || 'Blip')}
              style={{ width: 40, height: 40, imageRendering: 'pixelated' }}
            />
          </div>
          <div>
            <div className="caption-text" style={{ marginBottom: 3 }}>
              {String(props.dateLabel || '')}
            </div>
            <div className="headline-sm">
              {String(props.petName || 'Blip')}&apos;s Session Summary
            </div>
          </div>
        </div>

        <span
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: 'var(--ink)',
            background: 'var(--canvas)',
            border: '1px solid var(--hairline-soft)',
            borderRadius: 'var(--rounded-pill)',
            padding: '5px 12px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7
          }}
        >
          <span
            aria-hidden
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: accent
            }}
          />
          Mood · {String(props.mood || 'Steady')}
        </span>
      </div>
    );
  },

  StatTile: ({ props }) => {
    const { petId } = useContext(OpenUiRecapThemeContext);
    const { accent } = getPetThemeColors(petId);
    const valStr = props.value === null || props.value === undefined ? '0' : String(props.value);
    const isScoreTile = String(props.label || '').toLowerCase().includes('score');
    return (
      <div
        data-openui-component="StatTile"
        className="framer-card"
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          minWidth: 0
        }}
      >
        <div className="caption-text" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {isScoreTile ? (
            <span
              aria-hidden
              style={{ width: 6, height: 6, borderRadius: '50%', background: accent, flexShrink: 0 }}
            />
          ) : null}
          <span>{String(props.label || '')}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 8 }}>
          <span className="display-lg tnum" style={isScoreTile ? { color: accent } : undefined}>
            {valStr}
          </span>
          {props.unit ? (
            <span
              className="tnum"
              style={{ fontSize: 15, fontWeight: 500, color: 'var(--ink-muted)' }}
            >
              {String(props.unit)}
            </span>
          ) : null}
        </div>
        {props.trend ? (
          <div className="caption-text" style={{ marginTop: 6 }}>
            {String(props.trend)}
          </div>
        ) : null}
      </div>
    );
  },

  FocusTimeline: ({ props }) => {
    const rawSegs: OpenUiTimelineSegment[] = Array.isArray(props.segments) ? props.segments : [];
    const total = rawSegs.reduce((sum, s) => sum + (Number(s?.minutes) || 0), 0);
    return (
      <div data-openui-component="FocusTimeline" className="framer-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 className="headline-sm">Focus Distribution</h3>
          <span className="caption-text tnum">{total}m top apps</span>
        </div>
        {rawSegs.length === 0 ? (
          <div className="caption-text" style={{ padding: '12px 0' }}>
            No focused sessions recorded for this day.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                display: 'flex',
                height: 8,
                borderRadius: 'var(--rounded-pill)',
                overflow: 'hidden',
                background: 'var(--canvas)',
                gap: 2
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
                      background: color,
                      borderRadius: 'var(--rounded-pill)'
                    }}
                  />
                );
              })}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {rawSegs.slice(0, 6).map((seg, idx) => (
                <span
                  key={`${seg.label}-chip-${idx}`}
                  style={{
                    fontSize: 12,
                    color: 'var(--ink)',
                    background: 'var(--canvas)',
                    border: '1px solid var(--hairline-soft)',
                    borderRadius: 'var(--rounded-pill)',
                    padding: '4px 10px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: CATEGORY_COLORS[seg.category] || '#a855f7'
                    }}
                  />
                  <span style={{ fontWeight: 500 }}>{String(seg.label)}</span>
                  <span className="caption-text tnum">{Number(seg.minutes) || 0}m</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  },

  CategoryBars: ({ props }) => {
    const items: OpenUiCategoryItem[] = Array.isArray(props.items) ? props.items : [];
    return (
      <div data-openui-component="CategoryBars" className="framer-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 className="headline-sm">Category Breakdown</h3>
          <span className="caption-text">Time share</span>
        </div>
        {items.length === 0 ? (
          <div className="caption-text" style={{ padding: '12px 0' }}>
            No categorized intervals yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {items.map((item, idx) => {
              const cat = String(item.category || 'other');
              const pct = Math.max(0, Math.min(100, Number(item.pct) || 0));
              const mins = Math.max(0, Number(item.minutes) || 0);
              const barColor = CATEGORY_COLORS[cat] || '#64748b';
              return (
                <div
                  key={`${cat}-${idx}`}
                  style={{
                    padding: '10px 0',
                    borderBottom: idx < items.length - 1 ? '1px solid var(--hairline-soft)' : 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: barColor
                        }}
                      />
                      <span style={{ textTransform: 'capitalize', fontWeight: 500, color: 'var(--ink)' }}>
                        {cat}
                      </span>
                    </div>
                    <span className="tnum caption-text">
                      {mins}m · {pct}%
                    </span>
                  </div>
                  <div
                    style={{
                      height: 4,
                      borderRadius: 'var(--rounded-pill)',
                      background: 'var(--canvas)',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(2, pct)}%`,
                        height: '100%',
                        background: barColor,
                        borderRadius: 'var(--rounded-pill)'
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
      <div data-openui-component="GoalChecklist" className="framer-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 className="headline-sm">Daily Goals</h3>
          <span className="caption-text tnum">{goals.filter((g) => g.done).length}/{goals.length} completed</span>
        </div>
        {goals.length === 0 ? (
          <div className="caption-text" style={{ padding: '12px 0' }}>
            No goals pinned for this day.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {goals.map((g, idx) => (
              <div
                key={`goal-${idx}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 2px',
                  borderBottom: idx < goals.length - 1 ? '1px solid var(--hairline-soft)' : 'none',
                  fontSize: 14,
                  fontWeight: 500,
                  color: g.done ? 'var(--ink-muted)' : 'var(--ink)'
                }}
              >
                <div
                  aria-hidden
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 6,
                    border: g.done ? 'none' : '1px solid var(--hairline)',
                    background: g.done ? 'var(--surface-2)' : 'var(--canvas)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  {g.done ? <Check size={13} color="var(--semantic-success)" /> : null}
                </div>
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
    const tone = props.tone === 'win' || props.tone === 'drift' ? props.tone : 'neutral';
    const title = tone === 'win' ? 'Daily Wins' : tone === 'drift' ? 'Attention Traps' : 'Observation';
    return (
      <div data-openui-component="Callout" className="framer-card">
        <h4
          className="headline-sm"
          style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}
        >
          {tone === 'win' ? <Sparkles size={15} color="var(--semantic-success)" /> : null}
          {tone === 'neutral' ? <Info size={15} color="var(--accent-blue)" /> : null}
          {title}
        </h4>
        <p
          className="body-text"
          style={{ color: tone === 'drift' ? 'var(--ink-muted)' : 'var(--ink)', lineHeight: 1.45 }}
        >
          {tone === 'drift' ? '— ' : ''}
          {String(props.text || '')}
        </p>
      </div>
    );
  },

  PetSays: ({ props }) => {
    const { petId } = useContext(OpenUiRecapThemeContext);
    const { accent } = getPetThemeColors(petId);
    return (
      <div
        data-openui-component="PetSays"
        className="framer-card-featured"
        style={{ display: 'flex', alignItems: 'center', gap: 16 }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 'var(--rounded-md)',
            background: 'rgba(5, 5, 7, 0.36)',
            border: `1px solid ${accent}38`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          <img
            src={`./assets/pets/${petId || 'cat'}/celebrate.png`}
            alt="Buddy reaction"
            style={{ width: 46, height: 46, imageRendering: 'pixelated' }}
          />
        </div>
        <div>
          <div className="caption-text" style={{ marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              aria-hidden
              style={{ width: 6, height: 6, borderRadius: '50%', background: accent, flexShrink: 0 }}
            />
            <span>Note from your buddy</span>
          </div>
          <p
            style={{
              fontSize: 15,
              fontWeight: 500,
              letterSpacing: '-0.015em',
              color: 'var(--ink)',
              lineHeight: 1.4
            }}
          >
            &ldquo;{String(props.text || '')}&rdquo;
          </p>
        </div>
      </div>
    );
  },

  NextStepCard: ({ props }) => {
    const triggerAction = useTriggerAction();
    const { savedNextStep } = useContext(OpenUiRecapThemeContext);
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
        className="framer-card"
        style={{
          padding: 24,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 18,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ flex: '1 1 280px' }}>
          <div className="caption-text" style={{ marginBottom: 6 }}>
            One Experiment for Tomorrow
          </div>
          <p style={{ fontSize: 18, fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.35, color: 'var(--ink)' }}>
            {String(props.text || '')}
          </p>
        </div>
        <button
          type="button"
          data-openui-action="SetFirstStep"
          disabled={!props.action && !stepText}
          className={isSaved ? 'btn-secondary' : 'btn-primary'}
          onClick={() => {
            const payload =
              actionObj && (Array.isArray(actionObj.steps) || actionObj.type)
                ? actionObj
                : { type: 'SetFirstStep', params: { stepText: String(stepText).slice(0, 160) } };
            void triggerAction(label, undefined, payload);
          }}
          style={
            isSaved
              ? { borderColor: 'rgba(34, 197, 94, 0.4)', color: 'var(--semantic-success)', flexShrink: 0 }
              : { flexShrink: 0 }
          }
        >
          {isSaved ? <CircleCheck size={14} color="var(--semantic-success)" /> : <ArrowRight size={14} />}
          {isSaved ? 'Saved for tomorrow' : label}
        </button>
      </div>
    );
  },

  RecapLayout: ({ props, renderNode }) => (
    <div
      data-openui-component="RecapLayout"
      style={{ display: 'flex', flexDirection: 'column', gap: 15 }}
    >
      {props.header ? renderNode(props.header) : null}
      {Array.isArray(props.stats) && props.stats.length > 0 ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))',
            gap: 15
          }}
        >
          {props.stats.map((tile: unknown, i: number) => (
            <React.Fragment key={`stat-${i}`}>{renderNode(tile)}</React.Fragment>
          ))}
        </div>
      ) : null}
      {Array.isArray(props.blocks) && props.blocks.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          {props.blocks.map((block: unknown, i: number) => (
            <React.Fragment key={`block-${i}`}>{renderNode(block)}</React.Fragment>
          ))}
        </div>
      ) : null}
    </div>
  )
});
