# Results

Each run of `npm run bench` writes two files here:

- `run-<timestamp>[-cpuNx].json`: every raw sample, plus the machine, browser, versions and commits that produced it;
- `run-<timestamp>[-cpuNx].md`: the summary tables (the same as `npm run report -- <file>.json`): timing per operation, memory per application state, startup and size.

The memory pass runs without CPU throttling, so throttled runs are made with `--skip-memory` and their memory numbers are in the unthrottled run of the same date.

`snapshots/` (not committed) holds the normalized DOM of the last `npm run verify`.

Results are only comparable within one file: the same machine, browser and run. Send a pull request if you want to add results from your own hardware.
