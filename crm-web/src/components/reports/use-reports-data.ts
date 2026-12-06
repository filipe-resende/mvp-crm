import { useCallback, useEffect, useState } from 'react'
import { fetchReportsData } from '../../services/reports.service'
import type { ReportsData } from '../../types/reports'

export interface ReportsDataState {
  data: ReportsData | null
  hasError: boolean
  now: Date
  reload: () => void
}

/** Carrega a base dos relatórios; `reload` também renova o instante de referência. */
export function useReportsData(): ReportsDataState {
  const [data, setData] = useState<ReportsData | null>(null)
  const [hasError, setHasError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let isCancelled = false
    fetchReportsData()
      .then((loaded) => {
        if (isCancelled) return
        setData(loaded)
        setHasError(false)
      })
      .catch(() => {
        if (!isCancelled) setHasError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [reloadKey])

  const reload = useCallback(() => {
    setHasError(false)
    setNow(new Date())
    setReloadKey((key) => key + 1)
  }, [])

  return { data, hasError, now, reload }
}
