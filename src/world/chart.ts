import * as THREE from 'three'
import { coastline, harbors, lanePoint } from './coast'
import { merchantShip } from './cog'
import type { Bindings } from '../app/bindings'
import type { HullId, PortId } from '../content/firstVoyage'
import type { Ship, ShipLocation } from '../sim/newGame'
import { voyageTicks } from '../sim/simulation'

export type Selection = PortId | 'ship'
export type ChartState = {
  hullId: HullId
  others: Ship[]
  location: ShipLocation
  selected: Selection
  running: boolean
  bindings: Bindings
  fraction: () => number
}

export function createChart(canvas: HTMLCanvasElement, labels: Record<Exclude<Selection, 'wismar'>, HTMLElement> & { wismar?: HTMLElement }, initial: ChartState) {
  const context = canvas.getContext('webgl2', { antialias: true })
  if (!context) return null
  const renderer = new THREE.WebGLRenderer({ canvas, context })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#235e78')
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
  const sun = new THREE.DirectionalLight('#fff0ce', 2.45)
  sun.position.set(-14, 22, 8)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 1024)
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, far: 70 })
  sun.shadow.normalBias = 0.025
  const ship = merchantShip(initial.hullId)
  const companions: THREE.Group[] = []
  const underway = () => state.location.kind === 'sailing' || state.others.some(s => s.location.kind === 'sailing')
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.12, 48),
    new THREE.MeshBasicMaterial({ color: '#ffe098' }))
  ring.rotation.x = -Math.PI / 2
  scene.add(sun, new THREE.HemisphereLight('#fffaff', '#a8bbce', 1.65), coastline(!!labels.wismar), ship, ring)

  let drawnLane = ''
  const path = new THREE.BufferGeometry()
  const route = new THREE.Line(path, new THREE.LineDashedMaterial({
    color: '#ffefac', dashSize: 0.21, gapSize: 0.14,
  }))
  scene.add(route)

  let state = initial
  let width = 1, height = 1, scale = 1, zoom = 1, x = 0, z = 0
  let frame = 0, lastFrame = 0, lastFraction = 0
  const keys = new Set<string>()
  const clamp = THREE.MathUtils.clamp
  function position(label: HTMLElement, point: THREE.Vector3) {
    const screen = point.project(camera)
    label.style.left = (screen.x + 1) * width / 2 + 'px'
    label.style.top = (1 - screen.y) * height / 2 + 'px'
    label.style.visibility = Math.abs(screen.x) > 1 || Math.abs(screen.y) > 1 ? 'hidden' : 'visible'
  }

  function draw() {
    const span = clamp(width / height * 11.6, 27, 44) / zoom
    scale = width / span
    const vertical = height / scale
    x = clamp(x, -12, 12)
    z = clamp(z, -6, 6)
    Object.assign(camera, { left: -span/2, right: span/2, top: vertical/2, bottom: -vertical/2 })
    camera.position.set(x, 24, 18 + z)
    camera.lookAt(x, 0, z)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const { location, selected } = state
    const moving = location.kind === 'sailing'
    const origin = moving ? location.origin : location.portId
    const destination = moving ? location.destination : location.portId
    lastFraction = state.fraction()
    const along = moving ? (location.elapsedTicks + lastFraction) / (location.duration ?? voyageTicks(location.laneId)) : 0
    const westbound = moving ? harbors[destination].berth[0] < harbors[origin].berth[0] : origin === 'rostock'
    if (moving && drawnLane !== origin + destination) {
      drawnLane = origin + destination
      path.setFromPoints(Array.from({ length: 101 }, (_, i) => lanePoint(origin, destination, i / 100)))
      path.computeBoundingSphere()
      route.computeLineDistances()
    }
    ship.position.copy(lanePoint(origin, destination, along))
    ship.scale.set(westbound ? -1 : 1, 1, 1).multiplyScalar(Math.max(1, 26 / scale))
    const positions = [ship.position]
    state.others.forEach(({ location: other, hullId }, i) => {
      if (!companions[i]) {
        companions[i] = merchantShip(hullId)
        scene.add(companions[i])
      }
      const model = companions[i]
      const sailing = other.kind === 'sailing'
      const from = sailing ? other.origin : other.portId
      const to = sailing ? other.destination : other.portId
      const progress = sailing ? (other.elapsedTicks + lastFraction) / (other.duration ?? voyageTicks(other.laneId)) : 0
      model.position.copy(lanePoint(from, to, progress))
      // Spread ships sharing a berth toward open water.
      while (positions.some(p => p.distanceTo(model.position) < 1.65)) {
        model.position.x += model.position.x < 0 ? 1.65 : -1.65
        model.position.z -= 0.65
      }
      positions.push(model.position)
      model.scale.set(harbors[to].berth[0] < harbors[from].berth[0] ? -1 : 1, 1, 1).multiplyScalar((hullId === 'snaikka' ? 0.65 : 0.78) * ship.scale.y)
    })
    ring.position.copy(ship.position)
    ring.scale.setScalar(Math.abs(ship.scale.x))
    ring.visible = selected === 'ship'
    route.visible = selected === 'ship' && location.kind === 'sailing'
    const segment = Math.round(along * 100)
    path.setDrawRange(segment, 101 - segment)
    for (const id of ['lubeck', 'rostock', 'wismar'] as const) {
      const label = labels[id]
      if (!label) continue
      const [tx, tz] = harbors[id].town
      position(label, new THREE.Vector3(tx, 0, tz + 1.9))
      label.style.setProperty('--hit', Math.max(42, 3 * scale) + 'px')
    }
    position(labels.ship, ship.position.clone().add(new THREE.Vector3(0, 3 * ship.scale.y, 0)))
    labels.ship.style.setProperty('--hit', Math.max(50, 2.15 * scale) + 'px')
    renderer.render(scene, camera)
  }

  function animate(now: number) {
    frame = 0
    const elapsed = Math.min(now - lastFrame, 60)
    const moving = state.running && underway() && state.fraction() !== lastFraction
    if (elapsed >= 30 && (keys.size || moving)) {
      lastFrame = now
      const step = elapsed * 0.42 / scale
      if (keys.has('w')) z -= step
      if (keys.has('s')) z += step
      if (keys.has('a')) x -= step
      if (keys.has('d')) x += step
      draw()
    }
    if (keys.size || (state.running && underway() && lastFraction < 1)) requestFrame()
  }
  function requestFrame() {
    if (!frame) frame = requestAnimationFrame(animate)
  }
  function resize() {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    renderer.setSize(width, height, false)
    draw()
  }
  function changeZoom(factor: number, dx = 0, dy = 0) {
    const next = clamp(zoom * factor, 0.75, 2.5)
    x += dx / scale * (1 - zoom / next)
    z += dy / (scale * 0.8) * (1 - zoom / next)
    zoom = next
    draw()
  }
  function wheel(event: WheelEvent) {
    event.preventDefault()
    changeZoom(event.deltaY < 0 ? 1.12 : 1 / 1.12, event.offsetX - width/2, event.offsetY - height/2)
  }
  function keyFor(event: KeyboardEvent) {
    const { north, south, east, west } = state.bindings
    return ({ [north]: 'w', [south]: 's', [east]: 'd', [west]: 'a' })[event.key.toLowerCase()]
  }
  function keydown(event: KeyboardEvent) {
    const key = keyFor(event)
    if (!key || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return
    if (!keys.has(key)) {
      keys.add(key)
      const step = 10 / scale
      if (key === 'w') z -= step
      if (key === 's') z += step
      if (key === 'a') x -= step
      if (key === 'd') x += step
      draw()
      lastFrame = performance.now()
      requestFrame()
    }
  }
  function keyup(event: KeyboardEvent) { keys.delete(keyFor(event)) }
  function blur() { keys.clear() }
  function down(event: PointerEvent) { canvas.setPointerCapture(event.pointerId) }
  function drag(event: PointerEvent) {
    if (!canvas.hasPointerCapture(event.pointerId)) return
    x -= event.movementX / scale
    z -= event.movementY / (0.8 * scale)
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  window.addEventListener('keydown', keydown)
  window.addEventListener('keyup', keyup)
  window.addEventListener('blur', blur)
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', drag)
  resize()

  return {
    changeZoom,
    reset() { zoom = 1; x = 0; z = 0; draw() },
    update(next: ChartState) {
      state = next
      draw()
      if (state.running && underway()) requestFrame()
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', blur)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', drag)
      scene.traverse(object => {
        if (object instanceof THREE.InstancedMesh) object.dispose()
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose()
          object.material.dispose()
        }
      })
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
