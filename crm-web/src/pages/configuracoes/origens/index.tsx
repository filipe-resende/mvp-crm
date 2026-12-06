import { useState } from 'react'
import { LoadErrorBanner, LoadingState } from '../../../components/settings/load-state'
import OriginConsolidation from '../../../components/settings/origin-consolidation'
import StatusMessage, { type StatusFeedback } from '../../../components/settings/status-message'
import { useSettingsData } from '../../../components/settings/use-settings-data'
import { fetchOriginMappingData } from '../../../services/origin.service'

function OriginSettingsPage() {
  const { data, version, error, retry } = useSettingsData(fetchOriginMappingData)
  const [mergeFeedback, setMergeFeedback] = useState<StatusFeedback | null>(null)

  if (!data) {
    return error ? (
      <LoadErrorBanner
        message="Não foi possível carregar as origens. Confirme se a API mock (json-server) está em execução."
        onRetry={retry}
      />
    ) : (
      <LoadingState label="Carregando origens..." />
    )
  }

  return (
    <>
      {error && (
        <LoadErrorBanner message="Não foi possível atualizar os dados. Exibindo a última versão carregada." onRetry={retry} />
      )}
      <StatusMessage feedback={mergeFeedback} />
      <OriginConsolidation
        key={version}
        data={data}
        onReload={() => {
          setMergeFeedback(null)
          retry()
        }}
        onMerged={(feedback) => {
          setMergeFeedback(feedback)
          retry()
        }}
      />
    </>
  )
}

export default OriginSettingsPage
