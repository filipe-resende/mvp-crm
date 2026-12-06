import { useCallback, useEffect, useState } from 'react'
import { useSettingsContext } from './settings-context'

interface SettingsDataState<T> {
  data: T | null
  /** Incrementado a cada carga bem-sucedida; usado como `key` para reiniciar formulários com os dados novos. */
  version: number
  error: boolean
  retry: () => void
  setData: (update: (current: T) => T) => void
}

/** Carrega os dados da aba e recarrega ao clicar em "Atualizar Dados". `load` deve ser estável. */
export function useSettingsData<T>(load: () => Promise<T>): SettingsDataState<T> {
  const { reloadKey } = useSettingsContext()
  const [data, setRawData] = useState<T | null>(null)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState(false)
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let isCancelled = false
    load()
      .then((loaded) => {
        if (isCancelled) return
        setRawData(loaded)
        setVersion((current) => current + 1)
        setError(false)
      })
      .catch(() => {
        if (!isCancelled) setError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [load, reloadKey, retryKey])

  const retry = useCallback(() => {
    setError(false)
    setRetryKey((key) => key + 1)
  }, [])

  const setData = useCallback((update: (current: T) => T) => {
    setRawData((current) => (current === null ? current : update(current)))
  }, [])

  return { data, version, error, retry, setData }
}
