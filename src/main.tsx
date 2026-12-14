import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const room = new URLSearchParams(location.search).get('room')
if (room) document.title = `Join room ${room.toUpperCase()} · Petit Renne`

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
