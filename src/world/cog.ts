import * as THREE from 'three'
import type { HullId } from '../content/firstVoyage'

export function merchantShip(hullId: HullId = 'cog') {
  const small = hullId === 'snaikka'
  const vessel = new THREE.Group()
  function part(geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(geometry,
      new THREE.MeshStandardMaterial({ color, flatShading: true, side: THREE.DoubleSide }))
    mesh.position.set(x, y, z)
    vessel.add(mesh)
    return mesh
  }
  const wood = '#66341f'
  const trim = '#db954a'
  const accent = small ? '#176979' : '#b62f23'
  part(new THREE.CylinderGeometry(0.94, 0.6, 0.46, 8), wood, 0,0.18,0).scale.z = 0.47
  part(new THREE.CylinderGeometry(0.95, 0.93, 0.09, 8), trim, 0,0.41,0).scale.z = 0.47
  if (!small) {
    part(new THREE.BoxGeometry(0.38,0.36,0.6), wood, -0.61,0.54,0)
    part(new THREE.BoxGeometry(0.45,0.06,0.67), trim, -0.61,0.75,0)
  }
  part(new THREE.CylinderGeometry(0.036,0.053,1.98,7), wood, 0,1.41,0)
  part(new THREE.BoxGeometry(0.43,0.2,0.035), accent, -0.22,2.27,0)
  part(new THREE.BoxGeometry(1.63,0.06,0.06), wood, 0.04,1.92,0.08).rotation.y = -0.38
  // Sail markings distinguish the two hulls even at chart scale.
  const cloth = new THREE.PlaneGeometry(1.4,1.13,10,8)
  const points = cloth.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    points.setZ(i, 0.22 * Math.cos(points.getY(i) * 2.7))
  }
  cloth.computeVertexNormals()
  const sail = part(cloth.toNonIndexed(), '#fff3ce', 0.05,1.34,0.1)
  cloth.dispose()
  const colors: number[] = []
  const uv = sail.geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i += 3) {
    const u = (uv.getX(i) + uv.getX(i+1) + uv.getX(i+2)) / 3
    const v = (uv.getY(i) + uv.getY(i+1) + uv.getY(i+2)) / 3
    const marked = small ? Math.floor(u * 5) % 2 === 0 : Math.abs(u-0.5) < 0.1 || (v > 0.5 && v < 0.625)
    const color = new THREE.Color(marked ? accent : '#ffffff')
    for (let j = 0; j < 3; j++) colors.push(color.r, color.g, color.b)
  }
  sail.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors,3))
  sail.material.vertexColors = true
  sail.rotation.y = -0.38
  return vessel
}
