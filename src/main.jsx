import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { movedFromLocalhost } from './shared/auth/practiceAddress'

if (movedFromLocalhost) {
  window.location.replace(movedFromLocalhost)
} else {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
