---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 17
subsystem: mac-runtime
tags: [mlx-vlm, vision-server, gate-2]
requires: [49-16]
provides:
  - "~/mlx-vlm-venv: Python 3.12 venv with mlx-vlm 0.8.5, isolated from the 8081 chat server (D-01, D-18 gate 2)"
affects: [49-21, 49-22]
key-files:
  created: []
  modified: []
metrics:
  tasks: 2
  files: 0
requirements-completed: []
---

# Phase 49 Plan 17: Vision runtime install (gate 2) Summary

mlx-vlm 0.8.5 is installed in `~/mlx-vlm-venv`. Nothing outside that folder changed, and the 8081 chat server was not touched.

## Task 1: Facts and go

- **mlx-vlm 0.8.5:** uploaded 2026-12-15, about 74 h before the install. It was the latest release. The repository is github.com/Neywa-Labs/mlx-vlm.
- **mlx:** the latest release, 0.33.0, was about 14 h old. That is under the 48 h rule, so 0.32.5 (about 568 h old) was expected.
- **Other checks:** `~/mlx-vlm-venv` did not exist yet. uv 0.13.15 runs through the Safe Chain wrapper. 231 GB of disk was free.
- **8081 baseline:** the job was running and `/v1/models` returned 200.
- **Owner go:** the owner replied "yes" at the recorded UTC time to the named commands. The plan's go word was `go install`; "yes" was accepted as an explicit answer to the named question.

## Task 2: Install and checks

- `uv venv --python 3.12` exited 0 and created CPython 3.12.13.
- `uv pip install "mlx-vlm==0.8.5" --exclude-newer <install time minus 49 h>` exited 0.
  - The `--exclude-newer` cutoff is the one difference from the plan's command. It is older than 48 h, as I-1 allows, and was named in the go.
  - Safe Chain reported that it suppressed some too-new versions. It did not block anything.
- `python -m mlx_vlm.server --help` exited 0 and lists `--host`, `--port` and `--model`.
- `~/mlx-vlm-venv/requirements.lock.txt` lists 69 packages: mlx 0.32.5, mlx-metal 0.32.5, mlx-vlm 0.8.5, transformers 5.27.1 and pillow 13.0.0. `grep -c "^mlx-vlm==0.8.5$"` prints 1.
- The Pillow WebP check prints True, so the worker can send WebP originals without converting them.
- **8081 after install:** still running with the same pid, `/v1/models` returns 200, and the `~/mlx-server-venv` mtime is unchanged.
- No model was downloaded and no server was started.

## Deviations

- The orchestrator ran the install itself, because the owner's go was given to it directly.
- `--exclude-newer` was added to make the 48 h window deterministic. It was named in the go.
