import * as THREE from 'three'
import type { PortId } from '../content/firstVoyage'
import { lots, lotIds, type Building, type LotId } from '../content/town'
import { crossings, district, streets, siteModel } from './district'
import { scenery } from './scenery'

interface ViewState {
  sites: Partial<Record<LotId, Building | 'building'>>
  preview?: LotId
  placing: boolean
  kind: Building
  available: LotId[]
  running: boolean
  speed: number
}

function pedestrian(i: number) {
  const { add, finish } = scenery()
  const coat = ['#a9261f','#285984','#eee1ad','#306752','#553960'][i%5]
  add('box',coat,[0,.36,0],[.28,.39,.2])
  add('rock','#ffc090',[0,.68,0],[.25,.25,.25])
  add('box','#603423',[0,.79,0],[.3,.09,.26])
  const person = finish()
  const legs = [-1,1].map(sign => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(.091,.24,.1), new THREE.MeshLambertMaterial({ color: '#4c3324' }))
    leg.position.set(sign*.08,.14,0)
    person.add(leg)
    return leg
  })
  const [west,east] = crossings
  const top = streets[i%2], bottom = streets[1 + (i%2)]
  const path = [[west,top],[east,top],[east,bottom],[west,bottom],[west,top]]
  const lap = 2 * (east-west + bottom-top)
  function move(time: number) {
    const distance = (time*(.8 + i*.04) + i*7.7) % lap
    let along = i%3 ? distance : lap-distance
    for (let k=1; k<path.length; k++) {
      const [x,z] = path[k-1]
      const dx = path[k][0]-x, dz = path[k][1]-z
      const length = Math.hypot(dx,dz)
      if (along <= length) {
        person.position.set(x+dx*along/length, .055, z+dz*along/length)
        person.rotation.y = Math.atan2(dx,dz) + (i%3 ? 0 : Math.PI)
        legs[0].rotation.x = Math.sin(time*10+i)*.65
        legs[1].rotation.x = -legs[0].rotation.x
        break
      }
      along -= length
    }
  }
  return { person, move }
}

export function createTownView(canvas: HTMLCanvasElement, port: PortId, initial: ViewState) {
  const context = canvas.getContext('webgl2', { antialias: true })
  if (!context) return null
  const renderer = new THREE.WebGLRenderer({ canvas, context })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.1,120)
  camera.position.set(13,40,44)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  const sun = new THREE.DirectionalLight('#fff0ce', 2.45)
  sun.position.set(-16,28,12)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 20, bottom: -20, far: 80 })
  sun.shadow.normalBias = .03
  scene.add(sun, new THREE.HemisphereLight('#fffaff','#a8bbce',1.6), district(port))
  const people = Array.from({ length: 10 }, (_,i) => pedestrian(i))
  for (const { person } of people) scene.add(person)

  const markers = lotIds.map(id => {
    const { x,z,facing } = lots[id]
    const group = new THREE.Group()
    group.position.set(x,.05,z)
    group.rotation.y = facing
    const models = new Map<string, THREE.Group>()
    function show(kind?: Building | 'building', preview = false) {
      const key = kind + (preview ? '-preview' : '')
      for (const [id, model] of models) model.visible = key === id
      if (!kind || models.has(key)) return
      const model = siteModel(kind)
      if (preview) model.traverse(mesh => {
        if (!(mesh instanceof THREE.Mesh)) return
        mesh.castShadow = false
        mesh.material.transparent = true
        mesh.material.opacity = .68
        mesh.material.color.set('#ffdf9a')
      })
      group.add(model)
      models.set(key, model)
    }
    const highlight = new THREE.Mesh(new THREE.BoxGeometry(4,.06,2.85),
      new THREE.MeshBasicMaterial({ color: '#c4f886', transparent: true, opacity: .8 }))
    group.add(highlight)
    scene.add(group)
    return { id, group, show, highlight }
  })

  let visible = false, frame = 0, last = 0, elapsed = 0
  let state = initial
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  function draw() {
    if (!visible || document.hidden) return
    renderer.render(scene, camera)
    if (!frame && state.running && !reduced.matches) frame = requestAnimationFrame(animate)
  }
  function animate(now: number) {
    frame = 0
    if (!state.running || !visible || document.hidden || reduced.matches) return
    if (now - last < 1000/30) {
      frame = requestAnimationFrame(animate)
      return
    }
    elapsed += Math.min(100, now-last)*state.speed/1000
    last = now
    for (const walker of people) walker.move(elapsed)
    draw()
  }
  function visibility() {
    cancelAnimationFrame(frame)
    frame = 0
    last = performance.now()
    draw()
  }
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    visibility()
  })
  viewport.observe(canvas)
  document.addEventListener('visibilitychange', visibility)
  reduced.addEventListener('change', visibility)
  function update(next: ViewState) {
    for (const { id, show, highlight } of markers) {
      if (state.sites[id] !== next.sites[id]) renderer.shadowMap.needsUpdate = true
      highlight.visible = next.placing && next.available.includes(id)
      const preview = highlight.visible && next.preview === id
      show(preview ? next.kind : next.sites[id], preview)
    }
    state = next
    draw()
  }
  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    const scale = Math.min(width/31, height/21.5)
    camera.left = -width/scale/2
    camera.right = -camera.left
    camera.top = height/scale/2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    const yard = new THREE.Vector3(0, 0, 9.95).project(camera)
    canvas.parentElement!.style.setProperty('--yard-x', (yard.x+1)*50+'%')
    canvas.parentElement!.style.setProperty('--yard-y', (1-yard.y)*50+'%')
    renderer.setSize(width,height,false)
    for (const { id, group } of markers) {
      const pos = group.position.clone().project(camera)
      const style = canvas.parentElement!.style
      style.setProperty('--'+id+'-x', (pos.x+1)*50+'%')
      style.setProperty('--'+id+'-y', (1-pos.y)*50+'%')
      style.setProperty('--lot-width', scale*4+'px')
    }
    draw()
  })
  resize.observe(canvas)
  for (const walker of people) walker.move(0)
  update(initial)
  return {
    update,
    dispose() {
      cancelAnimationFrame(frame)
      viewport.disconnect()
      resize.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      reduced.removeEventListener('change', visibility)
      scene.traverse(object => {
        if (object instanceof THREE.InstancedMesh) object.dispose()
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          object.material.dispose()
        }
      })
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
