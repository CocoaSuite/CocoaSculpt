# CocoaSculpt 0.2.2 feature matrix

Status applies only to the behavior described. Tested means a passing automated check or a visual inspection of that specific behavior. See TESTS.md for the environment.

## Fully implemented and tested

| Area | Verified scope |
|---|---|
| Startup | Welcome chooser, editable sphere, procedural rabbit, new project reset |
| Quad Remesh | Solid and Surface generation, closed edges on test solids, attribute projection, quad wire display, project persistence, Catmull-Clark and OBJ quad round trip |
| Scrape, Trim, Flatten and Polish | One-sided cuts, right-angle bevels, unchanged planar faces, brush undo and transformed edge tests |
| Geometry | Actual indexed vertex displacement with Draw, Inflate, Smooth, mirrored X strokes, fully masked vertex protection, nonuniform object scaling |
| History | Two consecutive strokes undone and redone, object deletion undone, layer delta history |
| Construction | Second sphere, selection, translate gizmo, topology worker remesh of overlapping solids |
| Mesh library | Smooth/simple subdivision, split components, reduction, voxel union, difference and intersection, local symmetry and independent level storage |
| Painting and layers | Vertex color changes, layer displacement edits, project reload with colors and displacement |
| Project handling | Native download and reopen, recovery of saved scene counts, future version rejection, invalid OBJ rejection |
| Model exchange | Single selected mesh exported and re-imported for GLB, embedded glTF, OBJ, STL and PLY |
| Input and layout | Mouse strokes, simulated pen and touch sequences, zoom, interruption, three viewport sizes |
| Presentation | PNG download |
| Face group primitives | Connected islands, mask conversion, group color application in unit tests |

## Implemented but not fully tested

- Build, Sculpt, Topology, Paint and Present tool switching. Searchable commands and brushes, favorites, drag ordering, history list, persistence of settings, compact menus, scale and reset.
- Orthographic projection, axis view changes, six views, pan, wireframe, floor, grid, world axes, material environment, MatCap import, adjustable lighting, transparent rendering, JPEG and turntable playback.
- Cube, rounded cube, UV sphere, icosphere, cylinder, capsule, cone, disc, torus, tube, plane, surface placement and tube through surface points.
- Object visibility, locking, rename, duplicate, isolate, row ordering, grouping as a selection set, parenting, unparenting, local/global gizmos, snap interval, rotation, scaling, numerical transforms, X alignment and distribution.
- Clay, Clay Strips, Move, Grab, Snake Hook, Crease, Pinch and Twist. Eraser, color sampling, blend and fill. Strength, size, spacing, hardness, pressure response, stabilization, falloff presets, alpha import, saved brush settings, mirrored cursors, Y/Z and radial symmetry, plane overlays.
- Invert, clear, blur, sharpen, grow, shrink, rectangle, lasso and connected masks. Layer rename, duplicate, lock, visibility, negative intensity, merge down and flatten. Reference image import, translate, rotate, scale, opacity, lock, hide and delete.
- Worker cancellation, weld, center origin, flip normals, apply transforms, material presets, RGB/hex editing and swatches. PWA installation prompts depend on the browser.

## Partially implemented

| Area | Boundary |
|---|---|
| Topology | Voxel Booleans are destructive and approximate. Resolution uses longest-axis cell count. Use closed solids. Mesh cleanup is limited. Subdivision levels preserve independent edits without transferring subsequent changes between resolutions. |
| Sculpt | Weighted brush approximations. Snake Hook stretches existing vertices. Trim moves vertices toward a plane. Clay Strips uses a tighter plane falloff. Freehand, Dots, Line and release Stamp are available. Pressure uses an exponent and size mix. |
| Groups and scene | Face groups support names, mask recall and fill. No per-group hiding. Parenting propagates committed transforms. The object list is flat. Selection sets do not create transform nodes. A box marks the active Build object. The right dock resizes. Other panels collapse. |
| Paint and references | Vertex colors only. Native color picker and saved swatches. References are pinned screen overlays without camera assignments or world planes. Custom MatCaps and brush alpha images last for the current session. |
| Exchange | Static meshes with optional quads in OBJ and native projects. Other formats use triangles. Imports bake transforms, weld coincident matching colors and regenerate normals. Material transfer is limited to common glTF properties. Textures, rigs, animations, UVs, external glTF files and OBJ material sidecars are not preserved. Decimate manually before export. |
| Performance | BVH queries, localized edits, worker topology and configurable pixel ratio. Import, BVH construction, snapshots, project I/O and some utilities run on the UI thread. Large scenes can stall. History and the last autosave are local and finite. |
| Platforms | WebGL 2 browser build, PWA assets, touch layout and Electron NSIS packaging configuration. Real iPadOS, pencil hardware, Windows build, signing remain unverified. |
| Ecosystem | File interchange only. No verified launch or direct receiving API. |

## Not implemented

Dynamic topology, feature-guided quad retopology, automatic hole patching, non-destructive Boolean preview, fully linked multiresolution, brush curve editing, anchored or drag-stamp projection, UV texture painting, FBX, depth of field, ambient occlusion, contact shadows, turntable video capture, WebGPU, OPFS, adaptive render resolution, native iPad packaging, tutorial walkthrough, automatic project migrations and cross-app deep links.
