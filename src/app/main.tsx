import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { firstVoyage } from '../content/firstVoyage'
import { newGame } from '../sim/newGame'
import { Harbor } from '../ui/Harbor'
import '../ui/style.css'

function App() {
  const [game, setGame] = useState(() => newGame(firstVoyage))
  const [session, setSession] = useState(0)

  function restart() {
    setGame(newGame(firstVoyage))
    setSession(previous => previous + 1)
  }

  return <Harbor key={session} game={game} onRestart={restart} />
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
