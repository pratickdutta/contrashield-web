import { renderToString } from 'react-dom/server'
import type { PageId } from './components/Header'
import { view } from './render'
export const html = (page: PageId) => renderToString(view(page))
