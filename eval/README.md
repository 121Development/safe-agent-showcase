# Evaluation (phase 6)

`scenarios/dev/` is for tuning. `scenarios/holdout/` is read only by the release
evaluation command and never during tuning (handover rule 7). The repository check
fails if any other file references the holdout directory.
