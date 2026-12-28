import { Header } from '../components/Header'
import { Ja } from '../components/ui'
export const NotFound = () => (<>
  <div className="scene" aria-hidden="true"><img src="/assets/stills/trace-d.webp" alt="" /></div><div className="shade" />
  <Header page="404" /><main id="main" className="lost"><p><Ja>行き止まり</Ja> ikidomari, dead end</p><h1>This path ends here</h1><p>The page may have moved, or the address has a typo.</p><a className="btn" href="/">Back to the rock</a></main></>)
