import { StrictMode, type ComponentType } from 'react'
import type { PageId } from './components/Header'
import { Armour } from './pages/Armour'
import { Home } from './pages/Home'
import { NotFound } from './pages/NotFound'
import { Notes } from './pages/Notes'
import { Trials } from './pages/Trials'

const pages: Record<PageId, ComponentType> = { home: Home, trials: Trials, armour: Armour, notes: Notes, '404': NotFound }
export const view = (page: PageId) => { const P = pages[page]; return <StrictMode><P /></StrictMode> }
