import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

const container = document.querySelector<HTMLElement>('#root')
if (!container) {
  throw new Error('Missing the #root container')
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
