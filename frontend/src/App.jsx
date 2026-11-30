import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import Setup from './pages/Setup'
import Spell from './pages/Spell'
import Signs from './pages/Signs'
import Talk from './pages/Talk'
import Practice from './pages/Practice'
import Contribute from './pages/Contribute'
import Assistant from './pages/Assistant'
import SettingsPage from './pages/Settings'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="setup" element={<Setup />} />
        <Route path="spell" element={<Spell />} />
        <Route path="signs" element={<Signs />} />
        <Route path="talk" element={<Talk />} />
        <Route path="practice" element={<Practice />} />
        <Route path="contribute" element={<Contribute />} />
        <Route path="assistant" element={<Assistant />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Home />} />
      </Route>
    </Routes>
  )
}
