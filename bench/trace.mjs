// Chrome trace analysis.
//
// For one measured interaction we report, on the page's renderer main thread:
//   total  = main-thread busy time from the start of the input event
//            (`click` / `keydown` EventDispatch) to the end of the first Paint
//            that follows it. Idle gaps (e.g. waiting for vsync) are excluded,
//            so the number is the CPU work the interaction cost, not frame
//            alignment luck.
//   script = time inside JavaScript (event dispatch, microtasks, timers, rAF),
//            excluding style/layout that JS forced synchronously
//   render = style recalc + layout + pre-paint + paint + layerize + commit
//            (whether forced by JS or run in the frame)
// GC that happens during the window is included in `total` (it is caused by
// the work being measured).

const SCRIPT = new Set(['EventDispatch', 'RunMicrotasks', 'FunctionCall', 'TimerFire', 'FireAnimationFrame', 'EvaluateScript', 'v8.evaluateModule']);
const RENDER = new Set(['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'UpdateLayer', 'HitTest', 'IntersectionObserverController::computeIntersections']);

function union(intervals) {
  intervals.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur = null;
  for (const [s, e] of intervals) {
    if (!cur || s > cur[1]) {
      if (cur) total += cur[1] - cur[0];
      cur = [s, e];
    } else if (e > cur[1]) cur[1] = e;
  }
  if (cur) total += cur[1] - cur[0];
  return total;
}

function clip(events, from, to) {
  const out = [];
  for (const e of events) {
    const s = Math.max(e.ts, from);
    const t = Math.min(e.ts + e.dur, to);
    if (t > s) out.push([s, t]);
  }
  return out;
}

export function analyzeTrace(traceJson, anchorType) {
  const all = traceJson.traceEvents ?? traceJson;
  const threadNames = new Map();
  for (const e of all) if (e.ph === 'M' && e.name === 'thread_name') threadNames.set(`${e.pid}:${e.tid}`, e.args.name);
  const anchors = all.filter((e) => e.ph === 'X' && e.name === 'EventDispatch' && e.args?.data?.type === anchorType);
  if (anchors.length !== 1) throw new Error(`expected exactly one '${anchorType}' event in trace, found ${anchors.length}`);
  const anchor = anchors[0];
  const thread = `${anchor.pid}:${anchor.tid}`;
  if (threadNames.get(thread) !== 'CrRendererMain') throw new Error(`anchor not on CrRendererMain (${threadNames.get(thread)})`);
  const events = all.filter((e) => e.ph === 'X' && `${e.pid}:${e.tid}` === thread && typeof e.dur === 'number');
  const start = anchor.ts;
  const anchorEnd = anchor.ts + anchor.dur;
  const paint = events
    .filter((e) => e.name === 'Paint' && e.ts >= anchorEnd)
    .sort((a, b) => a.ts - b.ts)[0];
  if (!paint) throw new Error('no Paint after the input event');
  const end = paint.ts + paint.dur;
  const total = union(clip(events.filter((e) => e.name === 'RunTask'), start, end));
  const scriptIv = clip(events.filter((e) => SCRIPT.has(e.name)), start, end);
  const renderIv = clip(events.filter((e) => RENDER.has(e.name)), start, end);
  const render = union(renderIv);
  const script = union([...scriptIv, ...renderIv]) - render;
  const gc = union(clip(events.filter((e) => e.name === 'MajorGC' || e.name === 'MinorGC' || e.name.startsWith('V8.GC_SCAVENGER') ), start, end));
  return { total: total / 1000, script: script / 1000, render: render / 1000, gc: gc / 1000, wall: (end - start) / 1000 };
}
