export const defaults = { north: 'w', west: 'a', south: 's', east: 'd', trade: 't' }
export type Bindings = typeof defaults
export const controls = Object.keys(defaults) as (keyof Bindings)[]
export const bindingKey = 'hansa.controls'

export function validBindings(keys: Bindings) {
  const values = controls.map(id => keys[id])
  return values.every(key => typeof key === 'string' && /^[a-z0-9]$/.test(key))
    && new Set(values).size === controls.length
}

export function readBindings(): Bindings {
  try {
    const saved = JSON.parse(localStorage.getItem(bindingKey) ?? 'null')
    if (saved && validBindings(saved)) return saved
  } catch { /* Local storage may be unavailable in private browsing. */ }
  return defaults
}
