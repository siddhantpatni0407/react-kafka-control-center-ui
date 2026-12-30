import { BookOpen, Activity, BarChart3, ExternalLink, Heart, LayoutPanelLeft, ScrollText, Share2 } from 'lucide-react'
import { useSettings } from '../settings/SettingsContext'
import { BACKEND } from '../config/backend'
import pkg from '../../package.json'

function host(url: string) {
  try {
    return new URL(url).hostname
  } catch {
    return 'localhost'
  }
}

export function Footer() {
  const { settings } = useSettings()
  const h = host(settings.producerUrl)
  const links = {
    docs: [
      { label: 'Producer API (Swagger)', href: `${settings.producerUrl}/swagger-ui.html`, icon: BookOpen },
      { label: 'Consumer API (Swagger)', href: `${settings.consumerUrl}/swagger-ui.html`, icon: BookOpen },
    ],
    tools: [
      { label: 'Grafana dashboards', href: `http://${h}:3000`, icon: BarChart3 },
      { label: 'Kafka UI', href: `http://${h}:8085`, icon: LayoutPanelLeft },
      { label: 'Prometheus', href: `http://${h}:9090`, icon: Activity },
      { label: 'Kibana logs', href: `http://${h}:5601/app/discover`, icon: ScrollText },
    ],
  }

  return (
    <footer className="footer">
      <div className="footer-grid">
        <div>
          <div className="brand" style={{ padding: 0, marginBottom: 10 }}>
            <div className="brand-logo"><Share2 size={19} /></div>
            <div>Kafka Control Center<small>Manage producers and consumers in one place</small></div>
          </div>
          <p className="hint" style={{ margin: 0, maxWidth: 360 }}>
            A React console for the {BACKEND.name} backend: topics, publishing, consumer groups and stored events.
          </p>
        </div>
        <div>
          <h4>API documentation</h4>
          {links.docs.map((l) => (
            <a key={l.href} className="flink" href={l.href} target="_blank" rel="noreferrer noopener"><l.icon size={15} />{l.label}<ExternalLink size={12} /></a>
          ))}
        </div>
        <div>
          <h4>Monitoring tools</h4>
          {links.tools.map((l) => (
            <a key={l.href} className="flink" href={l.href} target="_blank" rel="noreferrer noopener"><l.icon size={15} />{l.label}<ExternalLink size={12} /></a>
          ))}
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Kafka Control Center · v{pkg.version}</span>
        <span className="mono" title="Backend project">backend: {BACKEND.name}</span>
        <span>Built with React 19 &amp; Vite <Heart size={12} style={{ verticalAlign: -1, color: 'var(--danger)' }} /></span>
      </div>
    </footer>
  )
}
