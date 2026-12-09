# facet-benchmark

A reproducible performance comparison of **[facet](https://github.com/fluxionlab/facet)** (a MoonBit UI framework) with **Solid 2**, **Vue 3** and **Svelte 5**. It measures the work real applications do, and every implementation is written the way its framework's documentation teaches.

> 中文说明见文末 [中文概要](#中文概要)。

## What makes this benchmark different

- **Scenarios, not micro-ops.** There are three small applications built around patterns every front-end team ships: a data grid, a large form and a recursive file tree. Together they cover list rendering, derived state, search and sort, controlled inputs with validation, conditional sections, recursive components, context/provide, and fine-grained live updates. There is no "swap rows 2 and 998".
- **Idiomatic code only.** [docs/RULES.md](docs/RULES.md) lists what is allowed. In short:
  - every displayed field of every row or node is reactive the way the framework normally makes it reactive;
  - state lives in the framework's normal state primitives;
  - there is no manual DOM work, no non-reactive snapshots, and no hand-written event delegation. Built-in delegation (Solid and Svelte do it by default) stays, because that is what idiomatic code gets.
  - If an idiom costs performance, that cost is part of the result.
- **A correctness gate before any timing.** Each scenario has a scripted walk-through, and after every step the normalized DOM must be identical across all implementations ([bench/verify.mjs](bench/verify.mjs)). `npm run bench` refuses to time implementations that don't match. Every timed operation also checks its postcondition, and a sample whose postcondition fails is rejected.
- **Real input, measured from a trace.** Every sample is a real Playwright click or key press in Chromium. Its cost is read from a Chrome performance trace: main-thread time from the input event to the end of the next paint, split into script and rendering. See [docs/METHODOLOGY.md](docs/METHODOLOGY.md).
- **Memory, not just speed.** For each scenario a memory script walks the app through named states and reads the heap after a forced GC at each one. The states are: ready, fully populated, after a realistic session, and emptied again after many cycles. The results include:
  - the JS heap (V8) at every state;
  - the cost per row, node or field, both on first mount and once warm;
  - a leak check over 100 mount/unmount cycles;
  - exact DOM node and event-listener counts, plus Blink's DOM heap.

  A framework that is fast because it holds on to a lot of memory shows up here.
- **Startup and size too.** The benchmark records minified, gzip and brotli JS size, first contentful paint, and main-thread work before first paint for every page.

## Scenarios

| scenario | what it models | timed operations |
|---|---|---|
| **table** | Admin data grid: 1,000 rows × 5 columns with search, sortable headers, row selection, row removal, live updates and a derived footer total | create, replace, live update (every 10th row, 3 fields each), select, sort, search keystroke, clear search, remove, append 200, clear |
| **form** | Settings/checkout form: 48 controlled fields (text, email, numeric, select, checkbox) in 4 sections. Each field validates itself, the form shows error and changed counts plus a live preview, and an optional 12-field section can be shown | keystroke, load a record, reset (29 errors appear), show section, hide section |
| **tree** | File explorer: recursive `TreeNode` component, 1,055 nodes when fully expanded. Expanded, selected and unit state is shared through context; folder sizes are derived from their subtrees | expand all, collapse all, expand one folder, select, change a context setting (unit), live size sync |

Each scenario also has a memory script that visits ready, populated, after-a-session and emptied states.

[docs/SCENARIOS.md](docs/SCENARIOS.md) has each DOM contract and the exact definition of every operation and memory checkpoint.

## Frameworks and versions

All of them are the newest stable releases at the time of writing (2026-12-08). Exact versions are pinned in [package.json](package.json) / [package-lock.json](package-lock.json) and [versions.json](versions.json), and every results file records what it actually ran.

| framework | version | notes |
|---|---|---|
| facet | `fluxionlab/facet@db7adb3` + `fluxionlab/delta@5a3ea46` (main) | MoonBit, compiled with `moon build --target js --release`. Not on mooncakes.io yet, so [scripts/setup-facet.sh](scripts/setup-facet.sh) vendors the pinned commits. A [one-line compatibility patch](patches/facet-delta-main-compat.patch) is applied because facet@main does not yet compile against delta@main. |
| Solid | `solid-js` 2.0.5, `@solidjs/web` 2.0.5 | Stores with draft setters, `createProjection` for selection, `<For>` |
| Svelte | `svelte` 5.60.2 | runes (`$state`, `$derived`, `$props`, `$bindable`) |
| Vue | `vue` 3.5.47 | Composition API with SFCs. 3.6 (Vapor mode) is still a release candidate (`3.6.0-rc.18`), so the stable 3.5 line is used. |
| tooling | Vite 8.4.2 (Rolldown + Oxc minifier) for all four; Playwright 1.65.2 with Chromium 159 | Every implementation uses the same bundler, minifier, target (`es2022`) and stylesheet |

## Reproducing

Prerequisites:
- Node ≥ 22.12
- git
- the [MoonBit toolchain](https://www.moonbitlang.com/download/) (`moon` on `PATH` or in `~/.moon/bin`). Tested with `moon 0.1.20261207` and `moonc v1.0.0-rc2+ca74ebe6d`; every results file records the versions it used.

```bash
git clone https://github.com/fluxionlab/facet-benchmark.git && cd facet-benchmark
```

```bash
npm ci
```

```bash
npm run setup:browser    # downloads Playwright's Chromium
```

```bash
npm run setup:facet      # clones facet + delta at the pinned commits into vendor/
```

```bash
npm run build            # moon build + vite build → dist/<framework>/<scenario>.html
```

```bash
npm run verify           # correctness gate only (also run automatically by bench)
```

```bash
npm run bench            # 10 samples per cell, all scenarios, plus memory, startup & size
```

Useful options:

```bash
npm run bench -- --samples 20 --cpu 4                  # 4× CPU throttling (slower device)
```

```bash
npm run bench -- --only table:filter,tree --frameworks facet,solid
```

```bash
npm run bench -- --only table:memory,form:memory,tree:memory  # memory pass only (--memory-samples 5 by default)
```

```bash
npm run bench -- --cpu 4 --skip-memory                 # heap contents don't depend on CPU speed
```

```bash
npm run report -- results/<run>.json                   # re-render a results file as Markdown
```

Each run writes `results/run-<timestamp>[-cpuNx].json`, which contains every raw sample plus environment and version metadata, and a `.md` file with the summary next to it. Close other heavy applications while measuring. Laptops should be on mains power.

To try facet's latest `main` instead of the pinned commits:

```bash
FACET_REF=main DELTA_REF=main npm run setup:facet && npm run build
```

## Results

Latest runs (Apple M5 Ultra, Chromium 159, 10 samples per cell):

- [results/run-2026-12-09T04-20-08-272Z.md](results/run-2026-12-09T04-20-08-272Z.md): no CPU throttling; timing, **memory**, startup and size
- [results/run-2026-12-09T04-49-40-792Z-cpu4x.md](results/run-2026-12-09T04-49-40-792Z-cpu4x.md): 4× CPU throttling; timing, startup and size (memory does not depend on CPU speed, so it is measured once, in the unthrottled run)

See [results/](results/) for all committed runs and the machines they came from. Numbers from a single machine say little about another machine. Ratios between frameworks are the meaningful part, so run it yourself.

## Repository layout

```
shared/            data generators, formatting, the one stylesheet, shared Vite config
frameworks/<fw>/   one idiomatic implementation per framework and scenario
bench/             runner, trace analysis, DOM snapshot/verify, startup, report
bench/scenarios/   scenario definitions: verify walk-through + timed operations
scripts/           build orchestration, facet setup
docs/              SCENARIOS, RULES, METHODOLOGY
results/           committed result files
```

## Adding or improving an implementation

Pull requests are welcome, especially from people who know one of these frameworks well. A change is accepted when:
1. `npm run verify` still passes; the DOM contract is the spec;
2. the code follows [docs/RULES.md](docs/RULES.md), meaning it is code you would accept in a production code review for that framework;
3. the PR explains why it is idiomatic, ideally with a link to the framework's own docs.

## Limits

- **Client-side rendering only.** SSR, hydration, streaming and routing are out of scope.
- **Chromium only, one desktop machine per results file.** CPU throttling approximates slower devices, but it is no substitute for running on them.
- Memory means the V8 and Blink heaps after a forced GC, plus DOM counters. Total process memory (strings and other malloc/PartitionAlloc memory, GPU) and peak memory during an operation are not measured. The GC column of the timing tables shows allocation pressure.
- The scenarios are deliberately mid-sized: about 1,000 rows, 60 fields and 1,055 tree nodes. Every number includes Chromium's style, layout and paint work for the same DOM, so differences between frameworks are often smaller than the total.

## License

[Apache-2.0](LICENSE), the same as facet and delta.

---

## 中文概要

这是一个可复现的前端框架性能对比：**facet**（MoonBit）对比 **Solid 2 / Vue 3.5 / Svelte 5**（均为撰写时的最新稳定版）。

- **场景而非微操作**：三个贴近真实业务的小应用：
  - 数据表格：搜索、排序、选中、删除、实时更新、汇总；
  - 大表单：受控输入、逐字段校验、错误与改动计数、条件区块；
  - 文件树：递归组件、context 共享状态、派生的目录大小。
- **只允许惯用写法**：每行、每个节点上展示的字段都保持框架常规的响应式，不允许丢弃响应式、手动操作 DOM 等"逃生舱"写法。完整规则见 [docs/RULES.md](docs/RULES.md)。
- **同时测内存**：每个场景有一段内存脚本，依次经过就绪、数据加载完毕、一段典型操作之后、多次挂载/卸载后清空等状态。在每个状态强制 GC 后记录 JS 堆（V8）；再给出每行、每节点、每字段的内存成本（首次挂载和预热后各一个），以及 100 次挂载/卸载循环的泄漏检查，并附上 DOM 节点数、事件监听器数和 Blink DOM 堆。"快但吃内存"会在这里暴露出来。
- **先验证正确性再计时**：每个场景有一段脚本化的操作流程，每一步之后四个实现的规范化 DOM 必须完全一致，否则拒绝计时。每次计时操作结束后还会检查后置条件。
- **真实输入 + trace 测量**：用 Playwright 发出真实的点击和按键，从 Chrome trace 中读取"输入事件 → 下一次绘制"之间的主线程耗时，并拆分为脚本与渲染两部分。另外还测量包体积、首次内容绘制（FCP），以及 FCP 前的主线程工作量。

复现步骤：

```bash
git clone https://github.com/fluxionlab/facet-benchmark.git && cd facet-benchmark
npm ci && npm run setup:browser && npm run setup:facet && npm run build && npm run bench
```

方法细节见 [docs/METHODOLOGY.md](docs/METHODOLOGY.md)，场景定义见 [docs/SCENARIOS.md](docs/SCENARIOS.md)。
