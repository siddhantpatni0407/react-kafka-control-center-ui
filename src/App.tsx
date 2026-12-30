import { lazy } from 'react'
import { Route, Routes } from 'react-router'
import { Layout } from './components/Layout'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Cluster = lazy(() => import('./pages/Cluster'))
const Orders = lazy(() => import('./pages/Orders'))
const Listeners = lazy(() => import('./pages/Listeners'))
const Topics = lazy(() => import('./pages/Topics'))
const Publish = lazy(() => import('./pages/Publish'))
const Messages = lazy(() => import('./pages/Messages'))
const Groups = lazy(() => import('./pages/Groups'))
const Events = lazy(() => import('./pages/Events'))
const Settings = lazy(() => import('./pages/Settings'))
const NotFound = lazy(() => import('./pages/NotFound'))

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="cluster" element={<Cluster />} />
        <Route path="topics" element={<Topics />} />
        <Route path="publish" element={<Publish />} />
        <Route path="messages" element={<Messages />} />
        <Route path="groups" element={<Groups />} />
        <Route path="events" element={<Events />} />
        <Route path="orders" element={<Orders />} />
        <Route path="listeners" element={<Listeners />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
