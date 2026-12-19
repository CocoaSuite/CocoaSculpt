export function levelData({
  p,
  i,
  c,
  m,
  q = null,
  layers,
  active,
  level,
  groups = [],
}) {
  return { p, i, c, m, q, layers, active, level, groups };
}
export function setLevel(d, next) {
  let destination = d.levels?.[next];
  if (!destination) throw Error("Missing subdivision level");
  d.levels[d.level] = levelData(d);
  delete d.levels[next];
  Object.assign(d, destination);
}
export function pushLevel(d, next) {
  d.levels ??= {};
  d.levels[d.level] = levelData(d);
  Object.assign(d, next, { groups: [] });
}
export function topLevel(d) {
  return Math.max(d.level, ...Object.keys(d.levels || {}).map(Number));
}
