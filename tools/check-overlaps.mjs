// npm run test:overlaps -- [courseId ...]
// Find potential z-fighting in the starting scenery. Shared edges are OK.
// Hidden joints can flag too, so inspect candidates in motion. We skip
// opposite-facing triangles and pairs that share a material.
import { createServer } from 'vite'
import { Vector3, Box3, Triangle, Plane } from 'three'

// Load the same scenery as the browser, including Vite's asset imports.
const vite = await createServer({
  configFile: false, envFile: false, appType: 'custom',
  server: { middlewareMode: true, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
})
const tolerance = 4e-5 // allow for Float32 rounding at the far ends of the larger tracks

// Canvas painting and image decoding have no effect on mesh positions.
const context = new Proxy({
  createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
}, { get: (target, key) => target[key] ?? (() => context) })
globalThis.document = {
  createElement: () => ({ getContext: () => context }),
  createElementNS: () => ({ addEventListener() {} }),
}
globalThis.Path2D = class { constructor() { return context } }

function triangles(root) {
  const faces = []
  root.updateMatrixWorld(true)
  root.traverseVisible(mesh => {
    if (!mesh.isMesh) return
    const { geometry, material } = mesh
    const { index, attributes, drawRange } = geometry
    const corners = index?.count ?? attributes.position.count
    // Three.js draws multi-material meshes one geometry group at a time.
    const groups = Array.isArray(material) ? geometry.groups : [{ start: 0, count: corners }]
    const world = mesh.matrixWorld.clone()
    const vertex = i => new Vector3().fromBufferAttribute(attributes.position, index ? index.getX(i) : i).applyMatrix4(world)
    for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(k, world)
        world.premultiply(mesh.matrixWorld)
      }
      for (const group of groups) {
        const mat = Array.isArray(material) ? material[group.materialIndex] : material
        if (!mat?.visible || !mat.depthWrite) continue
        const start = Math.max(drawRange.start, group.start)
        const end = Math.min(corners, drawRange.start + drawRange.count, group.start + group.count)
        for (let i = start; i + 2 < end; i += 3) {
          const points = [vertex(i), vertex(i + 1), vertex(i + 2)]
          const triangle = new Triangle(...points)
          if (triangle.getArea() < 1e-6) continue
          const plane = triangle.getPlane(new Plane())
          const box = new Box3().setFromPoints(points)
          faces.push({ id: faces.length, material: mat, points, plane, box })
        }
      }
    }
  })
  return faces
}

// Split on the widest spread of triangle centers so a giant floor cannot
// force the entire course into a single bucket.
function spatialIndex(faces) {
  const box = new Box3(), centers = new Box3(), center = new Vector3()
  for (const face of faces) {
    box.union(face.box)
    centers.expandByPoint(face.box.getCenter(center))
  }
  if (faces.length < 24) return { box, faces }
  const size = centers.getSize(new Vector3()).toArray()
  const axis = size.indexOf(Math.max(...size))
  const mid = centers.getCenter(center).getComponent(axis)
  const left = [], right = []
  for (const face of faces) {
    const x = face.box.getCenter(center).getComponent(axis)
    if (x < mid) left.push(face)
    else right.push(face)
  }
  if (!left.length || !right.length) return { box, faces }
  return { box, left: spatialIndex(left), right: spatialIndex(right) }
}

// Clip one triangle against the three inward edge planes of its neighbor.
// Merely touching along an edge has zero area and is fine.
function overlap(a, b) {
  let polygon = a.points
  for (let i = 0; i < 3; i++) {
    const start = b.points[i], end = b.points[(i + 1) % 3]
    const inward = new Vector3().subVectors(end, start).cross(b.plane.normal).negate()
    const edge = new Plane().setFromNormalAndCoplanarPoint(inward, start)
    const clipped = []
    for (let j = 0; j < polygon.length; j++) {
      const p = polygon[j], q = polygon[(j + 1) % polygon.length]
      const d = edge.distanceToPoint(p), e = edge.distanceToPoint(q)
      if (d >= 0) clipped.push(p)
      if ((d < 0) !== (e < 0)) clipped.push(p.clone().lerp(q, d / (d - e)))
    }
    if (clipped.length < 3) return
    polygon = clipped
  }
  let area = 0
  for (let i = 2; i < polygon.length; i++) area += new Triangle(polygon[0], polygon[i - 1], polygon[i]).getArea()
  if (area < 1e-6) return
  const center = polygon.reduce((v, p) => v.add(p), new Vector3()).divideScalar(polygon.length)
  return { area, center }
}

const label = face => '#' + (face.material.color?.getHexString() ?? face.material.type)
const onPlane = (a, b) => a.points.every(p => Math.abs(b.plane.distanceToPoint(p)) <= tolerance)
function audit(root) {
  const faces = triangles(root)
  if (!faces.length) throw new Error('No visible depth-writing triangles to check')
  const tree = spatialIndex(faces), hits = new Map()
  const bounds = new Box3()
  function visit(a, node) {
    if (!bounds.intersectsBox(node.box)) return
    if (!node.faces) {
      visit(a, node.left)
      visit(a, node.right)
      return
    }
    for (const b of node.faces) {
      if (a.id >= b.id || a.material === b.material || !bounds.intersectsBox(b.box)) continue
      if (a.plane.normal.dot(b.plane.normal) < .999995 || !onPlane(a, b) || !onPlane(b, a)) continue
      const hit = overlap(a, b)
      if (!hit) continue
      const key = [label(a), label(b)].sort().join(' vs ')
      const row = hits.get(key) ?? { key, area: 0, pairs: 0, largest: hit }
      row.pairs++
      row.area += hit.area
      if (hit.area > row.largest.area) row.largest = hit
      hits.set(key, row)
    }
  }
  for (const face of faces) {
    bounds.copy(face.box).expandByScalar(tolerance)
    visit(face, tree)
  }
  if (hits.size) process.exitCode = 1
  console.log(faces.length, 'triangles,', hits.size, 'candidate groups')
  for (const row of [...hits.values()].sort((a, b) => b.area - a.area)) {
    const xyz = row.largest.center.toArray().map(n => n.toFixed(3)).join(', ')
    console.log(' ', row.area.toFixed(5), 'units² across', row.pairs, 'pairs, sample at', xyz, row.key)
  }
}

try {
  const { courseIds } = await vite.ssrLoadModule('/src/courses/catalog.ts')
  const { buildTrack } = await vite.ssrLoadModule('/src/track.ts')
  const { createCourseScenery } = await vite.ssrLoadModule('/src/scenery.ts')
  const { createCheckpointRace } = await vite.ssrLoadModule('/src/checkpointRace.ts')
  const { checkpointStations, hasCheckpoints } = await vite.ssrLoadModule('/src/courses/checkpoints.ts')
  const ids = process.argv.slice(2)
  for (const id of ids.length ? ids : courseIds) {
    if (!courseIds.includes(id)) throw new Error('Unknown course ' + id + '. Expected one of ' + courseIds.join(', '))
    const track = buildTrack(id)
    const root = createCourseScenery(track)
    root.setRaceTime?.(0)
    const stations = hasCheckpoints(id) ? checkpointStations(id, track.sections) : undefined
    const formats = stations ? ['knockout', 'endurance'] : ['']
    for (const format of formats) {
      if (stations) root.updateStations(createCheckpointRace(track, 6, stations, format).gates, 0)
      process.stdout.write([id, format].filter(Boolean).join(' ') + ' — ')
      audit(root)
    }
  }
} finally {
  await vite.close()
}
