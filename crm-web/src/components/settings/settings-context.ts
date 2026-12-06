import { useOutletContext } from 'react-router'

export interface SettingsContextValue {
  /** Incrementado pelo botão "Atualizar Dados" para que a aba ativa recarregue seus dados. */
  reloadKey: number
}

export function useSettingsContext(): SettingsContextValue {
  return useOutletContext<SettingsContextValue>()
}
