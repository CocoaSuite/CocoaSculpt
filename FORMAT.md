# .cocoasculpt version 1

A ZIP container with stored entries. The UTF-8 manifest.json holds an object with integer version 1 and a scene. Each typed array is replaced recursively with a descriptor such as `{"bufferPath":"buffers/0.bin","type":"Float32Array"}`. Each buffer entry holds packed native typed array bytes on supported little-endian platforms. Offsets start at zero. There is no padding. Paths are unique. Unknown versions are rejected before editing. A later version should add a migration before geometry validation. No older production version exists.

The scene contains a project name, ordered objects, references, camera and settings. World units are arbitrary, Y is up. Camera stores world position, orbit target and zoom. Settings include projection, FOV, display flags, background, lights and shading. References use embedded PNG, JPEG or WebP data URLs and screen coordinates in CSS pixels.

Object fields include id, name, pos, rot (XYZ radians), scale, color, roughness, metalness, opacity, emissive, visible and locked. Optional parent refers to an object ID. Group membership uses a shared group ID. Object transforms are stored in world coordinates.

Mesh fields

| Key | Meaning |
|---|---|
| p | Float32 XYZ triples of evaluated local positions |
| i | Uint32 vertex indices, three per render triangle |
| q | Optional Uint32 quad indices. Each A B C D face corresponds to A B C and A C D in i. Invalid pairs are rejected. |
| c | Float32 linear RGB triples before mask darkening |
| m | Float32 protection values from 0 to 1 |
| layers | Ordered records with name, visible, locked, factor and Float32 XYZ delta |
| active | Layer index or −1 for the base |
| groups | Optional named sets of Uint32 offsets into i, one per triangle |
| level | Active subdivision index |
| levels | Optional map from inactive level number to independent mesh fields |

The base is p minus the sum of visible layer deltas multiplied by their factors. Do not add deltas again when loading. BVHs, normals, adjacency, UI preferences, recent files, selection, history and custom MatCap/brush tip images are transient or local. Save portable GLB files separately for asset interchange. Limit project size to comfortably below 512 MB including uncompressed buffers. Loading, saving and editing require additional memory.
