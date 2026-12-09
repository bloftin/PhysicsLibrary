# Convolution Lab

An attachable PhysicsLibrary computational resource for real discrete and continuous convolution. The browser opens `index.html` directly and runs entirely offline. Julia generates independent reference data; no Julia runtime or computation service is needed by readers.

## Learning views

- Flip and slide: original kernel, aligned signals, signed pointwise products and full output.
- Shifted responses: each input launches a scaled, delayed copy of the impulse response. The selected contribution is highlighted across plots and in the contribution table.
- Continuous bridge: midpoint rectangles, weighted contributions, cell width, and 8-128 cell comparisons against the continuous integral.
- Correlation comparison: real convention `r[n] = sum x[k] h[k-n]`, or its continuous integral. No convolution reflection. The shifted-response interpretation is disabled in this mode.
- Editable amplitudes and sequence indices; continuous shape, width, shift, gain and base-area normalization; playback, stepping, swap and output CSV export.
- Seven discrete and six continuous presets, including averaging, differences, delayed impulses, Gaussian smoothing, exponential decay and signed cancellation. Worked examples, assumptions and prediction exercises are below the plots.

## Mathematics and limits

Signals and coordinates are dimensionless. Stored sequences are zero-extended and the full linear output has N+M-1 samples. `fft.js` 4.0.4 provides a zero-padded FFT, never circular wraparound. Very small roundoff is hidden in readouts but not exported.

The browser integrates the continuous product with ODEX 2.0.4, with absolute/relative tolerances 1e-10, splitting at all input and transformed-kernel breakpoints. The input always has compact support, so this finite integration interval exactly covers the all-real convolution integral, including Gaussian/exponential tails wherever the input is nonzero. Only their drawing windows are finite (4 Gaussian standard deviations each side or 6 exponential time constants).

Julia independently uses exact `Rational{BigInt}` discrete scatter sums and 64-node Gauss-Legendre quadrature on each smooth piece. Nodes/weights come from the standard LinearAlgebra eigensolver. These are floating-point continuous references, not arbitrary-precision exact integrals. Closed-form triangle and exponential responses are checked separately.

Each continuous shifted-response component is `x(tau_j) h(t-tau_j) DeltaTau`. The finite components approximate the integral; they are not literal finite-height Dirac impulses. Midpoint convergence need not be monotone at discontinuities. Normalizing a base signal sets its area to one before signed gain; a zero-area signed kernel cannot be normalized this way. The LTI response picture assumes linearity, time invariance and zero-state response.

## Rebuild

Use Julia 1.10.12, Node 22+ and pnpm 11.25.0. Dependencies are pinned. Initial installation may need network access; subsequent builds can use the pnpm cache.

```sh
julia --startup-file=no --project=. convolution-lab.jl
julia --startup-file=no --project=. test/runtests.jl
pnpm install --frozen-lockfile --ignore-scripts
node --test test/model.test.mjs
node build.mjs
python3 build.py
python3 test/package_test.py
```

In the repository, publication goes to `data/examples/convolution-lab/`. When the source ZIP is extracted outside the repository, rebuilding writes `dist/`. The ZIP also includes the prebuilt viewer and notices, so its root `index.html` works immediately without installing packages. To check it with Playwright, provide Playwright in `NODE_PATH` if not locally available, then run `node test/viewer.cjs`; `BROWSER_EXECUTABLE` may point to installed Chrome/Edge. Screenshots/download checks go to ignored `qa/`.

## Attach to an article

After deployment, upload the small `computational-resources.json` in this source directory to the article's filebox. It registers resource `convolution-lab` from the site catalog. The resource can be reused by multiple articles; no specific article is hard-coded. Public explorer: `https://images.physicslibrary.org/examples/convolution-lab/index.html` after deployment. Do not upload the entire source folder to a filebox.

## References and licensing

Original visualizations and explanations, guided by MIT Signals and Systems Lecture 4 (Oppenheim) and UC Berkeley EECS20N convolution notes, linked in the viewer. Code GPLv3 or later; original explanations/data CC BY-SA 4.0. Bundled D3, Lucide, FFT.js and ODEX retain their licenses in `THIRD-PARTY.txt`. Data are mathematical computations, not measurements.
