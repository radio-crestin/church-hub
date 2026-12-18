//! The lowest eigenpairs of a large sparse symmetric matrix, as scipy's
//! `eigsh(A, k, sigma=sigma, which="LM")` finds them: shift-invert, so the eigenvalues nearest sigma become the
//! largest of (A - sigma I)^-1, found by block thick-restart Lanczos (Krylov-Schur style) with full
//! reorthogonalisation. (A - sigma I) is factorised once with faer's sparse Cholesky, so sigma must lie below
//! the spectrum. Working on blocks of vectors turns the reorthogonalisation into matrix-matrix products (run on
//! all cores) and lets the triangular solves of a block run in parallel. Pure Rust: no BLAS or LAPACK.

use crate::util::Result;
use faer::linalg::matmul::matmul;
use faer::linalg::solvers::Solve;
use faer::sparse::{SparseColMat, Triplet};
use faer::{Accum, Mat, MatMut, MatRef, Par, Side};
use rayon::prelude::*;

/// Relative accuracy of each Ritz pair of the shift-inverted operator: |op x - theta x| <= TOLERANCE * theta.
/// Eigenvalues come out far more accurate (their error is about the square of this); mode shapes to ~1e-9,
/// below the float32 they are stored in.
const TOLERANCE: f64 = 1e-11;
const MAX_RESTARTS: usize = 400;
/// Vectors per Lanczos block.
const BLOCK: usize = 16;

pub struct Eigenpairs {
    /// Ascending.
    pub values: Vec<f64>,
    /// n x k, column i is the unit eigenvector of values[i].
    pub vectors: Mat<f64>,
}

/// The k eigenvalues of the n x n symmetric matrix (given as triplets, both triangles) nearest to `sigma`,
/// which must be below all of them, with unit eigenvectors.
pub fn smallest_eigenpairs(n: usize, entries: &[(usize, usize, f64)], k: usize, sigma: f64) -> Result<Eigenpairs> {
    // the factorisation and each triangular solve run on one core (faer's parallel ones are slower here)
    faer::set_global_parallelism(Par::Seq);
    let k = k.min(n.saturating_sub(1)).max(1);
    let inverse = ShiftInverse::new(n, entries, sigma)?;
    let (thetas, vectors) = lanczos_largest(n, k, |block| inverse.apply(block))?;
    // theta = 1 / (lambda - sigma): the largest theta is the lowest lambda; report ascending lambda
    let values: Vec<f64> = thetas.iter().rev().map(|t| sigma + 1.0 / t).collect();
    let last = vectors.ncols() - 1;
    let vectors = Mat::from_fn(n, vectors.ncols(), |i, j| vectors[(i, last - j)]);
    Ok(Eigenpairs { values, vectors })
}

/// X -> (A - sigma I)^-1 X through a sparse Cholesky factorisation.
struct ShiftInverse {
    n: usize,
    llt: faer::sparse::linalg::solvers::Llt<usize, f64>,
}

impl ShiftInverse {
    fn new(n: usize, entries: &[(usize, usize, f64)], sigma: f64) -> Result<Self> {
        let mut triplets: Vec<Triplet<usize, usize, f64>> =
            entries.iter().map(|&(r, c, v)| Triplet::new(r, c, v)).collect();
        triplets.extend((0..n).map(|i| Triplet::new(i, i, -sigma)));
        let shifted = SparseColMat::<usize, f64>::try_new_from_triplets(n, n, &triplets)
            .map_err(|e| format!("sparse matrix: {e:?}"))?;
        let llt = shifted.sp_cholesky(Side::Lower).map_err(|e| format!("sparse Cholesky: {e:?}"))?;
        Ok(Self { n, llt })
    }

    /// Solves for every column of a column-major block, a few columns per core.
    fn apply(&self, block: &mut [f64]) {
        let n = self.n;
        let per_task = (block.len() / n).div_ceil(rayon::current_num_threads().max(1)).max(1);
        block.par_chunks_mut(n * per_task).for_each(|chunk| {
            let columns = chunk.len() / n;
            self.llt.solve_in_place(MatMut::from_column_major_slice_mut(chunk, n, columns));
        });
    }
}

/// The k largest eigenpairs (ascending) of a symmetric positive operator `op` (applied in place to a
/// column-major block of vectors).
fn lanczos_largest(n: usize, k: usize, op: impl Fn(&mut [f64])) -> Result<(Vec<f64>, Mat<f64>)> {
    let b = BLOCK.min(n / 4).max(1);
    // ARPACK's default subspace (2k + 1), in whole blocks, never more than n
    let target = (2 * k + 1).max(20);
    let blocks_to = |kept: usize| (kept + target.saturating_sub(kept).div_ceil(b) * b).min(n - n % b);
    let mut basis = Basis::new(n, target + 2 * b);
    basis.set_columns(0, &orthonormal_start(n, b));
    let mut h = Mat::<f64>::zeros(target + 2 * b, target + 2 * b);
    let mut kept = 0;
    for _ in 0..MAX_RESTARTS {
        crate::util::cancelled()?;
        let m = blocks_to(kept);
        let residual = expand(&mut basis, &mut h, kept, m, b, &op);
        let eig = h.as_ref().submatrix(0, 0, m, m).self_adjoint_eigen(Side::Upper).map_err(|e| format!("eigen: {e:?}"))?;
        let thetas: Vec<f64> = eig.S().column_vector().iter().copied().collect();
        let ritz = eig.U();
        let wanted = m.saturating_sub(k)..m;
        let error = |i: usize| residual_norm(residual.as_ref(), ritz.submatrix(m - b, i, b, 1));
        let converged = wanted.clone().all(|i| error(i) <= TOLERANCE * thetas[i].abs());
        if converged || m + b > n {
            let first = wanted.start;
            let vectors = basis.combine(m, ritz.subcols(first, m - first));
            return Ok((thetas[wanted].to_vec(), vectors));
        }
        // thick restart: keep the best Ritz vectors, then the residual block
        kept = (k + (target - k) / 2).min(m - b);
        let first = m - kept;
        let restarted = basis.combine(m, ritz.subcols(first, kept));
        let next = basis.columns(m, b).to_vec();
        basis.set_matrix(0, restarted.as_ref());
        basis.set_columns(kept, &next);
        h.fill(0.0);
        for i in 0..kept {
            h[(i, i)] = thetas[first + i];
        }
    }
    Err("room modes: the eigen-solver did not converge".into())
}

/// |R y| for the residual block's coefficients R and a Ritz vector's last-block entries y.
fn residual_norm(r: MatRef<'_, f64>, y: MatRef<'_, f64>) -> f64 {
    let mut ry = Mat::<f64>::zeros(r.nrows(), 1);
    matmul(ry.as_mut(), Accum::Replace, r, y, 1.0, Par::Seq);
    ry.col(0).iter().map(|v| v * v).sum::<f64>().sqrt()
}

/// Grows the basis block by block from column `from` to `m` columns (the block at `from` is already there),
/// filling the projected matrix's upper part. Returns R, the coefficients of the final residual block, whose
/// orthonormal directions are left in columns m..m+b: op(V) = V H + V[m..m+b] R E^T.
fn expand(basis: &mut Basis, h: &mut Mat<f64>, from: usize, m: usize, b: usize, op: &impl Fn(&mut [f64])) -> Mat<f64> {
    let mut r = Mat::<f64>::zeros(b, b);
    let mut j = from;
    while j < m {
        let mut w = basis.columns(j, b).to_vec();
        op(&mut w);
        let coefficients = basis.orthogonalise(&mut w, j + b);
        h.as_mut().submatrix_mut(0, j, j + b, b).copy_from(coefficients.as_ref());
        r = orthonormalise_block(basis, &mut w, j + b);
        basis.set_columns(j + b, &w);
        j += b;
    }
    r
}

/// Orthonormalises the columns of a column-major block among themselves (Gram-Schmidt, twice) and returns R
/// with block_before = Q R. A column that vanishes (an invariant subspace was found) is replaced by a fresh
/// direction orthogonal to the first `columns` basis vectors, decoupled from the rest (its R column is zero).
fn orthonormalise_block(basis: &Basis, w: &mut [f64], columns: usize) -> Mat<f64> {
    let n = basis.n;
    let b = w.len() / n;
    let mut r = Mat::<f64>::zeros(b, b);
    for c in 0..b {
        let (done, rest) = w.split_at_mut(c * n);
        let column = &mut rest[..n];
        let before = norm(column);
        for _ in 0..2 {
            for p in 0..c {
                r[(p, c)] += remove_component(column, &done[p * n..(p + 1) * n]);
            }
        }
        let mut length = norm(column);
        r[(c, c)] = length;
        if length <= 1e-12 * before.max(f64::MIN_POSITIVE) {
            let mut fresh = random_columns(n, 1, (columns + c) as u64 + 11);
            basis.orthogonalise(&mut fresh, columns);
            for p in 0..c {
                remove_component(&mut fresh, &done[p * n..(p + 1) * n]);
            }
            column.copy_from_slice(&fresh);
            for p in 0..=c {
                r[(p, c)] = 0.0;
            }
            length = norm(column);
        }
        column.iter_mut().for_each(|v| *v /= length);
    }
    r
}

/// Subtracts from x its component along the unit vector q; returns the component.
fn remove_component(x: &mut [f64], q: &[f64]) -> f64 {
    let dot: f64 = x.iter().zip(q).map(|(a, b)| a * b).sum();
    x.iter_mut().zip(q).for_each(|(a, b)| *a -= dot * b);
    dot
}

fn norm(x: &[f64]) -> f64 {
    x.iter().map(|v| v * v).sum::<f64>().sqrt()
}

/// Columns stored column-major in one buffer.
struct Basis {
    n: usize,
    data: Vec<f64>,
}

impl Basis {
    fn new(n: usize, columns: usize) -> Self {
        Self { n, data: vec![0.0; n * columns] }
    }

    fn columns(&self, first: usize, count: usize) -> &[f64] {
        &self.data[first * self.n..(first + count) * self.n]
    }

    fn view(&self, columns: usize) -> MatRef<'_, f64> {
        MatRef::from_column_major_slice(self.columns(0, columns), self.n, columns)
    }

    fn set_columns(&mut self, first: usize, values: &[f64]) {
        self.data[first * self.n..first * self.n + values.len()].copy_from_slice(values);
    }

    fn set_matrix(&mut self, first: usize, values: MatRef<'_, f64>) {
        let (n, count) = (self.n, values.ncols());
        MatMut::from_column_major_slice_mut(&mut self.data[first * n..(first + count) * n], n, count).copy_from(values);
    }

    /// Removes the first `columns` directions from a column-major block (block classical Gram-Schmidt, twice)
    /// and returns the block's coefficients on them (columns x block).
    fn orthogonalise(&self, w: &mut [f64], columns: usize) -> Mat<f64> {
        let (n, b) = (self.n, w.len() / self.n);
        let v = self.view(columns);
        let mut total = Mat::<f64>::zeros(columns, b);
        for _ in 0..2 {
            let mut c = Mat::<f64>::zeros(columns, b);
            matmul(c.as_mut(), Accum::Replace, v.transpose(), MatRef::from_column_major_slice(w, n, b), 1.0, Par::rayon(0));
            matmul(MatMut::from_column_major_slice_mut(w, n, b), Accum::Add, v, c.as_ref(), -1.0, Par::rayon(0));
            total += &c;
        }
        total
    }

    /// The first `columns` columns times `coefficients` (columns x p): an n x p matrix.
    fn combine(&self, columns: usize, coefficients: MatRef<'_, f64>) -> Mat<f64> {
        let mut out = Mat::<f64>::zeros(self.n, coefficients.ncols());
        matmul(out.as_mut(), Accum::Replace, self.view(columns), coefficients, 1.0, Par::rayon(0));
        out
    }
}

/// b orthonormal pseudo-random start vectors (any generic start works; a fixed one keeps results reproducible).
fn orthonormal_start(n: usize, b: usize) -> Vec<f64> {
    let mut start = random_columns(n, b, 1);
    orthonormalise_block(&Basis::new(n, 0), &mut start, 0);
    start
}

/// Fixed pseudo-random column-major columns in [-0.5, 0.5) (xorshift).
fn random_columns(n: usize, b: usize, seed: u64) -> Vec<f64> {
    let mut state = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
    (0..n * b)
        .map(|_| {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            (state >> 11) as f64 / (1u64 << 53) as f64 - 0.5
        })
        .collect()
}
