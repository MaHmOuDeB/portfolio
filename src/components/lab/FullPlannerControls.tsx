'use client';

// The client side of the full planner that the page loads at once, kept small (no statistics):
// - LabPlannerIsland is the Lab's lazy island (one Figure, three sliders and Reset, no unit toggle),
//   and LabPlannerControls its control row, with InertLabPlannerControls the preview's copy.
// - FullPlannerIsland is the Retention page's lazy paired island. Its code (the URL hooks, the statistics, both
//   Figures) is fetched only when the loader renders it: on intent, or right after hydration for a
//   shared URL with keys of either Figure.
// - SizingControls and DurationControls are the two control rows, each in a group named by its
//   Figure's title, shared by the island and the preview. The Inert copies are the preview's, with
//   handlers that do nothing, so nothing moves when the island replaces the preview. Every control
//   has the same id in both (`<figure id>-baseline`, `-rise`, `-mode-<unit>`, `-traffic`, `-reset`),
//   so the loader hands a keyboard visitor's focus from the preview's control to the island's.
//
// The rise is shown in points or as a percent of the baseline. In percent the slider and its number
// input step on the integer-point grid: one step is one whole point, shown as its percent of the
// baseline, so the slider's own snapping can never show an effect between two points. Both rows
// report the rise in whole points.
//
// `faultAfterChange` is a test seam, only ever forwarded here, never set; only a test host sets it.
import { lazy } from 'react';
import { ResetButton } from '@/components/kit/ResetButton';
import { Segmented } from '@/components/kit/Segmented';
import { Slider } from '@/components/kit/Slider';
import { formatNumber } from '@/lib/figure/format';
import { fill } from '@/lib/i18n/template';
import {
  DURATION_SCHEMA,
  FULL_PLAN_SCHEMA,
  FULL_PLANNER_REFS,
  PLANNER_NOUN,
  countText,
  percentText,
  pointsText,
  relativePercent,
  relativeSliderBounds,
  relativeText,
  riseText,
  risePointsFromRelative,
  upText,
  type FullPlanValues,
  type LabPlanValues,
  type MdeMode,
  type PlannerContext,
} from '@/lib/lab/full-planner-values';
import { riseMax, targetRate } from '@/lib/lab/planner-values';
import { plural } from '@/lib/lab/text-common';
import { EN_PLANNER, type PlannerText } from '@/lib/lab/text-planner';
import { CONTROL_ROW, CONTROL_ROW_RESET } from '../figures/control-row';
import type { FullPlannerClientProps } from './FullPlannerClient';
import type { LabPlannerClientProps } from './LabPlannerClient';

const LazyFullPlanner = lazy(() => import('./FullPlannerClient'));
const LazyLabPlanner = lazy(() => import('./LabPlannerClient'));

export function FullPlannerIsland(props: FullPlannerClientProps) {
  return <LazyFullPlanner {...props} />;
}

export function LabPlannerIsland(props: LabPlannerClientProps) {
  return <LazyLabPlanner {...props} />;
}

// From lg each slider is 240 px, so the Lab's three sliders and Reset share one row at 1024 and 1440.
const SLIDER = 'w-full xs:w-72 lg:w-60';

// The baseline is a proportion in the URL and the views, but its number box takes whole percents,
// as its label and readout say: typing "30" means 30%. The Slider works in percent and the caller
// divides by 100.
const toPercent = (share: number) => Math.round(share * 100);
const BASELINE_PERCENT = {
  min: toPercent(FULL_PLAN_SCHEMA.baseline.min),
  max: toPercent(FULL_PLAN_SCHEMA.baseline.max),
  step: toPercent(FULL_PLAN_SCHEMA.baseline.step),
};

const modeOptions = (text: PlannerText): readonly { value: MdeMode; label: string }[] => [
  { value: 'absolute', label: text.controls.modePoints },
  { value: 'relative', label: text.controls.modeRelative },
];

export type SizingControlsProps = {
  id: string;
  /** Sets the controls' words; the Lab's by default. */
  context?: PlannerContext;
  /** Normalized values. */
  values: FullPlanValues;
  onBaseline: (baseline: number) => void;
  onBaselineCommit: (baseline: number) => void;
  /** The rise in whole points, whatever unit it is shown in. */
  onRise: (risePoints: number) => void;
  onRiseCommit: (risePoints: number) => void;
  onMode: (mode: MdeMode) => void;
  onReset: () => void;
  /** The controls' words; English when absent. */
  text?: PlannerText;
};

export function SizingControls({
  id,
  context = 'hypothetical',
  values,
  onBaseline,
  onBaselineCommit,
  onRise,
  onRiseCommit,
  onMode,
  onReset,
  text = EN_PLANNER,
}: SizingControlsProps) {
  const { baseline } = values;
  const relative = values.mode === 'relative';
  // The slider's value and range in the shown unit; the rise is reported back in whole points.
  const bounds = relative ? relativeSliderBounds(baseline) : { min: FULL_PLAN_SCHEMA.risePoints.min, max: riseMax(baseline), step: FULL_PLAN_SCHEMA.risePoints.step };
  const shown = relative ? relativePercent(baseline, values.risePoints) : values.risePoints;
  const toPoints = (v: number) => (relative ? risePointsFromRelative(baseline, v) : v);
  const words = text.context[context];
  const c = text.controls;
  return (
    <div role="group" aria-labelledby={`${id}-title`} data-planner-controls="" className={CONTROL_ROW}>
      <div className={SLIDER}>
        <Slider
          id={`${id}-baseline`}
          label={words.baseline}
          {...BASELINE_PERCENT}
          value={toPercent(baseline)}
          onChange={(v) => onBaseline(v / 100)}
          onCommit={(v) => onBaselineCommit(v / 100)}
          valueText={(v) => fill(c.baselineValue, { value: percentText(v / 100, text) })}
          readout={
            words.baselineHint
              ? (v) => fill(c.baselineHinted, { value: percentText(v / 100, text), hint: words.baselineHint })
              : (v) => percentText(v / 100, text)
          }
          numberLabel={fill(c.numberPercent, { label: words.baseline })}
          refs={FULL_PLANNER_REFS}
          text={text.kit.slider}
        />
      </div>
      <div className={SLIDER}>
        <Slider
          id={`${id}-rise`}
          label={words.rise}
          // The schema allows up to 30 points; the slider stops where the target would pass 99%.
          {...bounds}
          value={shown}
          onChange={(v) => onRise(toPoints(v))}
          onCommit={(v) => onRiseCommit(toPoints(v))}
          valueText={(v) => {
            const points = toPoints(v);
            return fill(c.riseTo, {
              rise: riseText({ baseline, risePoints: points, mode: values.mode }, text),
              target: percentText(targetRate(baseline, points), text),
            });
          }}
          readout={(v) => (relative ? fill(text.ofBaselineShort, { value: relativeText(v, text) }) : pointsText(v, text))}
          // In percent the value is a whole point's share of the baseline (17.2413...): the number
          // input shows it to one decimal, as the readout does. Points are whole numbers already.
          numberText={relative ? (v) => formatNumber(v, 1) : undefined}
          numberLabel={fill(relative ? c.numberRelative : c.numberPoints, { label: words.rise })}
          refs={FULL_PLANNER_REFS}
          text={text.kit.slider}
        />
      </div>
      <Segmented name={`${id}-mode`} legend={c.modeLegend} options={modeOptions(text)} value={values.mode} onChange={onMode} />
      <div className={CONTROL_ROW_RESET}>
        <ResetButton id={`${id}-reset`} onReset={onReset} label={text.kit.reset} />
      </div>
    </div>
  );
}

export type DurationControlsProps = {
  id: string;
  context: PlannerContext;
  /** The control's label, from the copy (passed in, so this file loads no copy or facts). */
  label: string;
  /** Normalized traffic. */
  traffic: number;
  onTraffic: (traffic: number) => void;
  onTrafficCommit: (traffic: number) => void;
  onReset: () => void;
  /** The controls' words; English when absent. */
  text?: PlannerText;
};

export function DurationControls({ id, context, label, traffic, onTraffic, onTrafficCommit, onReset, text = EN_PLANNER }: DurationControlsProps) {
  const noun = PLANNER_NOUN[context];
  const locale = text.kit.locale;
  return (
    <div role="group" aria-labelledby={`${id}-title`} data-planner-controls="" className={CONTROL_ROW}>
      <div className={SLIDER}>
        <Slider
          id={`${id}-traffic`}
          label={label}
          {...DURATION_SCHEMA.traffic}
          value={traffic}
          onChange={onTraffic}
          onCommit={onTrafficCommit}
          valueText={(v) => fill(text.controls.trafficNoun, { n: formatNumber(v, 0, { locale }), noun: plural(v, text.nouns[noun]) })}
          readout={(v) => fill(text.controls.perDay, { n: formatNumber(v, 0, { locale }) })}
          refs={FULL_PLANNER_REFS}
          text={text.kit.slider}
        />
      </div>
      <div className={CONTROL_ROW_RESET}>
        <ResetButton id={`${id}-reset`} onReset={onReset} label={text.kit.reset} />
      </div>
    </div>
  );
}

export type LabPlannerControlsProps = {
  id: string;
  /** Normalized values. */
  values: LabPlanValues;
  onBaseline: (baseline: number) => void;
  onBaselineCommit: (baseline: number) => void;
  onRise: (risePoints: number) => void;
  onRiseCommit: (risePoints: number) => void;
  onTraffic: (traffic: number) => void;
  onTrafficCommit: (traffic: number) => void;
  onReset: () => void;
  /** The controls' words; English when absent. */
  text?: PlannerText;
};

/** The Lab's one control row: the rate today, the smallest rise worth acting on, the traffic, Reset. */
export function LabPlannerControls({
  id,
  values,
  onBaseline,
  onBaselineCommit,
  onRise,
  onRiseCommit,
  onTraffic,
  onTrafficCommit,
  onReset,
  text = EN_PLANNER,
}: LabPlannerControlsProps) {
  const locale = text.kit.locale;
  const { baseline } = values;
  const words = text.context.hypothetical;
  const c = text.controls;
  return (
    <div role="group" aria-labelledby={`${id}-title`} data-planner-controls="" className={CONTROL_ROW}>
      <div className={SLIDER}>
        <Slider
          id={`${id}-baseline`}
          label={words.baseline}
          {...BASELINE_PERCENT}
          value={toPercent(baseline)}
          onChange={(v) => onBaseline(v / 100)}
          onCommit={(v) => onBaselineCommit(v / 100)}
          valueText={(v) => fill(c.baselineHinted, { value: percentText(v / 100, text), hint: words.baselineHint })}
          readout={(v) => fill(c.baselineHinted, { value: percentText(v / 100, text), hint: words.baselineHint })}
          numberLabel={fill(c.numberPercent, { label: words.baseline })}
          refs={FULL_PLANNER_REFS}
          text={text.kit.slider}
        />
      </div>
      <div className={SLIDER}>
        <Slider
          id={`${id}-rise`}
          label={words.rise}
          // The schema allows up to 30 points; the slider stops where the target would pass 99%.
          min={FULL_PLAN_SCHEMA.risePoints.min}
          max={riseMax(baseline)}
          step={FULL_PLAN_SCHEMA.risePoints.step}
          value={values.risePoints}
          onChange={onRise}
          onCommit={onRiseCommit}
          valueText={(v) => upText(baseline, v, text)}
          readout={(v) => upText(baseline, v, text)}
          numberLabel={fill(c.numberPoints, { label: words.rise })}
          refs={FULL_PLANNER_REFS}
          text={text.kit.slider}
        />
      </div>
      <div className={SLIDER}>
        <Slider
          id={`${id}-traffic`}
          label={words.trafficLabel}
          {...DURATION_SCHEMA.traffic}
          value={values.traffic}
          onChange={onTraffic}
          onCommit={onTrafficCommit}
          valueText={(v) => fill(c.trafficCount, { count: countText(v, 'visitors', text) })}
          readout={(v) => fill(c.perDay, { n: formatNumber(v, 0, { locale }) })}
          refs={FULL_PLANNER_REFS}
          text={text.kit.slider}
        />
      </div>
      <div className={CONTROL_ROW_RESET}>
        <ResetButton id={`${id}-reset`} onReset={onReset} label={text.kit.reset} />
      </div>
    </div>
  );
}

const noop = () => {};

export function InertLabPlannerControls({ id, values, text }: { id: string; values: LabPlanValues; text?: PlannerText }) {
  return (
    <LabPlannerControls
      id={id}
      values={values}
      onBaseline={noop}
      onBaselineCommit={noop}
      onRise={noop}
      onRiseCommit={noop}
      onTraffic={noop}
      onTrafficCommit={noop}
      onReset={noop}
      text={text}
    />
  );
}

export function InertSizingControls({
  id,
  context,
  values,
  text,
}: {
  id: string;
  context?: PlannerContext;
  values: FullPlanValues;
  text?: PlannerText;
}) {
  return (
    <SizingControls
      id={id}
      context={context}
      values={values}
      onBaseline={noop}
      onBaselineCommit={noop}
      onRise={noop}
      onRiseCommit={noop}
      onMode={noop}
      onReset={noop}
      text={text}
    />
  );
}

export function InertDurationControls({
  id,
  context,
  label,
  traffic,
  text,
}: {
  id: string;
  context: PlannerContext;
  label: string;
  traffic: number;
  text?: PlannerText;
}) {
  return <DurationControls id={id} context={context} label={label} traffic={traffic} onTraffic={noop} onTrafficCommit={noop} onReset={noop} text={text} />;
}
