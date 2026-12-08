import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { TurniProvider } from './TurniContext'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TurniProvider>
      <App />
    </TurniProvider>
  </StrictMode>,
)
