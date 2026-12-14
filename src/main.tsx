import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { roomCodeFromLocation } from './lib/roomLink'

const room = roomCodeFromLocation()
if (room) document.title = `Join room ${room} · Petit Renne`

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
