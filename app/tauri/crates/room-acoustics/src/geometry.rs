//! Room geometry: the room as planar surfaces (any shape: sloped or split-level ceilings, angled walls,
//! a desk), image-source reflection paths with visibility checks, distances to surfaces.
//!
//! Coordinates are metres. Origin = front-left floor corner seen from the listening position facing the
//! front wall; x across the width, y from the front wall toward the back, z height. Boundary surface
//! normals point into the room. Surfaces come compiled from the server (src/rooms/room-geometry.ts);
//! a room known only by its dimensions becomes a box here.

use crate::materials::{absorption, reflection_factor};
use crate::util::{round, user_error, Result};
use crate::value::{number, str_of, truthy, truthy_field};
use crate::vec3::Vec3;
use serde_json::{json, Value};

pub const EPS: f64 = 1e-6;

/// A JSON {"x", "y", "z"} point as a vector.
pub fn vec(p: &Value) -> Result<Vec3> {
    match Vec3::from_json(p) {
        Some(v) => Ok(v),
        None => user_error(format!("invalid point {p}")),
    }
}

/// A point rounded to centimetres, for the JSON output.
pub fn as_point(v: Vec3) -> Value {
    v.as_point()
}

pub fn distance(a: &Value, b: &Value) -> Result<f64> {
    Ok((vec(a)? - vec(b)?).norm())
}

pub struct Surface {
    pub id: Value,
    pub name: String,
    pub kind: String,
    pub material: Option<String>,
    pub boundary: bool,
    pub points: Vec<Vec3>,
    pub normal: Vec3,
    pub offset: f64,
    /// The two coordinate axes the outline is drawn in (the normal's largest axis dropped).
    pub axes: [usize; 2],
    pub outline: Vec<[f64; 2]>,
    pub area: f64,
}

impl Surface {
    pub fn new(spec: &Value) -> Result<Self> {
        let Some(name) = str_of(spec, "name") else { return user_error("a room surface has no name") };
        let points = crate::value::list(spec, "points").iter().map(vec).collect::<Result<Vec<_>>>()?;
        if points.len() < 3 {
            return user_error(format!("surface {name:?} needs at least 3 points"));
        }
        let newell = newell(&points);
        let normal = match truthy_field(spec, "normal") {
            Some(n) => vec(n)?,
            None => newell,
        };
        let normal = normal / normal.norm();
        let drop = argmax_abs(normal);
        let axes = match drop {
            0 => [1, 2],
            1 => [0, 2],
            _ => [0, 1],
        };
        let outline = points.iter().map(|p| [p[axes[0]], p[axes[1]]]).collect();
        let area = truthy_field(spec, "areaM2").and_then(number).unwrap_or(newell.norm() / 2.0);
        Ok(Self {
            id: truthy_field(spec, "id").cloned().unwrap_or_else(|| json!(name)),
            name: name.to_string(),
            kind: str_of(spec, "kind").unwrap_or("wall").to_string(),
            material: str_of(spec, "material").map(str::to_string),
            boundary: spec.get("boundary").is_none_or(truthy),
            offset: normal.dot(points[0]),
            points,
            normal,
            axes,
            outline,
            area,
        })
    }

    /// Signed distance from the plane: > 0 on the room side of a boundary surface.
    pub fn side(&self, p: Vec3) -> f64 {
        self.normal.dot(p) - self.offset
    }

    pub fn mirror(&self, p: Vec3) -> Vec3 {
        p - 2.0 * self.side(p) * self.normal
    }

    /// Whether a point on (or near) the plane lies inside the polygon.
    pub fn contains(&self, p: Vec3, margin: f64) -> bool {
        let (x, y) = (p[self.axes[0]], p[self.axes[1]]);
        let poly = &self.outline;
        let mut inside = false;
        let mut j = poly.len() - 1;
        for i in 0..poly.len() {
            let ([xi, yi], [xj, yj]) = (poly[i], poly[j]);
            if (yi > y) != (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi {
                inside = !inside;
            }
            j = i;
        }
        if inside || margin <= 0.0 {
            return inside;
        }
        self.edge_distance(p) < margin
    }

    pub fn edge_distance(&self, p: Vec3) -> f64 {
        let q = [p[self.axes[0]], p[self.axes[1]]];
        let n = self.outline.len();
        (0..n)
            .map(|i| {
                let (a, b) = (self.outline[i], self.outline[(i + 1) % n]);
                let ab = [b[0] - a[0], b[1] - a[1]];
                let along = (q[0] - a[0]) * ab[0] + (q[1] - a[1]) * ab[1];
                let t = (along / (ab[0] * ab[0] + ab[1] * ab[1]).max(EPS)).clamp(0.0, 1.0);
                (a[0] + t * ab[0] - q[0]).hypot(a[1] + t * ab[1] - q[1])
            })
            .fold(f64::INFINITY, f64::min)
    }

    /// Parameter t in (0, 1) where segment a->b crosses the polygon, or None.
    pub fn crossing(&self, a: Vec3, b: Vec3) -> Option<f64> {
        let (da, db) = (self.side(a), self.side(b));
        if da * db >= 0.0 || (da - db).abs() < EPS {
            return None;
        }
        let t = da / (da - db);
        self.contains(a + t * (b - a), 0.0).then_some(t)
    }

    pub fn absorption(&self, band_hz: f64) -> f64 {
        absorption(self.material.as_deref(), band_hz)
    }

    /// The polygon cut into triangles, as indices into `points`: ear clipping on the outline, so concave outlines
    /// (an L-shaped floor) work; collinear corners are dropped.
    pub fn triangles(&self) -> Vec<[usize; 3]> {
        let p = &self.outline;
        let mut corners: Vec<usize> = (0..p.len()).collect();
        if p.len() > 3 && p[0] == p[p.len() - 1] {
            corners.pop();
        }
        let cross = |a: usize, b: usize, c: usize| (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]);
        let twice_area: f64 = (0..corners.len()).map(|i| {
            let (a, b) = (p[corners[i]], p[corners[(i + 1) % corners.len()]]);
            a[0] * b[1] - b[0] * a[1]
        }).sum();
        let sign = twice_area.signum();
        let inside = |q: usize, [a, b, c]: [usize; 3]| sign * cross(a, b, q) >= 0.0 && sign * cross(b, c, q) >= 0.0 && sign * cross(c, a, q) >= 0.0;
        let mut out = Vec::new();
        while corners.len() > 3 {
            let n = corners.len();
            let corner = |i: usize| [corners[(i + n - 1) % n], corners[i], corners[(i + 1) % n]];
            if let Some(i) = (0..n).find(|&i| { let [a, b, c] = corner(i); cross(a, b, c).abs() < 1e-9 }) {
                corners.remove(i);
                continue;
            }
            let ear = (0..n).find(|&i| {
                let t = corner(i);
                sign * cross(t[0], t[1], t[2]) > 0.0 && !corners.iter().any(|&q| !t.contains(&q) && inside(q, t))
            });
            let Some(i) = ear else { break };
            out.push(corner(i));
            corners.remove(i);
        }
        // Three corners left, or an outline that isn't a simple polygon: fan out what remains.
        out.extend((1..corners.len().saturating_sub(1)).map(|k| [corners[0], corners[k], corners[k + 1]]));
        out
    }

    pub fn summary(&self) -> Value {
        json!({"id": self.id, "name": self.name, "kind": self.kind, "material": self.material,
               "areaM2": round(self.area, 2)})
    }
}

/// Newell's normal of a polygon (its length is twice the area).
fn newell(points: &[Vec3]) -> Vec3 {
    let n = points.len();
    let (mut x, mut y, mut z) = (0.0, 0.0, 0.0);
    for i in 0..n {
        let (p, q) = (points[i], points[(i + 1) % n]);
        x += (p.y - q.y) * (p.z + q.z);
        y += (p.z - q.z) * (p.x + q.x);
        z += (p.x - q.x) * (p.y + q.y);
    }
    Vec3::new(x, y, z)
}

/// Index of the largest |component| (the first one on ties, like numpy's argmax).
fn argmax_abs(v: Vec3) -> usize {
    let a = v.to_array().map(f64::abs);
    let mut best = 0;
    for i in 1..3 {
        if a[i] > a[best] {
            best = i;
        }
    }
    best
}

/// The six inward-facing surfaces of a rectangular room.
pub fn box_surfaces(dimensions: &Value) -> Result<Vec<Value>> {
    let dim = |k: &str| match dimensions.get(k).and_then(number) {
        Some(v) => Ok(v),
        None => user_error(format!("room dimensions need {k}")),
    };
    let (w, l, h) = (dim("width")?, dim("length")?, dim("height")?);
    let quad = |name: &str, kind: &str, pts: [[f64; 3]; 4], normal: [f64; 3]| {
        let points: Vec<Value> = pts.iter().map(|p| json!({"x": p[0], "y": p[1], "z": p[2]})).collect();
        json!({"name": name, "kind": kind, "points": points,
               "normal": {"x": normal[0], "y": normal[1], "z": normal[2]}})
    };
    Ok(vec![
        quad("floor", "floor", [[0.0, 0.0, 0.0], [w, 0.0, 0.0], [w, l, 0.0], [0.0, l, 0.0]], [0.0, 0.0, 1.0]),
        quad("ceiling", "ceiling", [[0.0, 0.0, h], [0.0, l, h], [w, l, h], [w, 0.0, h]], [0.0, 0.0, -1.0]),
        quad("front wall", "wall", [[0.0, 0.0, 0.0], [0.0, 0.0, h], [w, 0.0, h], [w, 0.0, 0.0]], [0.0, 1.0, 0.0]),
        quad("back wall", "wall", [[0.0, l, 0.0], [w, l, 0.0], [w, l, h], [0.0, l, h]], [0.0, -1.0, 0.0]),
        quad("left wall", "wall", [[0.0, 0.0, 0.0], [0.0, l, 0.0], [0.0, l, h], [0.0, 0.0, h]], [1.0, 0.0, 0.0]),
        quad("right wall", "wall", [[w, 0.0, 0.0], [w, 0.0, h], [w, l, h], [w, l, 0.0]], [-1.0, 0.0, 0.0]),
    ])
}

/// A valid specular path from a source to a receiver.
#[derive(Clone, Debug)]
pub struct ReflectionPath {
    /// Names of the surfaces it reflects off, in order.
    pub surfaces: Vec<String>,
    pub order: usize,
    pub path_m: f64,
    pub extra_path_m: f64,
    /// The reflection points, in order.
    pub points: Vec<Vec3>,
    /// Product of the surfaces' reflection factors.
    pub gain: f64,
    /// Direction the sound leaves the source in.
    pub departure: Vec3,
}

/// A surface near a point: perpendicular distance and the foot point on it.
pub struct Nearby {
    pub surface: usize,
    pub distance_m: f64,
    pub point: Vec3,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Clearance {
    pub distance_m: Option<f64>,
    pub surface: Option<String>,
}

/// Free distances from a point along -x, +x, -y, +y and +z.
#[derive(Clone, Debug)]
pub struct Clearances {
    pub left: Clearance,
    pub right: Clearance,
    pub front: Clearance,
    pub back: Clearance,
    pub up: Clearance,
}

/// The largest room the maths takes, a side (the app's MAX_ROOM_SIZE_M): past it the modes and the mode grid would
/// take the audio process's memory and minutes.
pub const MAX_ROOM_SIZE_M: f64 = 100.0;

/// The room's surfaces plus everything derived from them.
pub struct RoomModel {
    pub surfaces: Vec<Surface>,
    /// Indices of the boundary surfaces (the room's shell; others are objects like a desk).
    pub boundaries: Vec<usize>,
    pub min: Vec3,
    pub max: Vec3,
    /// width, length, height when the room is an axis-aligned box at the origin.
    pub box_dimensions: Option<[f64; 3]>,
    pub volume: f64,
    pub surface_area: f64,
    /// Identifies the geometry (for the room-mode cache).
    pub key: String,
}

impl RoomModel {
    pub fn new(surfaces: &[Value], stats: Option<&Value>) -> Result<Self> {
        let surfaces = surfaces.iter().map(Surface::new).collect::<Result<Vec<_>>>()?;
        let boundaries: Vec<usize> = (0..surfaces.len()).filter(|&i| surfaces[i].boundary).collect();
        if boundaries.is_empty() {
            return user_error("the room model has no boundary surfaces");
        }
        let points = || boundaries.iter().flat_map(|&i| surfaces[i].points.iter().copied());
        let fold = |f: fn(f64, f64) -> f64, start: f64| {
            points().fold(Vec3::new(start, start, start), |m, p| Vec3::new(f(m.x, p.x), f(m.y, p.y), f(m.z, p.z)))
        };
        let (min, max) = (fold(f64::min, f64::INFINITY), fold(f64::max, f64::NEG_INFINITY));
        let extent = (max - min).to_array();
        if extent.iter().any(|e| !e.is_finite() || *e > MAX_ROOM_SIZE_M + 1e-6) {
            let [w, l, h] = extent;
            return user_error(format!("the room is {w:.1} x {l:.1} x {h:.1} m: at most {MAX_ROOM_SIZE_M} m a side"));
        }
        let key = geometry_key(&surfaces);
        let mut model = Self { surfaces, boundaries, min, max, box_dimensions: None, volume: 0.0, surface_area: 0.0, key };
        if model.is_box() {
            model.box_dimensions = Some(model.extent().to_array());
        }
        let stated_volume = stats.and_then(|s| truthy_field(s, "volumeM3")).and_then(number).filter(|v| v.is_finite() && *v > 0.0);
        model.volume = stated_volume.unwrap_or_else(|| model.enclosed_volume());
        model.surface_area = model.boundary_surfaces().map(|s| s.area).sum();
        Ok(model)
    }

    /// From a manifest/simulation room: {geometry: {surfaces, stats}} or {dimensions}; None when neither.
    pub fn from_room(room: &Value) -> Result<Option<Self>> {
        if let Some(geometry) = truthy_field(room, "geometry") {
            if let Some(surfaces) = truthy_field(geometry, "surfaces").and_then(Value::as_array) {
                return Ok(Some(Self::new(surfaces, geometry.get("stats"))?));
            }
        }
        if let Some(dimensions) = truthy_field(room, "dimensions") {
            return Ok(Some(Self::new(&box_surfaces(dimensions)?, None)?));
        }
        Ok(None)
    }

    pub fn extent(&self) -> Vec3 {
        self.max - self.min
    }

    pub fn boundary_surfaces(&self) -> impl Iterator<Item = &Surface> {
        self.boundaries.iter().map(|&i| &self.surfaces[i])
    }

    fn is_box(&self) -> bool {
        self.boundaries.len() == 6
            && self.boundary_surfaces().all(|s| s.normal.abs_max() > 1.0 - 1e-6)
            && self.min.dot(self.min) < 1e-9
    }

    /// Divergence theorem over the closed boundary (normals point inward, hence the minus).
    pub fn enclosed_volume(&self) -> f64 {
        let sum: f64 = self.boundary_surfaces().map(|s| s.area * s.normal.dot(mean_point(&s.points))).sum();
        -sum / 3.0
    }

    pub fn mean_absorption(&self, band_hz: f64) -> f64 {
        let sum: f64 = self.boundary_surfaces().map(|s| s.area * s.absorption(band_hz)).sum();
        sum / self.surface_area
    }

    pub fn unknown_materials(&self) -> Vec<String> {
        self.boundary_surfaces().filter(|s| s.material.as_deref().is_none_or(str::is_empty)).map(|s| s.name.clone()).collect()
    }

    // ---------- inside / rays ----------

    /// Inside test: a vertical ray up from each point crosses the boundary an odd number of times.
    pub fn inside(&self, points: &[Vec3]) -> Vec<bool> {
        const JITTER: [f64; 2] = [1.37e-7, 2.11e-7];
        let mut count = vec![0u32; points.len()];
        for s in self.boundary_surfaces() {
            if s.normal.z.abs() < 1e-6 {
                continue;
            }
            let outline: Vec<[f64; 2]> = s.points.iter().map(|p| [p.x, p.y]).collect();
            for (c, p) in count.iter_mut().zip(points) {
                let hit = path_contains(&outline, p.x + JITTER[0], p.y + JITTER[1]);
                let plane_z = (s.offset - s.normal.x * p.x - s.normal.y * p.y) / s.normal.z;
                if hit && plane_z > p.z {
                    *c += 1;
                }
            }
        }
        count.into_iter().map(|c| c % 2 == 1).collect()
    }

    pub fn is_inside(&self, p: Vec3) -> bool {
        self.inside(&[p])[0]
    }

    /// (distance, surface) to the first boundary hit along a ray from inside the room.
    pub fn ray_distance(&self, origin: Vec3, direction: Vec3) -> (f64, Option<usize>) {
        let mut best = (f64::INFINITY, None);
        for &i in &self.boundaries {
            let s = &self.surfaces[i];
            let denom = s.normal.dot(direction);
            if denom.abs() < EPS {
                continue;
            }
            let t = (s.offset - s.normal.dot(origin)) / denom;
            if EPS < t && t < best.0 && s.contains(origin + t * direction, 1e-3) {
                best = (t, Some(i));
            }
        }
        best
    }

    pub fn blocked(&self, a: Vec3, b: Vec3, skip: &[Option<usize>]) -> bool {
        (0..self.surfaces.len()).any(|i| !skip.contains(&Some(i)) && self.surfaces[i].crossing(a, b).is_some())
    }

    // ---------- reflections ----------

    /// Valid specular paths up to max_order, shortest first.
    ///
    /// A path is valid when every reflection point lies on its surface, each leg arrives from the side the
    /// surface faces, and no other surface blocks a leg. gain = product of surface reflection factors.
    pub fn reflection_paths(&self, src: Vec3, rcv: Vec3, max_order: usize, band_hz: f64) -> Vec<ReflectionPath> {
        let direct = (src - rcv).norm();
        let mut paths = Vec::new();
        for chain in self.chains(max_order) {
            let Some(path) = self.trace(src, rcv, &chain) else { continue };
            let length: f64 = path.windows(2).map(|w| (w[1] - w[0]).norm()).sum();
            let gain = chain.iter().map(|&i| reflection_factor(self.surfaces[i].material.as_deref(), band_hz)).product();
            paths.push(ReflectionPath {
                surfaces: chain.iter().map(|&i| self.surfaces[i].name.clone()).collect(),
                order: chain.len(),
                path_m: length,
                extra_path_m: length - direct,
                points: path[1..path.len() - 1].to_vec(),
                gain,
                departure: path[1] - path[0],
            });
        }
        paths.sort_by(|a, b| a.path_m.total_cmp(&b.path_m));
        paths
    }

    fn chains(&self, max_order: usize) -> Vec<Vec<usize>> {
        let n = self.surfaces.len();
        let mut chains: Vec<Vec<usize>> = (0..n).map(|i| vec![i]).collect();
        if max_order >= 2 {
            for a in 0..n {
                chains.extend((0..n).filter(|&b| b != a).map(|b| vec![a, b]));
            }
        }
        chains
    }

    fn trace(&self, src: Vec3, rcv: Vec3, chain: &[usize]) -> Option<Vec<Vec3>> {
        let mut images = vec![src];
        for &i in chain {
            images.push(self.surfaces[i].mirror(*images.last()?));
        }
        let mut points = Vec::new();
        let mut target = rcv;
        for (&i, &image) in chain.iter().rev().zip(images[1..].iter().rev()) {
            let s = &self.surfaces[i];
            let (ds, dt) = (s.side(image), s.side(target));
            if ds * dt >= 0.0 || (ds - dt).abs() < EPS {
                return None;
            }
            let hit = image + (ds / (ds - dt)) * (target - image);
            if !s.contains(hit, 1e-4) {
                return None;
            }
            points.insert(0, hit);
            target = hit;
        }
        let mut path = vec![src];
        path.extend(points);
        path.push(rcv);
        for (i, &si) in chain.iter().enumerate() {
            let s = &self.surfaces[si];
            let (before, after) = (s.side(path[i]), s.side(path[i + 2]));
            if before * after <= 0.0 || (s.boundary && before < 0.0) {
                return None;
            }
        }
        for i in 0..path.len() - 1 {
            let ends = [if i > 0 { Some(chain[i - 1]) } else { None }, chain.get(i).copied()];
            if self.blocked(path[i], path[i + 1], &ends) {
                return None;
            }
        }
        Some(path)
    }

    // ---------- distances ----------

    /// Perpendicular distance to every surface whose foot point lies on it, nearest first.
    pub fn nearby_surfaces(&self, p: Vec3, max_distance: f64) -> Vec<Nearby> {
        let mut out = Vec::new();
        for (i, s) in self.surfaces.iter().enumerate() {
            let side = s.side(p);
            let d = if s.boundary { side } else { side.abs() };
            if !(0.01 < d && d <= max_distance) {
                continue;
            }
            let foot = p - side * s.normal;
            if s.contains(foot, 0.05) && !self.blocked(p, foot, &[Some(i)]) {
                out.push(Nearby { surface: i, distance_m: d, point: foot });
            }
        }
        out.sort_by(|a, b| a.distance_m.total_cmp(&b.distance_m));
        out
    }

    /// Free distance from a point to the walls along +-x and +-y and to the ceiling above it.
    pub fn clearances(&self, p: Vec3) -> Clearances {
        let along = |d: [f64; 3]| {
            let (dist, surface) = self.ray_distance(p, Vec3::from_array(d));
            Clearance {
                distance_m: dist.is_finite().then_some(dist),
                surface: surface.map(|i| self.surfaces[i].name.clone()),
            }
        };
        Clearances {
            left: along([-1.0, 0.0, 0.0]),
            right: along([1.0, 0.0, 0.0]),
            front: along([0.0, -1.0, 0.0]),
            back: along([0.0, 1.0, 0.0]),
            up: along([0.0, 0.0, 1.0]),
        }
    }

    pub fn summary(&self) -> Value {
        json!({
            "volumeM3": round(self.volume, 1), "surfaceAreaM2": round(self.surface_area, 1),
            "box": self.box_dimensions.is_some(),
            "surfaces": self.surfaces.iter().map(Surface::summary).collect::<Vec<_>>(),
            "heightRangeM": [round(self.min.z, 2), round(self.max.z, 2)],
        })
    }
}

fn mean_point(points: &[Vec3]) -> Vec3 {
    let sum = points.iter().fold(Vec3::default(), |a, &p| a + p);
    sum / points.len() as f64
}

/// Whether a 2D point lies inside a closed polygon: matplotlib's Path.contains_points crossing test
/// (same edge conventions, so cells exactly on an edge fall the same way).
pub fn path_contains(poly: &[[f64; 2]], tx: f64, ty: f64) -> bool {
    let mut inside = false;
    let [mut x0, mut y0] = poly[poly.len() - 1];
    for &[x1, y1] in poly {
        let (flag0, flag1) = (y0 >= ty, y1 >= ty);
        if flag0 != flag1 && (((y1 - ty) * (x0 - x1) >= (x1 - tx) * (y0 - y1)) == flag1) {
            inside = !inside;
        }
        (x0, y0) = (x1, y1);
    }
    inside
}

/// The first 16 hex digits of the SHA-1 of the Python's json.dumps([[name, points rounded to 4 decimals]]),
/// so a geometry has the same key as in the Python.
fn geometry_key(surfaces: &[Surface]) -> String {
    let items: Vec<String> = surfaces
        .iter()
        .map(|s| {
            let points: Vec<String> = s
                .points
                .iter()
                .map(|p| {
                    let c = p.to_array().map(|v| python_float_repr((v * 1e4).round_ties_even() / 1e4));
                    format!("[{}, {}, {}]", c[0], c[1], c[2])
                })
                .collect();
            format!("[{}, [{}]]", python_json_string(&s.name), points.join(", "))
        })
        .collect();
    let text = format!("[{}]", items.join(", "));
    sha1_smol::Sha1::from(text.as_bytes()).digest().to_string()[..16].to_string()
}

/// Python's repr of a float in the range a room uses (Rust's Debug format is the same shortest round-trip).
fn python_float_repr(v: f64) -> String {
    format!("{v:?}")
}

/// A string as Python's json.dumps writes it (ASCII only, non-ASCII as \uXXXX).
fn python_json_string(s: &str) -> String {
    let mut out = String::from("\"");
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '\u{8}' => out.push_str("\\b"),
            '\u{c}' => out.push_str("\\f"),
            c if (c as u32) < 0x20 || (c as u32) > 0x7e => {
                let mut buf = [0u16; 2];
                for unit in c.encode_utf16(&mut buf) {
                    out.push_str(&format!("\\u{unit:04x}"));
                }
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}
