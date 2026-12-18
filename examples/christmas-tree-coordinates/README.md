# Christmas Tree Coordinates (CTP01)

Offline computational companion to PhysicsLibrary article 1656, [Christmas Tree Coordinate System](https://physicslibrary.org/encyclopedia/ChristmasTreeCoordinateSystem.html), version 2, read 2026-12-18.

## Explore

- Rotatable equal-scale 3D envelope, tapered/twisted grid, ornament, coordinate curves and surfaces.
- Linked horizontal (x,y) and meridional (r,z) views. Both support pointer dragging and keyboard arrow keys.
- Independent radial depth, angular label and height. Profile height/radius/exponent and signed winding are adjustable.
- Forward mapping and Cartesian inverse conversion, with axis/apex ambiguity and outside-envelope status made explicit.
- Local coordinate tangents, nonorthogonality angles, Jacobian, axial pitch and envelope volume.
- Twelve presets, including all three worked article examples, untwisted/twisted cylinders, reverse winding and singular/outside points.
- Coordinate-curve animation, individual steps, camera reset, height-curve CSV, substantial mathematical explanations and solved prediction exercises.

The model is `R(z)=R0*(1-z/H)^p` or constant `R0`, `psi(z)=2*pi*N*z/H`, and `(x,y,z)=(rho*R*cos(theta+psi),rho*R*sin(theta+psi),z)`. All physical lengths are metres. Internal/exported angles are radians; the marked angle control/readouts are degrees. The scene uses `(x,z,-y)` for Three.js's upward-y convention, a proper rotation with no spatial stretching.

The ideal envelope is not a real branching tree. Grid twist is a change of coordinate labels, not a mechanical rotation. Red/gold markers on the reference strand have equal height spacing, not equal arc-length spacing. Spatial surfaces are sampled meshes and drawing curves are interpolated; numerical readouts use the analytic map. Tangent arrows are normalized for directional comparison, while the table shows actual derivatives. The geometry display is withheld at the collapsed apex. Axis angle is undefined. For p<1 the profile slope diverges at the apex. At a cylindrical top there is no radial collapse.

Radial control range is 0-1.5. Inverse queries outside that editable range are reported but leave the probe unchanged. A query with nonzero radius at a tapered apex has no finite chart label. Outside-height inputs are rejected. Selecting 360 degrees is equivalent to zero; unwrapped winding is retained separately.

## Reproduce and verify

Use Julia 1.10.12, Node 22+, pnpm 11.25.0 and Python 3.11+. Pinned Julia dependencies are standard libraries; browser dependencies are bundled into the static viewer. The initial JS dependency installation can need the network.

```sh
julia --startup-file=no --project=. christmas-tree-coordinates.jl
julia --startup-file=no --project=. test/runtests.jl
pnpm install --frozen-lockfile --ignore-scripts
node --test test/model.test.mjs
node build.mjs
python3 build.py
python3 test/package_test.py
```

Julia evaluates 732 points with 256-bit BigFloat arithmetic. It constructs coordinate tangents by multiplying a rotation matrix by a local derivative matrix, and evaluates the determinant independently. CSV values are rounded to Float64 for browser comparison; blank fields denote undefined values, never zero. Browser tests also compare derivatives to independent central finite differences and check inverse round trips, winding direction, volume/Jacobian invariance, cylindrical limits, seams and singularities.

The repository build publishes `data/examples/christmas-tree-coordinates/`. Extracting the source ZIP elsewhere and rebuilding writes `dist/`. Its root `index.html` also works immediately with the included prebuilt viewer. No server or Julia runtime is needed by readers. WebGL 2 enables 3D; the numeric and linked 2D views remain usable without it. With JavaScript disabled, the guide and data links remain available.

Run `node test/viewer.cjs` with Playwright available locally or through `NODE_PATH`. `BROWSER_EXECUTABLE` can select installed Edge/Chrome. Ignored `qa/` contains responsive screenshots and the CSV download check. This suite inspects 3D/canvas pixels, orbit/animation changes, controls, singularities, inverse conversion, pointer/keyboard interaction, offline requests, fallback and no-JS behavior.

## Deploy and attach

Deploy the generated static directory and the catalog entry through the normal repository deployment. Then upload the small `computational-resources.json` from this source folder to the CTP01 article's filebox. It registers catalog resource `christmas-tree-coordinates`. Explorer after deployment: `https://images.physicslibrary.org/examples/christmas-tree-coordinates/index.html`. No schema or Apache changes are required; nothing in this project automatically attaches to or alters a production article.

Original code GPLv3 or later; original explanations, graphics and data CC BY-SA 4.0. Bundled Three.js, D3 and Lucide retain their licenses in `THIRD-PARTY.txt`. The resource follows the article's construction and references; it does not claim a new coordinate theory.
