# deep-filter

DeepFilterNet's library (`libDF`) and its DeepFilterNet 3 model, which Church Hub's speech denoise runs
(`hostfx/src/fx/speech_denoise.rs`). By Hendrik Schröter and others, MIT or Apache-2.0 (`LICENSE-MIT`,
`LICENSE-APACHE`).

Copied from <https://github.com/Rikorose/DeepFilterNet> at `d375b2d8309e0935d165700c91da9de862a99c31`, because the
original asks for ndarray 0.15, and every tract that builds with it has known security holes (CVE-2026-55093,
CVE-2026-55832).

What differs from the original:
- `Cargo.toml`: tract 0.22 and ndarray 0.16, and only the features the speech denoise needs.
- `src/`: only `lib.rs`, `tract.rs` and `transforms.rs`; in `tract.rs`, the model's path and
  tract 0.22's name for a graph's symbols (`symbols`, once `symbol_table`). In `transforms.rs`, without
  the three tests that read a recording through helpers the copy leaves out.

Once the original builds with a tract without known holes, depend on it again and remove this copy.
