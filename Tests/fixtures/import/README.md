# Import fixtures

Structural fixtures for `Tests/import.mjs`. Each is shaped like the
schema.org Recipe JSON-LD real sites publish, **with invented recipe text**.
Nothing here is copied from a real site: the shapes are what matter, and
the shapes are not anyone's work.

Each `.html` file is a minimal page; each `.json` beside it lists what the
draft must come out as.

30 Nov 2026 (the macro audit): a line that names a tin ("400g tin chopped
tomatoes") is read as "tinned chopped tomatoes", so the name says it came
from a tin and is never matched to the fresh food. `01_plain_arrays.json`
expects that name.
