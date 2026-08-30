import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { InteractiveRobotInjector } from '@/components/ui/interactive-robot'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <InteractiveRobotInjector />
    </BrowserRouter>
  </React.StrictMode>,
)
