import * as THREE from 'three'
import { fieldSizes } from './courses/catalog'
import type { CourseTrack } from './track'
import type { Racer } from './ui'

/** Shade the receiving surface itself. A projected disc would float over wires,
 * clip through a bank or follow a marble out over empty air at a jump. */
export function marbleContacts(group: THREE.Group, track: CourseTrack) {
  const capacity = Math.max(...fieldSizes)
  const centers = Array.from({ length: capacity }, () => new THREE.Vector3())
  const colors = centers.map(() => new THREE.Color())
  const count = { value: 0 }
  const shade: THREE.Material['onBeforeCompile'] = shader => {
    shader.uniforms.marbleCount = count
    shader.uniforms.marbleCenters = { value: centers }
    shader.uniforms.marbleColors = { value: colors }
    shader.uniforms.invRadiusSq = { value: 1 / (track.radius * track.radius) }
    shader.fragmentShader = `
      uniform int marbleCount;
      uniform vec3 marbleCenters[${capacity}];
      uniform vec3 marbleColors[${capacity}];
      uniform float invRadiusSq;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      // Reconstruct the point in world space for either broadcast camera.
      vec3 point = cameraPosition - vViewPosition * mat3(viewMatrix);
      for (int i = 0; i < marbleCount; ++i) {
        vec3 delta = point - marbleCenters[i];
        float d2 = dot(delta, delta) * invRadiusSq;
        // Full at contact, fading to zero two radii from the center.
        float proximity = saturate((4.0 - d2) / 3.0);
        float shade = proximity * proximity;
        outgoingLight *= 1.0 - 0.85 * shade * shade;
        outgoingLight += marbleColors[i] * shade;
      }
      #include <opaque_fragment>
    `)
  }
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !object.receiveShadow) return
    const mat = object.material
    if (mat instanceof THREE.MeshStandardMaterial && mat.depthWrite) mat.onBeforeCompile = shade
  })
  // Keep references to the interpolated centers. A rematch can replace the
  // entire field without recompiling the track materials.
  return (racers: Racer[], balls: THREE.Mesh[]) => {
    count.value = balls.length
    for (const [i, ball] of balls.entries()) {
      centers[i] = ball.position
      colors[i].set(racers[i].color).multiplyScalar(track.id === 'spectral' ? .58 : .055)
    }
  }
}
