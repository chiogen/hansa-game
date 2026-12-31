import * as THREE from 'three'
import type { PortId } from '../content/firstVoyage'

// Chart coordinates are in the XZ plane, with north along negative Z.
export const harbors = {
  lubeck: { town: [-9, 1.65], berth: [-5.7, 0.1] },
  rostock: { town: [9, 0.1], berth: [5.7, -1.15] },
} as const satisfies Record<PortId, { town: [number, number], berth: [number, number] }>

export function lanePoint(fraction: number) {
  const [x, z] = harbors.lubeck.berth
  const [endX, endZ] = harbors.rostock.berth
  return new THREE.Vector3(x + (endX - x) * fraction, 0.08,
    z + (endZ - z) * fraction - Math.sin(Math.PI * fraction) * 1.6)
}

type Point = [number, number, number]

// Batch repeated models into one draw call per primitive.
function scenery() {
  const group = new THREE.Group()
  const shapes = {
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

// Land, sand, foam and shallow water share a single continuous shoreline.
const shore = [
  [-44,-3], [-19,-4], [-16,-1.7], [-14,-2.5], [-12,-1], [-11,0.3],
  [-9,0.4], [-7.3,1], [-6.6,2.4], [-5,3], [-4,2.5], [-2.7,2.9],
  [0,4.8], [2,3.8], [3.7,1.8], [5,2.6], [6.8,1.2], [7.6,-0.8],
  [9,-1.1], [10,-1.7], [12,-1.6], [13,-2.8], [15,-2.6], [17,-4.6], [44,-2],
]

function coastZ(x: number) {
  const i = shore.findIndex(([end]) => end > x)
  const [left, a] = shore[i - 1]
  const [right, b] = shore[i]
  return a + (b - a) * (x - left) / (right - left) + 0.13 * Math.sin(x * 5)
}

export function coastline() {
  let seed = 1370
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const { add, finish } = scenery()
  const vertices: number[] = []
  const colors: number[] = []
  const layers: [number, number, string][] = [
    [-60, 0, '#215d77'], [-7, 0, '#226783'], [-4.5, 0, '#267890'], [-2.9, 0, '#2c8798'],
    [-1.6, 0, '#399ba3'], [-0.8, 0, '#55ada8'], [-0.35, 0, '#88c9bb'],
    [-0.09, 0, '#d4e5cf'], [0, 0.04, '#e1cb94'], [0.26, 0.16, '#be9a62'],
    [0.35, 0.25, '#a3b960'], [0.63, 0.25, '#93ae58'], [1.5, 0.25, '#90a952'],
    [3, 0.25, '#829e4e'], [5, 0.25, '#789851'], [8, 0.25, '#7da055'], [45, 0.25, ''],
  ]
  function column(x: number) {
    return layers.map(([depth, height]): Point => {
      const offset = (random() - 0.5) * Math.min(0.46, Math.abs(depth) * 0.22)
      return [x, height, coastZ(x) + depth + offset]
    })
  }
  let previous = column(-43)
  for (let x = -42.6; x <= 43; x += 0.4) {
    const current = column(x)
    for (let i = 0; i < layers.length - 1; i++) {
      const a = previous[i], b = current[i], c = previous[i+1], d = current[i+1]
      vertices.push(...a, ...c, ...b, ...c, ...d, ...b)
      for (let face = 0; face < 2; face++) {
        const color = new THREE.Color(layers[i][2]).multiplyScalar(0.96 + random() * 0.08)
        for (let v = 0; v < 3; v++) colors.push(color.r, color.g, color.b)
      }
    }
    previous = current
  }
  const ground = new THREE.BufferGeometry()
  ground.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  ground.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  ground.computeVertexNormals()
  const surface = new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ vertexColors: true }))
  surface.receiveShadow = true

  function tree(x: number, z: number, y: number) {
    const h = 0.44 + random() * 0.77
    add('box', '#6f5030', [x, y + 0.13, z], [0.09, 0.29, 0.09])
    add('pine', '#265e42', [x, y + h * 0.44, z], [0.62*h, 0.68*h, 0.62*h])
    add('pine', random() > 0.5 ? '#388052' : '#437343', [x, y + h * 0.73, z], [0.48*h, 0.79*h, 0.48*h])
  }
  for (let i = 0; i < 1400; i++) {
    const x = random() * 54 - 27
    const z = random() * 15 - 5
    if (z < coastZ(x) + 0.58 || Math.abs(Math.abs(x) - 9) < 2.3) continue
    if (Math.sin(x * 1.4) + Math.cos(z * 2) + random() > 0.44) tree(x, z, 0.25)
  }
  for (let i = 0; i < 250; i++) {
    const x = random() * 54 - 27
    const r = 0.08 + random() * 0.35
    add('rock', '#99927d', [x, 0.07, coastZ(x) - random() * 0.52], [r, r, r*1.3], random()*3)
  }
  for (let i = 0; i < 1300; i++) {
    const x = random() * 54 - 27, z = -random() * 21 + 4
    if (z > coastZ(x) - 0.4) continue
    add('box', random() > 0.8 ? '#95c9c7' : '#5098a8', [x, 0.015, z],
      [0.08 + random() * 0.39, 0.007, 0.024], random() * 0.25 - 0.125)
  }
  for (const [x, z, r] of [[-13,-6.8,2], [-3,-9,2.6], [12,-8.4,2.5], [2,-6.3,0.68], [-1,-5.7,0.38]]) {
    add('rock', '#6cb7b1', [x, 0, z], [r*2.7, 0.08, r*1.65])
    add('rock', '#e3ca92', [x, 0, z], [r*2.35, 0.34, r*1.45])
    add('rock', '#8ba94f', [x, 0.15, z], [r*2, 0.36, r*1.23])
    for (let i = 0; i < 8 * r; i++) tree(x + (random() - 0.5)*r*1.5, z + (random() - 0.5)*r*0.7, 0.25)
  }

  for (const { town: [x,z], berth } of Object.values(harbors)) {
    const inward = Math.sign(-x)
    const timber = '#694730'
    add('box', '#c4ae79', [x, 0.26, z + 0.53], [3.5, 0.04, 1.85])
    // A winding road leads inland through strips of cultivated land.
    const bend = (d: number) => 0.5 * Math.sin(d * 0.71)
    for (let d = 0; d < 24; d += 0.5) {
      const dx = bend(d + 0.5) - bend(d)
      add('box', '#d2ba84', [x + bend(d) + dx / 2, 0.27, z + d + 1.6],
        [0.32, 0.02, 0.6], Math.atan2(dx, 0.5))
    }
    for (const sign of [-1, 1]) {
      for (let field = 0; field < 6; field++) {
        const center = z + 2.67 + 1.83 * field
        const shade = ['#dcb158', '#adc259', '#bb8c41'][(field + (sign > 0 ? 1 : 0)) % 3]
        for (let strip = 0; strip < 7; strip++) {
          add('box', shade, [x + sign * (0.95 + strip * 0.19), 0.26, center], [0.16, 0.04, 1.48], 0.11 * sign)
        }
      }
    }
    for (let row = 0; row < 3; row++) {
      for (let col = -2; col <= 2; col++) {
        if (col === 0 || (col === inward*2 && row === 0)) continue
        const a = x + col*0.69, b = z - 0.34 + row*0.82
        const h = 0.38 + random()*0.38
        const wall = random() > 0.5 ? '#fff1cb' : '#e1ad76'
        add('box', wall, [a, 0.28+h/2, b], [0.53,h,0.6])
        add('spire', random() > 0.4 ? '#bd4526' : '#df6735', [a,0.45+h,b], [0.69,0.4,0.78])
        for (const dx of [-0.14, 0.14]) add('box', timber, [a+dx,0.25+h*0.64,b+0.31], [0.085,0.17,0.03])
        add('box', '#8d472c', [a+0.15,0.52+h,b-0.12], [0.09,0.36,0.1])
      }
    }
    add('box', '#e1b081', [x,0.94,z+0.26], [0.75,1.34,1.33])
    add('spire', '#9e3820', [x,1.93,z+0.26], [0.95,0.84,1.61])
    for (const dx of x < 0 ? [-0.31,0.31] : [0]) {
      add('box', '#dd9661', [x+dx,1.36,z-0.41], [0.47,2.2,0.5])
      add('box', '#423b36', [x+dx,2.22,z-0.15], [0.14,0.33,0.04])
      add('spire', '#28685d', [x+dx,3.16,z-0.41], [0.59,1.47,0.62])
      add('rock', '#ffc659', [x+dx,3.94,z-0.41], [0.13,0.16,0.13])
    }
    // A timber landing and two piers lead to each ship's berth.
    for (const dz of [0,0.86]) {
      const px = x+inward*2.0, pz = berth[1]+dz
      add('box', '#9d6943', [px,0.21,pz], [1.85,0.18,0.42])
      for (let j = -2; j <= 2; j++) {
        for (const offset of [-0.18,0.18]) add('box', timber, [px+j*0.4,0.22,pz+offset], [0.085,0.5,0.085])
      }
    }
    add('box', '#be8954', [x+inward*1.3,0.28,z-0.66], [0.44,0.21,2.23])
  }
  const landscape = finish()
  landscape.add(surface)
  return landscape
}
