# CocoaSculpt 0.1.0

A local-first WebGL 2 sculpting editor. The archive contains the editable Vite project, production assets, standalone HTML, test scripts, screenshots and Windows packaging configuration.

## Open the editor

For immediate use, extract the archive and open CocoaSculpt.html in a WebGL 2 capable desktop browser. The HTML embeds its worker, icons and code. Save a project file regularly. Local file storage behavior varies by browser.

For development, install Node 24 and run the following from the extracted project root.

```sh
npm ci
npm run dev
```

For the installable version run `npm run build` and `npx vite preview`. Use the printed localhost address. Hosted installs need HTTPS. Wait for the initial online load before going offline. Use the browser's install command or Add to Home Screen on iPad. Close all open tabs of the app to activate a waiting update.

## A first sculpt

1. Choose **Start from Sphere** for a 25,920 triangle mesh. **Start from Base Mesh** loads Clover, an original procedural rabbit built from 26 objects. Reopen the chooser under Help → Welcome.
2. Drag on the surface with Draw. X symmetry starts enabled. Hold Shift to smooth. Hold Ctrl to reverse a supported brush. Click a different object once to select it, then stroke. Use Mask to protect a region. Mask → Clear removes protection.
3. Add a detail layer under Sculpting layers. Toggle the eye and adjust intensity. A hidden, locked or zero-intensity active layer blocks deformation. Select Base mesh to edit beneath it.
4. Choose Build and add primitives. Use the gizmo or Transform fields. Draw tube places a curve through clicks on existing surfaces. Use Finish tube or Enter. Esc cancels.
5. Shift-select rows in Objects, or choose All. Topology → Merge keeps the separate shells. Remesh combines overlapping closed solids into a triangulated surface. Start at 72 cells across the longest side. Subtract cuts later rows from the first selected row in scene order. Voxel operations reset color, mask and group data. Save before increasing resolution.
6. Use Paint for vertex color. A white base material gives the closest match to the chosen color. Face groups can be created from a mask, then filled or recalled as masks. Present controls the camera, background, lighting, turntable and still output.
7. Save downloads a portable .cocoasculpt file. Save As asks for a name. The asterisk stays until a manual save. Auto-saved means a browser-local recovery snapshot exists. Recent projects are the last four named saves on this origin. File → Recover autosave loads the single most recent recovery snapshot.

## Deployment

For GitHub Pages create or use CocoaSuite/CocoaSculpt, push the extracted source including .github/workflows/pages.yml to main, and choose GitHub Actions as the Pages source in Settings → Pages. The deployment workflow installs dependencies, runs unit tests, builds and publishes dist. The alternative static archive can be extracted at the root of any HTTPS static host. Keep index.html and sw.js together. All asset paths are relative. No deployment has been verified.

## Windows

On Windows run npm ci in the root. Then run npm install and npm run dist from desktop. The Electron wrapper rebuilds and loads the self-contained HTML. The NSIS target produces an unsigned installer in desktop/dist. This configuration has not been built or exercised on Windows. Check file downloads, GPU rendering, pen pressure and project recovery before distribution.

## Verification

Run npm test and node tests/bench.js. On Linux with Bash, run bash check.sh workflow input bad followed by npm run build and bash preview.sh screens. Chromium comes from the test dependency or CHROME. The suites use ports 5192 and 5193, temporary files under /tmp, and a software WebGL renderer. See TESTS.md for measured scope. See FEATURES.md for limitations, FORMAT.md for file details, ARCHITECTURE.md for module boundaries and SHORTCUTS.md for controls.

Runtime library notices are in public/THIRD_PARTY.txt. No third-party starter models or remote assets are required.
