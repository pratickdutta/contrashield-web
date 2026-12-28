import { hydrateRoot } from 'react-dom/client'
import type { PageId } from './components/Header'
import { view } from './render'
import './styles/site.css'
hydrateRoot(document.getElementById('root')!, view(document.body.dataset.page as PageId))
