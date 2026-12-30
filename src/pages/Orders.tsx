import { useState } from 'react'
import { motion } from 'motion/react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, CircleDollarSign, Download, Receipt, Search, ShoppingCart, Users } from 'lucide-react'
import { toast } from 'sonner'
import { describeError } from '../api/http'
import { saveBlob, stampedName } from '../utils/download'
import { useApi } from '../api/useApi'
import { useQuery } from '../hooks/useQuery'
import {
  Card,
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  RefreshButton,
  Spinner,
  StatCard,
  TableSkeleton,
  fmtAgo,
  fmtDate,
  fmtNumber,
} from '../components/ui'

const COLUMNS = [
  { field: 'createdAt', label: 'Created' },
  { field: 'orderId', label: 'Order' },
  { field: 'customerId', label: 'Customer' },
  { field: 'productId', label: 'Product' },
  { field: 'quantity', label: 'Qty' },
  { field: 'amount', label: 'Amount' },
]

const money = (n: number | undefined) =>
  n === undefined ? undefined : Math.round(n)

export default function Orders() {
  const api = useApi()
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [sortField, setSortField] = useState('createdAt')
  const [dir, setDir] = useState<'asc' | 'desc'>('desc')
  const [customerInput, setCustomerInput] = useState('')
  const [customer, setCustomer] = useState('')

  const summary = useQuery((s) => api.orderSummary(s), [api], { intervalMs: 10000 })
  const orders = useQuery(
    (s) => api.listOrders({ customerId: customer || undefined, page, size, sort: `${sortField},${dir}` }, s),
    [api, customer, page, size, sortField, dir],
  )
  const data = orders.data

  const toggleSort = (field: string) => {
    if (field === sortField) setDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortField(field)
      setDir('desc')
    }
    setPage(0)
  }

  const [exporting, setExporting] = useState<'csv' | 'json'>()
  const exportFile = async (format: 'csv' | 'json') => {
    setExporting(format)
    try {
      const blob = await api.exportOrders({ format, customerId: customer || undefined, limit: 10000 })
      saveBlob(blob, stampedName('orders', format))
      toast.success(`Orders exported as ${format.toUpperCase()}`, { description: customer ? `Customer ${customer} only.` : 'All orders, at most 10,000 rows.' })
    } catch (error) {
      const { title, message } = describeError(error)
      toast.error(title, { description: message })
    } finally {
      setExporting(undefined)
    }
  }

  const reload = () => {
    summary.reload()
    orders.reload()
  }

  return (
    <Page>
      <PageHeader title="Orders" subtitle="Orders created by the consumer from ORDER_CREATED events">
        <button className="btn" onClick={() => exportFile('csv')} disabled={!!exporting}>{exporting === 'csv' ? <Spinner size={15} /> : <Download size={15} />} CSV</button>
        <button className="btn" onClick={() => exportFile('json')} disabled={!!exporting}>{exporting === 'json' ? <Spinner size={15} /> : <Download size={15} />} JSON</button>
        <RefreshButton onClick={reload} busy={orders.fetching || summary.fetching} />
      </PageHeader>

      <div className="grid cols-4" style={{ marginBottom: 16 }}>
        <StatCard label="Orders" value={summary.data?.totalOrders} loading={summary.loading} error={!!summary.error} icon={<ShoppingCart size={20} />} />
        <StatCard label="Customers" value={summary.data?.uniqueCustomers} loading={summary.loading} error={!!summary.error} icon={<Users size={20} />} />
        <StatCard label="Total amount" value={money(summary.data?.totalAmount)} loading={summary.loading} error={!!summary.error} icon={<CircleDollarSign size={20} />} />
        <StatCard label="Average order" value={money(summary.data?.averageAmount)} loading={summary.loading} error={!!summary.error} icon={<Receipt size={20} />} />
      </div>

      <Card>
        <form
          className="row"
          style={{ marginBottom: 16 }}
          onSubmit={(e) => {
            e.preventDefault()
            setCustomer(customerInput.trim())
            setPage(0)
          }}
        >
          <div className="search" style={{ flex: 1, minWidth: 220 }}>
            <Search size={16} />
            <input className="input" placeholder="Filter by customer ID, e.g. CUST-1001" value={customerInput} onChange={(e) => setCustomerInput(e.target.value)} aria-label="Customer ID" />
          </div>
          <button className="btn">Apply</button>
          {customer && (
            <button type="button" className="btn ghost" onClick={() => { setCustomer(''); setCustomerInput(''); setPage(0) }}>Clear</button>
          )}
        </form>

        {orders.loading ? (
          <TableSkeleton rows={8} />
        ) : orders.error && !data ? (
          <ErrorState error={orders.error} onRetry={orders.reload} />
        ) : !data || data.content.length === 0 ? (
          <EmptyState icon={<ShoppingCart size={34} />} title="No orders found" hint={customer ? 'No order for this customer.' : 'Create an order on the Publish page.'} />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {COLUMNS.map((c) => (
                      <th key={c.field} className="sortable" onClick={() => toggleSort(c.field)} aria-sort={c.field === sortField ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <span className="row" style={{ gap: 4 }}>
                          {c.label}
                          {c.field === sortField && (dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.content.map((o, i) => (
                    <motion.tr key={o.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.02 }}>
                      <td title={fmtDate(o.createdAt)}>{fmtAgo(o.createdAt)}</td>
                      <td className="mono truncate" title={o.orderId}>{o.orderId}</td>
                      <td className="mono">{o.customerId}</td>
                      <td className="mono">{o.productId}</td>
                      <td>{o.quantity}</td>
                      <td>{o.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span className="muted">{fmtNumber(data.totalElements)} orders · page {data.page + 1} of {Math.max(1, data.totalPages)}</span>
              <div className="row">
                <select className="select" style={{ width: 110 }} value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0) }} aria-label="Page size">
                  {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
                </select>
                <button className="btn icon" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
                <button className="btn icon" disabled={page + 1 >= data.totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
              </div>
            </div>
          </>
        )}
      </Card>
    </Page>
  )
}
