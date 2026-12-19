import {
  symmetrize,
  quadRemesh,
  merge,
  separate,
  reduce,
  voxel,
  subdivide,
} from "./topology.js";
self.onmessage = async ({
  data: { ds, mode, n, passes, fraction, method, target },
}) => {
  try {
    let d = ds[0];
    let result =
      mode === "Quad Remesh"
        ? await quadRemesh(d, method, target, passes, (progress) =>
            postMessage({ progress }),
          )
        : mode.startsWith("Symmetrize")
          ? symmetrize(d, "XYZ".indexOf(mode.at(-1)))
          : mode === "Merge"
            ? merge(ds)
            : mode === "Separate"
              ? separate(d)
              : mode === "Decimate"
                ? await reduce(d, fraction)
                : mode.includes("Subdivide")
                  ? subdivide(d, mode === "Subdivide smooth")
                  : voxel(ds, mode, n, passes, (progress) =>
                      postMessage({ progress }),
                    );
    postMessage({ result });
  } catch (e) {
    postMessage({ error: e.message });
  }
};
