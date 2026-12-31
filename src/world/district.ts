import * as THREE from 'three'
import { lots, lotIds, type Building } from '../content/town'
import type { PortId } from '../content/firstVoyage'
import { merchantShip } from './cog'
import { scenery } from './scenery'

const timber = '#69402a'
const stone = '#b7a690'
const tile = ['#b84224', '#d86434', '#9c3425', '#ae502a']
const plaster = ['#f3d9a1', '#ffedca', '#efb479', '#e3b891']

// Local +Z is always the entrance. Turn the whole model to meet its street.
function building(batch: ReturnType<typeof scenery>, x: number, z: number, variant: number, store = false) {
  const { add } = batch
  const w = store ? 3.4 : 2.45
  const h = store ? 1.8 : 1.55 + (variant % 3) * .38
  const d = store ? 2.25 : 2.35
  const front = z + d/2
  const wall = store ? '#c57544' : plaster[variant % 4]
  const roof = store ? '#3d6966' : tile[variant % 4]
  add('box', wall, [x, h/2, z], [w, h, d])
  add('box', stone, [x, .16, z], [w+.12,.32,d+.12])
  add('gable', roof, [x,h,z], [w+.34,1.42,d+.32])
  add('gable', wall, [x,h,front+.16], [w-.12,1.22,.04])
  add('box', timber, [x,h,front+.18], [w,.12,.08])
  add('box', timber, [x,h+.55,front+.18], [.1,1.18,.08])
  add('box', timber, [x,h/2,front+.05], [store ? 1.42 : .64,h*.89,.14])
  for (const sign of [-1,1]) {
    const corner = x + sign * (w/2-.06)
    add('box', timber, [corner,h/2,front], [.17,h,.17])
    add('box', '#344146', [x + sign*w*.33,h*.55,front+.04], [.38,.59,.09])
    add('box', '#edb657', [x + sign*w*.33,h*.55,front+.09], [.07,.57,.03])
    add('box', '#46332b', [x + sign*w*.14,h+.35,front+.19], [.25,.37,.045])
    for (const dz of [-.6,.6]) {
      add('box', '#493831', [x+sign*w*.5,h*.6,z+dz], [.04,.62,.44])
    }
  }
  if (store) {
    for (const dx of [-.5,0,.5]) add('box', '#aa7445', [x+dx,.85,front+.13], [.08,1.55,.05])
    for (const y of [.4,1.35]) add('box', '#dfae66', [x,y,front+.14], [1.32,.08,.08])
  } else {
    add('box', timber, [x,h*.81,z], [w+.09,.1,d+.08])
    add('box', '#a94b32', [x+.7,h+.67,z-.54], [.38,1.4,.4])
    add('box', '#7b3627', [x+.7,h+1.4,z-.54], [.5,.17,.51])
  }
}

export function siteModel(kind: Building | 'building') {
  const batch = scenery()
  if (kind === 'warehouse' || kind === 'house') building(batch, 0, 0, 1, kind === 'warehouse')
  else if (kind === 'well') {
    batch.add('box', stone, [0,.45,0], [1.8,.9,1.8])
    batch.add('box', '#37869c', [0,.91,0], [1.36,.05,1.36])
    for (const x of [-.8,.8]) batch.add('box', timber, [x,1.56,0], [.14,1.5,.14])
    batch.add('gable', '#327770', [0,2.24,0], [2.4,.78,2])
    batch.add('box', '#c7814b', [0,1.7,0], [2,.17,.17])
  } else if (kind === 'logging' || kind === 'sawmill') {
    const mill = kind === 'sawmill'
    batch.add('box', '#945737', [-.5,.76,0], [2.3,1.52,2])
    batch.add('gable', mill ? '#394c50' : '#9a3922', [-.5,1.52,0], [2.55,1.02,2.3])
    batch.add('box', '#392c24', [-.5,.63,1.02], [1.1,1.26,.05])
    for (let i=0; i<5; i++) {
      const x = .94 + (i%3)*.35 + (i>2 ? .18 : 0), y = i>2 ? .54 : .2
      batch.add('box', '#754626', [x,y,0], [.33,.33,1.95])
      batch.add('rock', '#f4bd6f', [x,y,1], [.32,.32,.1])
    }
    if (mill) {
      batch.add('rock', '#c6bda8', [-.5,1.6,1.16], [.86,.86,.12])
      batch.add('box', timber, [-.5,1.6,1.25], [.16,.16,.12])
    } else batch.add('pine', '#336a3e', [1.27,1.33,-.74], [1.45,2.9,1.4])
  } else {
    batch.add('box', stone, [0,.16,0], [3.5,.32,2.4])
    for (const z of [-1,1]) {
      for (const x of [-1.6,0,1.6]) batch.add('box', timber, [x,1,z], [.16,2,.16])
      for (const y of [.6,1.8]) batch.add('box', '#cb8950', [0,y,z], [3.6,.18,.18])
    }
    for (const x of [-1.6,1.6]) batch.add('box', '#cb8950', [x,1.8,0], [.2,.2,2.4])
  }
  return batch.finish()
}

// The quay and both residential lanes share crossings at x = -5 and x = 5.
export const streets = [-4, 2, 6]
export const crossings = [-5, 5]

export function district(port: PortId) {
  const batch = scenery()
  const { add } = batch
  const banner = { lubeck: '#bd3227', rostock: '#285e9a', wismar: '#c89728' }[port]
  add('box', '#879f50', [0,-.55,-12.5], [96,1.1,40])
  add('box', '#248293', [0,-.66,18], [96,.12,50])
  add('box', '#359ba1', [0,-.57,9], [96,.04,3.8])
  for (let i=0; i<270; i++) {
    add('box', i%4 ? '#60b2b8' : '#cbe5d6', [Math.sin(i*37)*26,-.53,7.6+(i*3.13)%12], [.16+i%6*.12,.02,.045])
  }
  for (const z of streets) add('box', '#d5ba89', [0,.015,z], [60,.04,1.68])
  for (const x of crossings) add('box', '#d5ba89', [x,.019,-5], [1.65,.045,23])
  for (let i=-36; i<=36; i++) {
    add('box', i%3 ? stone : '#c9baa1', [i*.72,-.14,7.25], [.69,.67,.67])
    for (const z of streets) {
      add('box', i%2 ? '#c8a576' : '#e5c592', [i*.54,.043,z+Math.sin(i*47)*.65], [.19,.015,.12])
    }
  }
  for (const id of lotIds) {
    const { x,z,facing } = lots[id]
    add('box', '#aaad5e', [x,.02,z], [4,.04,2.8])
    add('box', '#d5ba89', [x,.028,z+Math.cos(facing)*1.8], [1.4,.035,1.5])
    for (const dx of [-1.96,1.96]) for (const dz of [-1.38,1.38]) {
      add('box', '#a47a41', [x+dx,.22,z+dz], [.13,.44,.13])
    }
  }
  for (const [i,x] of [-14,-11,-8,-3,3,8,11,14].entries()) building(batch,x,-6.7,i)
  for (const [i,x] of [8,-2.5].entries()) building(batch,x,-1,i+1)
  // The town hall's copper spire stands above the market.
  building(batch,0,-7,1)
  add('box','#c97042',[0,2.38,-6.35],[1.68,4.76,1.68])
  add('box',timber,[0,1.1,-5.48],[.94,2.2,.08])
  add('box',banner,[0,3,-5.48],[.7,1.12,.08])
  add('box','#ffd882',[0,3,-5.42],[.44,.14,.08])
  add('box',plaster[0],[0,4.33,-6.35],[1.86,1.12,1.86])
  add('spire','#286963',[0,6.45,-6.35],[2.12,3.3,2.12])
  add('rock','#ffcf59',[0,8.2,-6.35],[.37,.37,.37])
  for (const x of [-.39, .39]) add('box',timber,[x,4.35,-5.4],[.32,.7,.06])
  // Covered workshops, awnings and a timber yard.
  for (const x of [-13,-9]) {
    building(batch,x,4.05,2)
    for (let i=-3; i<=3; i++) {
      add('box', i%2 ? banner : '#ffeaba', [x+i*.37,1.65,5.48], [.37,.11,.86])
    }
    for (const sign of [-1,1]) add('box',timber,[x+sign, .8,5.8],[.09,1.6,.09])
  }
  building(batch,-2,4.15,0,true)
  for (const x of [-5,5,14]) {
    for (let i=0; i<17; i++) {
      add('box', i%3 ? '#a66f42' : '#b88551',[x,-.08,7.52+i*.27],[1.9,.2,.26])
    }
    for (const dx of [-.83,.83]) for (const z of [7.6,9.7,11.8]) {
      add('box', timber,[x+dx,-.12,z],[.23,1,.23])
    }
  }
  for (const x of [-6.6,1,2.3,12.6]) {
    for (let i=0; i<4; i++) add('box', i%2 ? '#ba803c' : '#99592e',[x,.16+i*.3,4.5],[1.18,.27,1])
  }
  // Shipyard slipway with a keel, bent ribs and an unfinished bow.
  for (let i=0; i<20; i++) {
    add('box', i%3 ? '#98633d' : '#bb844c', [0,-.14,7.58+i*.25],[3.75,.22,.23])
  }
  add('box', timber,[0,.2,9.95],[.28,.45,4.62])
  for (let i=-4; i<=4; i++) {
    const beam = 1.04 - .047*i*i
    const z = 9.95+i*.48
    add('box','#d3934c',[0,.36,z],[beam*2,.18,.16])
    for (const sign of [-1,1]) {
      add('box', '#a96431',[sign*beam,.7,z],[.16,.83,.16])
      add('box', timber,[sign*beam,.47,z],[.16,.18,.56],-sign*i*.19)
    }
  }
  add('box',timber,[0,.91,12.17],[.24,1.58,.22])
  for (const x of [-4, 13]) {
    add('box',timber,[x,1.5,7.1],[.27,3,.32])
    add('box','#9e5e30',[x,2.86,8.1],[.19,.24,3.46])
    add('box',timber,[x,2.1,9.7],[.055,1.44,.055])
    add('box','#dfa35b',[x,1.22,9.7],[.56,.54,.56])
    add('box',banner,[x+.38,3.08,7.1],[.8,.44,.045])
  }
  for (let i=0; i<190; i++) {
    const x = Math.sin(i*73)*24, z = -10 - i*3.43%13
    if (Math.abs(Math.abs(x)-5)<1) continue
    const h = 2 + i%5*.57
    add('pine',i%3 ? '#285a3b' : '#4b7438',[x,h/2,z],[2,h,2])
    add('pine','#498245',[x,h*.84,z],[1.5,h*.8,1.5])
  }
  for (const [x,z] of [[-6.9,-2],[.02,-2],[6.76,-2],[11.3,4],[14,4],[-16,4],[3.6,4]]) {
    add('box',timber,[x,.74,z],[.27,1.5,.27])
    add('rock','#729232',[x,1.85,z],[1.85,2.1,1.78])
    add('rock','#94ad3d',[x+.4,2.46,z],[1.2,1.38,1.3])
  }
  const group = batch.finish()
  for (const x of [-8,8.6]) {
    const boat = merchantShip()
    boat.scale.setScalar(2.15)
    boat.position.set(x,-.57,10.26)
    boat.rotation.y = x < 0 ? .08 : -.18
    group.add(boat)
  }
  return group
}
