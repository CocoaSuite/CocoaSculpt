# Test record · 19 December 2026

Linux, Node 24.24, Vite 7.3.8, Playwright with headless Chromium and SwiftShader. The physical device and public deployment checks listed below remain open.

## Checks run

- The initial release passed 6 of 6 Node tests for binary round trips, future version rejection, subdivision, decimation, components, voxel operations, transformed mirrored masks and sparse history, face groups, level preservation and symmetrization.
- bash check.sh workflow input bad passed. The browser suite launched the sphere, changed coordinates using Draw and Inflate, smoothed, checked bilateral displacement, reversed and replayed strokes, and checked masked positions. It added and transformed an overlapping sphere, sculpted it, deleted and restored it, remeshed in a worker, painted and added a displacement layer. It downloaded a native file and reopened it after a new project. Geometry checksum, nonempty colors and nonzero layer displacement were checked. Each format was exported from a selected mesh and imported again. Recovery compared object count and index lengths. Successful import does not prove lossless material transfer.
- Additional Chromium checks passed for rapid movement and interrupted simulated pen strokes, pen selection of Clay, touch orbit without deformation, zoomed sculpting, translate gizmo drag, malformed OBJ and future project rejection, repeated new projects and PNG download.
- npm run build passed. Vite warned that the main bundle exceeded 500 kB. The bundled geometry, render and file exchange libraries are available locally.
- bash preview.sh screens passed. Production reload succeeded with network disabled. The file-open HTML version loaded and subdivided from 25,920 to 103,680 triangles. Screenshots were captured at 1920 × 1080, 1366 × 768 and 1024 × 768 landscape. The tablet screenshot exercises responsive CSS in Chromium.
- bash offline.sh passed two offline reloads and worker subdivision with the static build served from /CocoaSculpt/ under a temporary HTTP root.

## Measured CPU geometry work

One run of node tests/bench.js on the development host. Setup includes UV sphere generation, vertex welding, normal computation, BVH and adjacency. The dab time is the seventh sorted measurement of twelve direct Draw samples with radius 0.09 on a unit sphere and no mirroring. The last column counts distinct touched vertices across that stroke.

| Triangles | Setup ms | Dab ms | Vertices touched |
|---:|---:|---:|---:|
| 10,200 | 54 | 0.25 | 6 |
| 100,488 | 305 | 0.51 | 92 |
| 499,848 | 1,500 | 0.96 | 444 |
| 1,002,000 | 3,194 | 1.28 | 876 |
| 1,252,160 | 3,345 | 1.43 | 1,094 |

These timings exclude browser rendering, ray picking, input, snapshots, GC variability and file handling. They cannot be converted into a viewport FPS guarantee. Setup at one million triangles can block input for seconds. Large brush coverage, expensive history actions and dense projects need further profiling.

## Outstanding checks

Physical iPad, Pencil and palm rejection, real tablet drivers, Safari and Firefox, Windows installer and signing, installation and updates on a deployed origin, device memory limits, material fidelity across third-party applications, sustained high-resolution strokes and long-session stability remain unverified. Check FEATURES.md before production use.

## Version 0.2.0

All 15 Node tests passed. The added cases check edge pairing on sphere, cube, torus, cylinder and rounded cube, a known paint and mask field, open plane handling, Catmull-Clark, level persistence, corrupt quad rejection, mixed-object OBJ round-trip, export transform isolation and diagonal-free smoothing.

Run bash check.sh quad-browser to reproduce the browser verification. The starter sphere produced 5,138 quad faces for a target of 5,000. The test checked the wire overlay, undo and redo, a Draw stroke, four-corner OBJ faces and fourfold smooth subdivision.

## Version 0.2.1

All 15 Node tests and the production build passed. Run bash check.sh touch input for browser checks. Chromium touch emulation exercised double-tap undo and triple-tap redo with finger sculpting both enabled and disabled, single dabs, drag strokes, cancellation, multi-touch rejection, slider taps inside the expanded hit areas at 390 and 1024 CSS pixels wide, panel swipe isolation, pen input, orbit, zoom and translation. Physical iPadOS testing remains outstanding.

## Version 0.2.2

The 13 scrape regression tests cover off-center picks on both sides of a square edge, planar faces, no outward movement, undo/redo, overlapping dabs, mask and mirror behavior, disconnected surfaces, sparse geometry, nonuniform transforms and displacement layers. Run bash check.sh scrape-browser for the interactive cube checks. The browser test measures the cut directly from the edited vertices, checks that each drag is a single undo action and verifies the default-size cross section.
