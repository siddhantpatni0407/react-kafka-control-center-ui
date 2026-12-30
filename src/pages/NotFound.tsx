import { Link } from 'react-router'
import { Compass } from 'lucide-react'
import { EmptyState, Page, PageHeader } from '../components/ui'

export default function NotFound() {
  return (
    <Page>
      <PageHeader title="Page not found" />
      <div className="card">
        <EmptyState icon={<Compass size={36} />} title="This page does not exist" hint="Check the address or go back to the dashboard." />
        <div style={{ textAlign: 'center' }}>
          <Link className="btn primary" to="/">Back to dashboard</Link>
        </div>
      </div>
    </Page>
  )
}
