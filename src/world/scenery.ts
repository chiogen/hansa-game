import * as THREE from 'three'

export type Point = [number, number, number]

// Batch repeated models into one draw call per primitive.
export function scenery() {
  const group = new THREE.Group()
  const triangle = new THREE.Shape()
  triangle.moveTo(-0.5, 0)
  triangle.lineTo(0.5, 0)
  triangle.lineTo(0, 1)
  triangle.closePath()
  const shapes = {
    gable: new THREE.ExtrudeGeometry(triangle, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5),
    box: new THREE.BoxGeometry(),
    pine: new THREE.ConeGeometry(0.5, 1, 7),
    rock: new THREE.DodecahedronGeometry(0.5),
    spire: new THREE.ConeGeometry(0.7, 1, 4, 1, false, Math.PI / 4),
  }
  const material = new THREE.MeshStandardMaterial({ flatShading: true })
  type Shape = keyof typeof shapes
  const batches = new Map<Shape, { matrix: THREE.Matrix4, color: THREE.Color }[]>()
  function add(shape: Shape, color: string, position: Point, size: Point, angle = 0) {
    const matrix = new THREE.Matrix4().makeRotationY(angle)
    matrix.scale(new THREE.Vector3(...size)).setPosition(...position)
    if (!batches.has(shape)) batches.set(shape, [])
    batches.get(shape)!.push({ matrix, color: new THREE.Color(color) })
  }
  function finish() {
    for (const [shape, parts] of batches) {
      const mesh = new THREE.InstancedMesh(shapes[shape], material, parts.length)
      parts.forEach(({ matrix, color }, index) => {
        mesh.setMatrixAt(index, matrix)
        mesh.setColorAt(index, color)
      })
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
    return group
  }
  return { add, finish }
}
