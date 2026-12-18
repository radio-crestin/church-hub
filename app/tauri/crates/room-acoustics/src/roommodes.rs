//! Predicted room modes for the room's real shape, and the low-frequency response they give between two points.
//!
//! A rectangular room uses the exact formula. Any other shape (sloped or split-level ceilings, angled walls) is
//! solved numerically: the air volume is cut into small cells and the lowest eigenmodes of the wave equation with
//! rigid walls are found (finite differences, sparse shift-invert). Results are cached per geometry.

use crate::eigen::smallest_eigenpairs;
use crate::geometry::RoomModel;
use crate::util::{log, Result, SPEED_OF_SOUND};
use crate::vec3::Vec3;
use serde_json::{json, Map, Value};
use std::f64::consts::PI;
use std::path::PathBuf;

pub const AXES: [&str; 3] = ["width", "length", "height"]; // x, y, z
pub const MAX_CELLS: f64 = 32000.0;
/// The most cells the grid's bounding box may hold: a room over ~500 m³ takes coarser cells than the 25 cm the
/// solve would otherwise keep (its memory grows with the cells: past 1 GB by ~300k).
pub const MAX_GRID_CELLS: f64 = 64000.0;
/// The most modes a rectangular room lists: a large hall has hundreds of thousands under 300 Hz, so its top
/// frequency comes down until they fit.
pub const MAX_BOX_MODES: f64 = 20000.0;
/// The Python cached version 3 as .npz; this cache is its own binary format.
pub const CACHE_VERSION: u32 = 4;

/// What a mode is: its label, kind (axial/tangential/oblique), axis and order when axial, and indices.
#[derive(Clone, Debug, PartialEq)]
pub struct ModeInfo {
    pub label: String,
    pub kind: String,
    pub axis: Option<String>,
    pub order: Option<i64>,
    pub indices: [i64; 3],
}

impl ModeInfo {
    fn new(label: String, strong: &[usize], indices: [i64; 3]) -> Self {
        if let [axis] = strong {
            let order = indices[*axis];
            return Self { label, kind: "axial".into(), axis: Some(AXES[*axis].into()), order: Some(order), indices };
        }
        let kind = if strong.len() == 2 { "tangential" } else { "oblique" };
        Self { label, kind: kind.into(), axis: None, order: None, indices }
    }

    pub fn to_json(&self) -> Map<String, Value> {
        let value = json!({"label": self.label, "kind": self.kind, "axis": self.axis, "order": self.order,
                           "indices": self.indices});
        value.as_object().cloned().unwrap_or_default()
    }
}

/// freqs[n], info[n] (label/kind/axis/order/indices) and pressure lookups.
pub struct Modes {
    pub freqs: Vec<f64>,
    pub info: Vec<ModeInfo>,
    pub method: String,
    shapes: Shapes,
}

enum Shapes {
    Box(BoxShapes),
    Grid(GridShapes),
}

impl Modes {
    pub fn len(&self) -> usize {
        self.freqs.len()
    }

    pub fn is_empty(&self) -> bool {
        self.freqs.is_empty()
    }

    /// [{freqHz, label, kind, axis, order, indices}] up to max_hz.
    pub fn listing(&self, max_hz: Option<f64>) -> Vec<Value> {
        self.freqs
            .iter()
            .zip(&self.info)
            .filter(|(f, _)| max_hz.is_none_or(|m| **f <= m))
            .map(|(f, info)| {
                let mut item = Map::new();
                item.insert("freqHz".into(), json!(f));
                item.extend(info.to_json());
                Value::Object(item)
            })
            .collect()
    }

    /// Pressure of each mode at a point relative to its antinodes: 1 = antinode, 0 = node, sign = phase.
    pub fn relative(&self, point: Vec3) -> Vec<f64> {
        match &self.shapes {
            Shapes::Box(b) => b.relative(point),
            Shapes::Grid(g) => g.relative(point),
        }
    }

    /// Mode shapes normalised to mean square 1 over the room.
    pub fn pressure(&self, point: Vec3) -> Vec<f64> {
        match &self.shapes {
            Shapes::Box(b) => b.pressure(point),
            Shapes::Grid(g) => g.pressure(point).to_vec(),
        }
    }

    /// The product of the source's and receiver's mode pressures.
    fn coupling(&self, source: Vec3, receiver: Vec3) -> Vec<f64> {
        self.pressure(source).iter().zip(self.pressure(receiver)).map(|(s, r)| s * r).collect()
    }

    /// Modal-sum pressure (dB, arbitrary reference) at receiver for a point source.
    pub fn response_db(&self, source: Vec3, receiver: Vec3, freqs: &[f64], rt60: f64) -> Vec<f64> {
        let coupling = self.coupling(source, receiver);
        let kn: Vec<f64> = self.freqs.iter().map(|f| 2.0 * PI * f / SPEED_OF_SOUND).collect();
        let q: Vec<f64> = self.freqs.iter().map(|f| (PI * f * rt60 / 6.91).max(1.0)).collect();
        freqs
            .iter()
            .map(|&f| {
                let k = 2.0 * PI * f / SPEED_OF_SOUND;
                let (mut re, mut im) = (0.0, 0.0);
                for i in 0..kn.len() {
                    // coupling / (kn^2 - k^2 + i k kn / q)
                    let (a, b) = (kn[i] * kn[i] - k * k, k * kn[i] / q[i]);
                    let scale = coupling[i] / (a * a + b * b);
                    re += a * scale;
                    im -= b * scale;
                }
                re -= 1.0 / (k * k + 1e-9); // the uniform (0,0,0) mode: pressurisation
                20.0 * re.hypot(im).max(1e-12).log10()
            })
            .collect()
    }
}

pub fn predict_modes(model: &RoomModel, max_hz: f64) -> Result<Modes> {
    match model.box_dimensions {
        Some(size) => Ok(box_modes(size, max_hz)),
        None => numerical_modes(model, max_hz),
    }
}

// ---------- rectangular rooms: exact ----------

struct BoxShapes {
    size: [f64; 3],
    indices: Vec<[f64; 3]>,
}

impl BoxShapes {
    fn relative(&self, point: Vec3) -> Vec<f64> {
        let p = point.to_array();
        self.indices
            .iter()
            .map(|n| (0..3).map(|a| (n[a] * PI * p[a] / self.size[a]).cos()).product())
            .collect()
    }

    fn pressure(&self, point: Vec3) -> Vec<f64> {
        let relative = self.relative(point);
        self.indices
            .iter()
            .zip(relative)
            .map(|(n, r)| {
                let norm: f64 = n.iter().map(|&v| if v > 0.0 { 2.0 } else { 1.0 }).product();
                r * norm.sqrt()
            })
            .collect()
    }
}

/// The modes of a rectangular room of size [width, length, height] up to max_hz, lowest first.
pub fn box_modes(size: [f64; 3], max_hz: f64) -> Modes {
    // Weyl's count V k³ / 6π² held to MAX_BOX_MODES
    let volume: f64 = size.iter().product();
    let max_hz = max_hz.min(SPEED_OF_SOUND / (2.0 * PI) * (6.0 * PI * PI * MAX_BOX_MODES / volume).cbrt());
    let limits = size.map(|s| (2.0 * max_hz * s / SPEED_OF_SOUND) as usize + 1);
    let mut found: Vec<(f64, [usize; 3])> = Vec::new();
    for i in 0..=limits[0] {
        for j in 0..=limits[1] {
            for l in 0..=limits[2] {
                let n = [i, j, l];
                if n == [0, 0, 0] {
                    continue;
                }
                let sum: f64 = (0..3).map(|a| (n[a] as f64 / size[a]).powi(2)).sum();
                let f = SPEED_OF_SOUND / 2.0 * sum.sqrt();
                if f <= max_hz {
                    found.push((f, n));
                }
            }
        }
    }
    found.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)));
    let shapes = BoxShapes { size, indices: found.iter().map(|(_, n)| n.map(|v| v as f64)).collect() };
    Modes {
        freqs: found.iter().map(|(f, _)| *f).collect(),
        info: found.iter().map(|(_, n)| box_label(*n)).collect(),
        method: "exact (rectangular room)".into(),
        shapes: Shapes::Box(shapes),
    }
}

fn box_label(n: [usize; 3]) -> ModeInfo {
    let nonzero: Vec<usize> = (0..3).filter(|&a| n[a] > 0).collect();
    let indices = n.map(|v| v as i64);
    let label = match nonzero.as_slice() {
        [axis] => format!("{} mode {}", AXES[*axis], n[*axis]),
        _ => {
            let kind = if nonzero.len() == 2 { "tangential" } else { "oblique" };
            format!("{kind} mode ({},{},{})", n[0], n[1], n[2])
        }
    };
    ModeInfo::new(label, &nonzero, indices)
}

// ---------- any other shape: numerical ----------

/// Modes of an arbitrary room from a finite-difference eigen-solve on a cell grid.
struct GridShapes {
    shape: [usize; 3],
    spacing: [f64; 3],
    origin: [f64; 3],
    mask: Vec<bool>,
    /// Grid cell (C order) -> inside-cell number, or None outside the room.
    index: Vec<Option<usize>>,
    modes: usize,
    /// Cell-major (cells x modes) mode shapes with mean square 1 over the cells (solved and stored as float32,
    /// scaled in float64 as numpy promotes them).
    vectors: Vec<f64>,
    /// Each mode's largest |value|.
    peak: Vec<f64>,
}

/// What the eigen-solve produces (and the cache stores).
struct Solution {
    freqs: Vec<f64>,
    /// Cell-major (cells x modes), unit norm per mode.
    vectors: Vec<f32>,
    mask: Vec<bool>,
}

struct Grid {
    shape: [usize; 3],
    spacing: [f64; 3],
    h: f64,
    origin: [f64; 3],
}

impl Grid {
    fn new(model: &RoomModel) -> Self {
        let extent = model.extent().to_array();
        let bounding = extent.iter().product::<f64>();
        let target = (model.volume / MAX_CELLS).powf(1.0 / 3.0).clamp(0.07, 0.25).max((bounding / MAX_GRID_CELLS).cbrt());
        let shape = extent.map(|e| ((e / target).round_ties_even() as usize).max(2));
        // cells fill the bounding box exactly
        let spacing = [0, 1, 2].map(|a| extent[a] / shape[a] as f64);
        let h = (spacing[0] + spacing[1] + spacing[2]) / 3.0;
        let min = model.min.to_array();
        let origin = [0, 1, 2].map(|a| min[a] + spacing[a] / 2.0);
        Self { shape, spacing, h, origin }
    }

    fn cells(&self) -> usize {
        self.shape.iter().product()
    }

    fn flat(&self, ijk: [usize; 3]) -> usize {
        (ijk[0] * self.shape[1] + ijk[1]) * self.shape[2] + ijk[2]
    }

    fn centres(&self) -> Vec<Vec3> {
        let mut out = Vec::with_capacity(self.cells());
        for i in 0..self.shape[0] {
            for j in 0..self.shape[1] {
                for l in 0..self.shape[2] {
                    let c = [i, j, l];
                    out.push(Vec3::from_array([0, 1, 2].map(|a| self.origin[a] + self.spacing[a] * c[a] as f64)));
                }
            }
        }
        out
    }

    /// Pairs of neighbouring cells along an axis, as flat grid indices.
    fn neighbours(&self, axis: usize) -> impl Iterator<Item = (usize, usize)> + '_ {
        let mut step = [0, 0, 0];
        step[axis] = 1;
        let [nx, ny, nz] = self.shape;
        (0..nx).flat_map(move |i| (0..ny).flat_map(move |j| (0..nz).map(move |l| [i, j, l]))).filter_map(move |c| {
            let next = [c[0] + step[0], c[1] + step[1], c[2] + step[2]];
            (next[axis] < self.shape[axis]).then(|| (self.flat(c), self.flat(next)))
        })
    }
}

/// Modes of any room shape from the finite-difference eigen-solve (cached per geometry).
pub fn numerical_modes(model: &RoomModel, max_hz: f64) -> Result<Modes> {
    let grid = Grid::new(model);
    let cache = cache_file(model, max_hz);
    let solution = match cache.as_ref().and_then(|path| read_cache(path, grid.cells())) {
        Some(solution) => solution,
        None => {
            let solution = solve(model, &grid, max_hz)?;
            if let Some(path) = &cache {
                write_cache(path, &solution);
            }
            solution
        }
    };
    let n = solution.mask.iter().filter(|&&m| m).count();
    let modes = solution.freqs.len();
    let mut next = 0;
    let index: Vec<Option<usize>> = solution
        .mask
        .iter()
        .map(|&inside| {
            inside.then(|| {
                next += 1;
                next - 1
            })
        })
        .collect();
    let scale = (n as f64).sqrt(); // mean square 1 over the cells
    let vectors: Vec<f64> = solution.vectors.iter().map(|&v| f64::from(v) * scale).collect();
    let mut peak = vec![0f64; modes];
    for row in vectors.chunks(modes.max(1)) {
        for (p, v) in peak.iter_mut().zip(row) {
            *p = p.max(v.abs());
        }
    }
    let shapes = GridShapes {
        shape: grid.shape,
        spacing: grid.spacing,
        origin: grid.origin,
        mask: solution.mask,
        index,
        modes,
        vectors,
        peak,
    };
    let extent = model.extent().to_array();
    let info = solution.freqs.iter().enumerate().map(|(i, &f)| shapes.label(i, f, extent)).collect();
    Ok(Modes {
        freqs: solution.freqs,
        info,
        method: format!("numerical ({:.0} cm cells)", grid.h * 100.0),
        shapes: Shapes::Grid(shapes),
    })
}

fn solve(model: &RoomModel, grid: &Grid, max_hz: f64) -> Result<Solution> {
    let mask = model.inside(&grid.centres());
    let mut index = vec![usize::MAX; mask.len()];
    let mut n = 0;
    for (slot, &inside) in index.iter_mut().zip(&mask) {
        if inside {
            *slot = n;
            n += 1;
        }
    }
    if n < 4 {
        return Err(format!("room modes: the room model encloses only {n} grid cells").into());
    }
    let laplacian = laplacian_entries(grid, &index);
    let count = expected_count(model, max_hz);
    log(format!("room modes: solving {count} modes on {n} cells ({:.0} cm)", grid.h * 100.0));
    let pairs = smallest_eigenpairs(n, &laplacian, count.min(n - 2), -1e-3)?;
    // undo the grid's dispersion: a discrete wave of true k has eigenvalue (2/h sin(kh/2))^2
    let h = grid.h;
    let freqs: Vec<f64> = pairs
        .values
        .iter()
        .map(|&v| {
            let k = 2.0 / h * ((v.max(0.0).sqrt() * h / 2.0).clamp(0.0, 1.0)).asin();
            k * SPEED_OF_SOUND / (2.0 * PI)
        })
        .collect();
    let keep: Vec<usize> = (0..freqs.len()).filter(|&i| freqs[i] > 1.0 && freqs[i] <= max_hz).collect();
    let mut vectors = vec![0f32; n * keep.len()];
    for (slot, &mode) in keep.iter().enumerate() {
        let column = pairs.vectors.col(mode);
        let sign = sign_convention(column.iter().copied());
        for (cell, v) in column.iter().enumerate() {
            vectors[cell * keep.len() + slot] = (sign * v) as f32;
        }
    }
    Ok(Solution { freqs: keep.iter().map(|&i| freqs[i]).collect(), vectors, mask })
}

/// +1 or -1 so a mode's sign is reproducible (an eigenvector's sign is arbitrary): the sign that makes its
/// projection on a fixed generic vector positive.
fn sign_convention(values: impl Iterator<Item = f64>) -> f64 {
    let projection: f64 = values.enumerate().map(|(i, v)| v * (1.0 + (i as f64 * 0.618_034).fract())).sum();
    if projection < 0.0 {
        -1.0
    } else {
        1.0
    }
}

/// The finite-difference Laplacian with rigid walls (Neumann): -1/h^2 per neighbour pair, row sums on the diagonal.
fn laplacian_entries(grid: &Grid, index: &[usize]) -> Vec<(usize, usize, f64)> {
    let n = index.iter().filter(|&&i| i != usize::MAX).count();
    let mut diagonal = vec![0.0; n];
    let mut entries = Vec::new();
    for axis in 0..3 {
        let weight = 1.0 / grid.spacing[axis].powi(2);
        for (a, b) in grid.neighbours(axis) {
            let (left, right) = (index[a], index[b]);
            if left == usize::MAX || right == usize::MAX {
                continue;
            }
            entries.push((left, right, -weight));
            entries.push((right, left, -weight));
            diagonal[left] += weight;
            diagonal[right] += weight;
        }
    }
    entries.extend(diagonal.into_iter().enumerate().map(|(i, d)| (i, i, d)));
    entries
}

/// Weyl's estimate of the number of modes below max_hz, with margin.
fn expected_count(model: &RoomModel, max_hz: f64) -> usize {
    let k = 2.0 * PI * max_hz / SPEED_OF_SOUND;
    let weyl = model.volume * k.powi(3) / (6.0 * PI * PI) + model.surface_area * k * k / (16.0 * PI);
    (1.25 * weyl + 12.0).min(220.0) as usize
}

impl GridShapes {
    /// The inside cell holding a point (or the nearest inside cell).
    fn cell(&self, point: Vec3) -> usize {
        let p = point.to_array();
        let ijk = [0, 1, 2].map(|a| {
            let i = ((p[a] - self.origin[a]) / self.spacing[a]).round_ties_even();
            i.clamp(0.0, (self.shape[a] - 1) as f64) as usize
        });
        let flat = (ijk[0] * self.shape[1] + ijk[1]) * self.shape[2] + ijk[2];
        if let Some(i) = self.index[flat] {
            return i;
        }
        let mut best = (usize::MAX, 0);
        for (cell, inside) in self.mask.iter().enumerate() {
            if !inside {
                continue;
            }
            let c = [cell / (self.shape[1] * self.shape[2]), (cell / self.shape[2]) % self.shape[1], cell % self.shape[2]];
            let d: usize = (0..3).map(|a| c[a].abs_diff(ijk[a]).pow(2)).sum();
            if d < best.0 {
                best = (d, self.index[cell].unwrap_or(0));
            }
        }
        best.1
    }

    fn pressure(&self, point: Vec3) -> &[f64] {
        let cell = self.cell(point);
        &self.vectors[cell * self.modes..(cell + 1) * self.modes]
    }

    fn relative(&self, point: Vec3) -> Vec<f64> {
        self.pressure(point).iter().zip(&self.peak).map(|(v, p)| v / p).collect()
    }

    /// Which directions a mode varies along, from its gradient energy per axis.
    fn label(&self, mode: usize, freq: f64, extent: [f64; 3]) -> ModeInfo {
        let value = |cell: usize| self.index[cell].map_or(0.0, |i| self.vectors[i * self.modes + mode]);
        let grid = Grid { shape: self.shape, spacing: self.spacing, h: 0.0, origin: self.origin };
        let energy: Vec<f64> = (0..3)
            .map(|axis| {
                grid.neighbours(axis)
                    .filter(|&(a, b)| self.mask[a] && self.mask[b])
                    .map(|(a, b)| (value(b) - value(a)).powi(2))
                    .sum()
            })
            .collect();
        let total = energy.iter().sum::<f64>().max(1e-12);
        let share: Vec<f64> = energy.iter().map(|e| e / total).collect();
        let k = 2.0 * PI * freq / SPEED_OF_SOUND;
        let strong: Vec<usize> = (0..3).filter(|&a| share[a] > 0.12).collect();
        let indices = [0, 1, 2].map(|a| {
            if strong.contains(&a) {
                ((share[a].sqrt() * k * extent[a] / PI).round_ties_even() as i64).max(1)
            } else {
                0
            }
        });
        let label = match strong.as_slice() {
            [axis] => format!("~{} mode {}", AXES[*axis], indices[*axis]),
            _ => {
                let kind = if strong.len() == 2 { "tangential" } else { "oblique" };
                format!("~{kind} mode ({},{},{})", indices[0], indices[1], indices[2])
            }
        };
        ModeInfo::new(label, &strong, indices)
    }
}

// ---------- cache ----------

const CACHE_MAGIC: &[u8; 8] = b"CHRMODES";

/// The most the cache folder keeps: the least recently used solutions go first.
const CACHE_MAX_BYTES: u64 = 256 * 1024 * 1024;

/// The cache file for a geometry, in CHURCH_HUB_ROOM_MODES_CACHE (the app's data folder, which the server passes)
/// or the temp folder.
fn cache_file(model: &RoomModel, max_hz: f64) -> Option<PathBuf> {
    let folder = match std::env::var_os("CHURCH_HUB_ROOM_MODES_CACHE").filter(|v| !v.is_empty()) {
        Some(dir) => PathBuf::from(dir),
        None => std::env::temp_dir().join("church-hub-room-modes"),
    };
    std::fs::create_dir_all(&folder).ok()?;
    Some(folder.join(format!("{}-{}-{CACHE_VERSION}.bin", model.key, max_hz as i64)))
}

/// Layout (little-endian): magic, cells u64, modes u64, mask (one byte per cell), freqs f64, vectors f32.
fn write_cache(path: &PathBuf, solution: &Solution) {
    let mut bytes = Vec::with_capacity(24 + solution.mask.len() + solution.vectors.len() * 4);
    bytes.extend_from_slice(CACHE_MAGIC);
    bytes.extend_from_slice(&(solution.mask.len() as u64).to_le_bytes());
    bytes.extend_from_slice(&(solution.freqs.len() as u64).to_le_bytes());
    bytes.extend(solution.mask.iter().map(|&m| u8::from(m)));
    solution.freqs.iter().for_each(|f| bytes.extend_from_slice(&f.to_le_bytes()));
    solution.vectors.iter().for_each(|v| bytes.extend_from_slice(&v.to_le_bytes()));
    // write then rename, so a concurrent reader never sees half a file
    let partial = path.with_extension(format!("{}.partial", std::process::id()));
    if std::fs::write(&partial, bytes).is_ok() && std::fs::rename(&partial, path).is_err() {
        let _ = std::fs::remove_file(&partial);
    }
    if let Some(folder) = path.parent() {
        prune_cache(folder, CACHE_MAX_BYTES);
    }
}

/// Removes the least recently used solutions (oldest modified: a read touches its file) until the folder holds at
/// most `max_bytes`.
fn prune_cache(folder: &std::path::Path, max_bytes: u64) {
    let Ok(entries) = std::fs::read_dir(folder) else { return };
    let mut files: Vec<(std::time::SystemTime, u64, PathBuf)> = entries
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "bin"))
        .filter_map(|e| {
            let meta = e.metadata().ok()?;
            Some((meta.modified().ok()?, meta.len(), e.path()))
        })
        .collect();
    let mut total: u64 = files.iter().map(|f| f.1).sum();
    files.sort();
    for (_, len, path) in files {
        if total <= max_bytes {
            break;
        }
        if std::fs::remove_file(&path).is_ok() {
            total -= len;
        }
    }
}

fn read_cache(path: &PathBuf, cells: usize) -> Option<Solution> {
    let bytes = std::fs::read(path).ok()?;
    // used now: the last to be pruned
    let _ = std::fs::File::options().write(true).open(path).and_then(|f| f.set_modified(std::time::SystemTime::now()));
    let mut reader = Reader { bytes: &bytes, at: 0 };
    if reader.take(8)? != CACHE_MAGIC || reader.u64()? as usize != cells {
        return None;
    }
    let modes = reader.u64()? as usize;
    let mask: Vec<bool> = reader.take(cells)?.iter().map(|&b| b != 0).collect();
    let n = mask.iter().filter(|&&m| m).count();
    let freqs = reader.take(modes * 8)?.as_chunks::<8>().0.iter().map(|c| f64::from_le_bytes(*c)).collect();
    let vectors = reader.take(n * modes * 4)?.as_chunks::<4>().0.iter().map(|c| f32::from_le_bytes(*c)).collect();
    (reader.at == bytes.len()).then_some(Solution { freqs, vectors, mask })
}

struct Reader<'a> {
    bytes: &'a [u8],
    at: usize,
}

impl Reader<'_> {
    fn take(&mut self, len: usize) -> Option<&[u8]> {
        let slice = self.bytes.get(self.at..self.at.checked_add(len)?)?;
        self.at += len;
        Some(slice)
    }

    fn u64(&mut self) -> Option<u64> {
        Some(u64::from_le_bytes(self.take(8)?.try_into().ok()?))
    }
}
