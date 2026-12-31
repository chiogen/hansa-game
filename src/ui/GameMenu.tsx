import { useEffect, useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { bindingKey, controls, defaults, validBindings, type Bindings } from '../app/bindings'
import { listSaves, manualSlots, writeSave, type SavedSlot } from '../app/saves'
import { readSnapshot, type Snapshot } from '../app/snapshot'
import { GameWindow } from './GameWindow'
import { GameDate } from './market'

interface MenuProps {
  capture: () => Snapshot
  onLoad: (save: Snapshot) => void
  onClose: () => void
  bindings: Bindings
  setBindings: (keys: Bindings) => void
}

export function GameMenu({ capture, onLoad, onClose, bindings, setBindings }: MenuProps) {
  const [tab, setTab] = useState('Save game')
  const [keys, setKeys] = useState(bindings)
  const [slots, setSlots] = useState<SavedSlot[]>([])
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<Snapshot>()
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    listSaves().then(setSlots).catch(() => setMessage('Local saves unavailable. You can still export a file.'))
  }, [])

  async function save(name: string) {
    setBusy(true)
    try {
      await writeSave(capture(), name)
      setSlots(await listSaves())
      setMessage('Saved to ' + name + '.')
    } catch { setMessage('Could not write save. Check free space or export a file.') }
    finally { setBusy(false) }
  }

  function download() {
    const file = new Blob([JSON.stringify(capture())], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = 'hansa-save.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  async function importSave(file: File) {
    try {
      const save = readSnapshot(JSON.parse(await file.text()))
      setPending(save)
      setMessage('')
    } catch (error) {
      setMessage(error instanceof SyntaxError ? 'Not a valid JSON save.' : (error as Error).message)
    }
  }

  function applyKeys() {
    if (!validBindings(keys)) return setMessage('Use a different letter or number for each control.')
    setBindings(keys)
    try {
      localStorage.setItem(bindingKey, JSON.stringify(keys))
      setMessage('Controls saved.')
    } catch { setMessage('Controls applied for this session only.') }
  }

  return <GameWindow title="Game menu" onClose={onClose}
    help="The game pauses here. Loading starts paused. Saves are local to this browser. Export a file to keep an independent copy.">
    <div className="management">
      <div className="switch">
        {['Save game', 'Load game', 'Settings'].map(label =>
          <button key={label} aria-pressed={tab === label} onClick={() => {
            setTab(label); setMessage(''); setPending(undefined)
          }}>{label}</button>)}
      </div>
      {tab === 'Settings' ? <>
        <p>Assign a single letter or number to each action.</p>
        {controls.map(id => <label key={id} className="control-key">
          {id === 'trade' ? 'Open trade' : 'Pan ' + id}
          <input value={keys[id].toUpperCase()} maxLength={1} onFocus={e => e.target.select()}
            onChange={e => setKeys({ ...keys, [id]: e.target.value.toLowerCase() })} />
        </label>)}
        <div className="actions">
          <button onClick={() => setKeys(defaults)}>Defaults</button>
          <button className="sail" onClick={applyKeys}>Apply controls</button>
        </div>
      </> : pending ? <>
        <p>Replace your current game with <GameDate date={pending.game.date} /> · {pending.game.cash} coins?</p>
        <div className="actions">
          <button onClick={() => setPending(undefined)}>Cancel</button>
          <button className="sail" onClick={() => onLoad(pending)}>Load campaign</button>
        </div>
      </> : <>
        <p>{tab === 'Save game' ? 'Three manual slots. Replacing a save keeps one backup.' :
          'Manual saves, daily autosaves and backups. Choose a campaign to resume.'}</p>
        {slots.filter(slot => tab === 'Load game' || manualSlots.includes(slot.name)).map(slot =>
          <div className="slot-row" key={slot.name}>
            <div>
              <strong>{slot.name}</strong>
              {slot.save ? <>
                <span><GameDate date={slot.save.game.date} /> · {slot.save.game.cash} coins · {slot.save.game.scenarioId === 'first-voyage' ? 'First voyage' : 'Coastal trade'}</span>
                <span>{new Date(slot.save.savedAt).toLocaleString()}</span>
              </> : <span>{slot.error ?? 'Empty'}</span>}
            </div>
            {tab === 'Save game'
              ? <button className="new-game" disabled={busy} aria-label={'Save to ' + slot.name} onClick={() => save(slot.name)}>{slot.save ? 'Replace' : 'Save'}</button>
              : <button className="new-game" disabled={!slot.save} aria-label={'Load ' + slot.name} onClick={() => setPending(slot.save)}>Load</button>}
          </div>)}
        <div className="actions">
          <button onClick={download}><Download /> Export game</button>
          <button onClick={() => input.current?.click()}><Upload /> Import file</button>
          <input ref={input} hidden type="file" accept=".json,application/json" onChange={event => {
            const file = event.target.files?.[0]
            if (file) void importSave(file)
            event.target.value = ''
          }} />
        </div>
      </>}
      {message && <p role="status">{message}</p>}
    </div>
  </GameWindow>
}
