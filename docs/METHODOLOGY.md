# Methodology

## Builds

- Each implementation is built by [scripts/build.mjs](../scripts/build.mjs) with **Vite 8** in production mode. All four use the same settings:
  - target `es2022`;
  - the Oxc minifier;
  - no module-preload polyfill;
  - the same HTML shell and the same `shared/styles.css`.
- facet is first compiled by `moon build --target js --release` into an ES module. Vite then bundles and minifies that module like any other JS, so MoonBit output goes through the same minifier as the rest.
- Production mode was checked by grepping the bundles for dev-only markers. They contain none of Vue's `[Vue warn]` messages, Svelte's `add_locations`, Solid's dev graph hooks or HMR code. Svelte keeps short `https://svelte.dev/e/<code>` error URLs in production builds; this is its normal production output.
- Every scenario page is a separate entry. The JS frameworks share one chunk per framework (the runtime plus `shared/data.js`) across their three pages. facet emits one self-contained bundle per page.

## Browser

- [Playwright](https://playwright.dev) drives **full Chromium** (`channel: 'chromium'`, new headless mode). The stripped `chrome-headless-shell` is not used, so style, layout and paint go through the same pipeline as desktop Chrome.
- Flags: `--disable-renderer-backgrounding` and `--disable-background-timer-throttling`, plus `--expose-gc`.
- Viewport 1280×800, device scale factor 1.
- `--cpu N` applies `Emulation.setCPUThrottlingRate` to every page, which approximates slower hardware.

## One sample

1. Open a **fresh browser context**, which gives a fresh renderer process, no cache and no state left from other frameworks. Load the scenario page and wait for the app to render.
2. Run `prepare`. It sets up state and repeats the operation **5 times** as a warm-up, so the measured run is not the first execution of that code path. That matches a long-lived application. Each step is a real input event, followed by a frame (`requestAnimationFrame` → `setTimeout 0`).
3. Force a full GC (`HeapProfiler.collectGarbage`), wait for another frame and stay idle for 50 ms.
4. Start a Chrome trace (`devtools.timeline`, `disabled-by-default-devtools.timeline`, `v8`, `toplevel`).
5. Dispatch **one real input event** through Playwright, which uses CDP `Input.dispatch*`. The browser handles it like a user's click or key press: hit testing, focus, `mousedown`/`mouseup`/`click` or `keydown`/`input`, the framework's handlers, and so on.
6. Poll the operation's **postcondition** (after 150 ms, then every 50 ms). Then let a frame pass and stop the trace.
7. Reject the sample if the postcondition never holds, if the page logged an error, or if the trace does not contain exactly one anchor event. A cell is retried up to 3 times, and the run aborts if it still fails.

## The metric

[bench/trace.mjs](../bench/trace.mjs) analyses the trace on the page's `CrRendererMain` thread:

- **Window:** it starts at the `EventDispatch` of the anchor event (`click` for clicks, `keydown` for key presses). It ends at the end of the **first `Paint` that starts after the handler returns**, which is the frame that shows the result.
- **total:** the union of all `RunTask` intervals inside the window, so it is **main-thread busy time**, not wall-clock time.
  - Idle gaps, such as waiting for the next vsync, are excluded. A framework that happens to finish just before or just after a frame boundary is not rewarded or punished.
  - Everything the interaction caused on the main thread is included: handlers, microtasks (Solid and Vue flush there), `requestAnimationFrame` callbacks, style, layout, paint, and **GC that lands in the window**.
- **render:** the union of `UpdateLayoutTree`, `Layout`, `PrePaint`, `Paint`, `Layerize`, `Commit`, `UpdateLayer`, `HitTest` and intersection-observer work. This counts both work in the frame and layout that JS forced.
- **script:** the union of JS-related events (`EventDispatch`, `FunctionCall`, `RunMicrotasks`, `TimerFire`, `FireAnimationFrame`, `EvaluateScript`, module evaluation) **minus** the render intervals. Style or layout forced from inside JS is counted once, as render.
- `total` ≥ `script` + `render`. The rest is browser bookkeeping in the task: input routing, event-loop overhead and similar.

Rasterization and compositing run on other threads (and the GPU process), so they are not included. Those costs depend almost entirely on the resulting DOM, which is identical across implementations.

## Ordering and statistics

- **Interleaving:** samples are taken in rounds. In each round, every operation is measured once per framework, in a framework order that is shuffled deterministically per round and operation. Drift over time (thermal state, background activity) therefore spreads across frameworks instead of landing on one.
- **Statistics:** each cell reports the **median**, half the interquartile range (±) and the ratio to the fastest median in its row. The results JSON keeps every raw sample (`total`, `script`, `render`, `gc`, `wall`) for further analysis.
- **Default sample count:** 10 per cell. Treat differences below about 10%, or within the ± ranges, as noise. Use `--samples 20` or more for finer comparisons.

## Correctness gate

[bench/verify.mjs](../bench/verify.mjs) runs each scenario's scripted walk-through in every implementation. After every step it takes a normalized snapshot of `#app` ([bench/snapshot.mjs](../bench/snapshot.mjs)) and compares it with the first implementation.

Normalization ignores only what cannot change the work the browser has to do in a meaningful way:
- comment nodes (frameworks use them as anchors);
- how text is split across adjacent text nodes;
- whitespace runs;
- class token order;
- the value of boolean attributes (`novalidate` versus `novalidate=""`).

Form controls are compared by their live `value` and `checked` properties rather than their attributes.

`npm run bench` runs the gate first and refuses to measure if any step differs.

## Startup

- **Bytes:** every JS and CSS file the page's HTML references, raw (minified), gzip level 9 and brotli quality 11.
- **Cold load:** fresh context, traced navigation, with framework order rotated per round. Three numbers are taken:
  - **FCP:** `navigationStart` → `firstContentfulPaint`;
  - **busy:** main-thread `RunTask` time before FCP;
  - **script:** compile, evaluate and run time before FCP.

  The pages are served from `127.0.0.1` with caching disabled, so network time is close to zero. This measures parse, compile and initial render cost, not download time.

## Memory

A separate pass ([bench/memory.mjs](../bench/memory.mjs)) measures what each implementation keeps alive. It runs without CPU throttling, because heap contents do not depend on CPU speed. By default it takes 5 samples per framework and scenario (`--memory-samples`). Each sample uses a fresh browser context, and frameworks are interleaved in a shuffled order.

Each scenario has a **memory script**, a sequence of checkpoints listed in [SCENARIOS.md](SCENARIOS.md). At each checkpoint the runner:

1. runs the checkpoint's steps as real inputs, the same way the timed operations do;
2. checks the checkpoint's postcondition (row or node count, error count);
3. forces two full garbage collections (`HeapProfiler.collectGarbage`) with a frame in between;
4. reads:
   - **JS heap:** `Runtime.getHeapUsage().usedSize`, the V8 heap of the page's isolate. It holds application state, the framework's data structures, closures, event-listener objects, compiled code and IC feedback.
   - **Blink heap:** `embedderHeapUsedSize`, the Oilpan heap of DOM nodes, computed styles and layout objects. It is reported only for states with the content mounted. After an unmount its value depends on when Oilpan finishes sweeping, and it moved by up to 1.5 MB between runs in calibration.
   - **DOM counters:** live DOM nodes, JS event listeners and documents from `Memory.getDOMCounters`. These are exact counts.

**The harness's own heap.** Playwright's injected scripts live in the same V8 isolate as the app. Before the first reading, the runner primes them with three rounds of the same kinds of calls the steps make: a click and a focus on a neutral element that has no listeners. The heap stops growing after the second round. After the first reading it primes once more and records the change as `drift`, which was about 15 KB and the same for every framework. The runner also measures an empty page under the same harness and reports it as the floor every page carries.

**Derived values.** Each is computed per sample from two checkpoints of the same page, so the floor cancels out.

- **Per unit, all-inclusive (the row with ratios).**
  - Table: the heap added per live row going from 1,000 to 2,000 rows, after both ways of adding rows are warm and without ever having held more than 1,000 rows. It includes any pool or arena growth and no one-time code.
  - Form and tree: there is no "more of the same" operation, so it is what the first mount added. That includes one-time compiled code, which every framework pays.
- **Again after 10 cycles** (form and tree): the heap added by mounting the same content again. It leaves out anything earlier mounts kept allocated for reuse; delta's slot arena is the main case, see [RULES.md](RULES.md#known-asymmetries-disclosed-not-fixed). It is therefore not comparable across frameworks and has no ratio.
- **Growth per cycle:** measured over the last 50 of 100 load/clear or mount/unmount cycles.
  - Calibration showed this is JIT tiering settling, not a leak. Over 150 cycles of each scenario, every implementation's growth decayed to at most 1.5 KB per cycle. In the first 30 cycles growth differs a lot between frameworks; facet settles slowest.
  - Over 400 table cycles, facet's growth fell from 2.1 KB per cycle (cycles 51–100) to 0.2 (cycles 301–400), and Solid's from 0.9 to 0.0.
  - The growth row is therefore an upper bound on a leak, not a measured leak. A leak of one row per cycle (about 3–6 KB) is at the edge of what it resolves.
  - The DOM counters are exact and settle the DOM side.

**Not measured:**

- total process memory: PartitionAlloc and malloc memory such as text and attribute strings, plus GPU memory;
- peak memory during an operation. The allocation pressure of an operation shows up as the GC column of the timing tables.

## Threats to validity

- One engine (Chromium) and one machine per results file. Relative results can differ on other CPUs and in other engines.
- Tracing adds a small, roughly constant overhead to every implementation.
- The JS heap includes compiled code and IC feedback, which depend on how much of each framework's code a scenario exercises and on V8's tiering decisions. This is part of real memory use. It is also why the per-unit *first* and *warm* numbers differ for every framework.
- The end of main-thread `Paint` is not the moment pixels appear. It is the last main-thread work for the frame, which is what a framework can influence.
- Medium-sized DOMs (about 1,000 rows or nodes) mean browser rendering is a large share of most numbers. That is realistic, but it compresses the differences between frameworks. The script column isolates the framework's share.
- The implementations were written by one person. Reviews from each framework's community are welcome; see [RULES.md](RULES.md).
