import { Object3D } from "three";
function transform(d) {
  let o = new Object3D();
  o.position.fromArray(d.pos);
  o.rotation.fromArray(d.rot);
  o.scale.fromArray(d.scale);
  o.updateMatrix();
  return o;
}
export function descendants(objects, root) {
  let ids = new Set([root.id]),
    result = [];
  for (let changed = true; changed;) {
    changed = false;
    for (let d of objects)
      if (ids.has(d.parent) && !ids.has(d.id)) {
        ids.add(d.id);
        result.push(d);
        changed = true;
      }
  }
  return result;
}
export function changeTransform(a, d, mutate) {
  if (d.locked) return;
  a.edit("Transform", () => {
    let before = transform(d).matrix.invert();
    mutate();
    let delta = transform(d).matrix.multiply(before);
    for (let child of descendants(a.doc.objects, d)) {
      if (child.locked)
        throw Error("Unlock children before moving this parent");
      let o = transform(child);
      o.applyMatrix4(delta);
      child.pos = o.position.toArray();
      child.rot = o.rotation.toArray().slice(0, 3);
      child.scale = o.scale.toArray();
    }
  });
}
export function parent(a) {
  if (!a.unlocked() || a.selected.length < 2)
    return a.notify("Select children, then the parent with Shift");
  a.edit("Parent", () => {
    for (let d of a.selected)
      if (d !== a.d) {
        if (descendants(a.doc.objects, d).includes(a.d))
          throw Error("Cannot parent to a descendant");
        d.parent = a.d.id;
      }
  });
}
export function group(a) {
  if (!a.unlocked()) return;
  a.edit("Group", () => {
    let id = crypto.randomUUID();
    for (let d of a.selected) d.group = id;
  });
}
export function distribute(a) {
  if (!a.unlocked() || a.selected.length < 3)
    return a.notify("Select three or more objects");
  let arr = a.selected.sort((l, r) => l.pos[0] - r.pos[0]);
  let x = arr[0].pos[0],
    step = (arr.at(-1).pos[0] - x) / (arr.length - 1);
  a.edit("Distribute X", () =>
    arr.forEach((d, i) => (d.pos[0] = x + i * step)),
  );
}
