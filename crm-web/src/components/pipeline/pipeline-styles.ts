import type { IncomeTone, StageTone, Temperature } from '@/types/pipeline'

interface StageToneClasses {
  header: string
  badge: string
}

export const stageToneClasses: Record<StageTone, StageToneClasses> = {
  inverse: {
    header: 'bg-light-inverse-surface text-light-inverse-on-surface',
    badge: 'bg-light-inverse-on-surface/20 text-light-inverse-on-surface',
  },
  'warning-container': {
    header: 'bg-warning-container text-on-warning-container',
    badge: 'bg-on-warning-container/20 text-on-warning-container',
  },
  'surface-variant': {
    header: 'bg-light-surface-variant text-light-primary',
    badge: 'bg-light-primary/20 text-light-primary',
  },
  warning: {
    header: 'bg-warning text-on-warning',
    badge: 'bg-on-warning/20 text-on-warning',
  },
  'primary-container': {
    header: 'bg-light-primary-container text-light-on-primary',
    badge: 'bg-light-on-primary/20 text-light-on-primary',
  },
  accent: {
    header: 'bg-accent text-light-on-primary',
    badge: 'bg-light-on-primary/20 text-light-on-primary',
  },
  'success-container': {
    header: 'bg-success-container text-on-success-container',
    badge: 'bg-on-success-container/20 text-on-success-container',
  },
  'error-container': {
    header: 'bg-light-error-container text-light-on-error-container',
    badge: 'bg-light-on-error-container/20 text-light-on-error-container',
  },
  success: {
    header: 'bg-success text-on-success',
    badge: 'bg-on-success/20 text-on-success',
  },
  secondary: {
    header: 'bg-light-secondary text-light-on-secondary',
    badge: 'bg-light-on-secondary/20 text-light-on-secondary',
  },
  'secondary-container': {
    header: 'bg-light-secondary-container text-light-on-secondary-container',
    badge:
      'bg-light-on-secondary-container/20 text-light-on-secondary-container',
  },
  tertiary: {
    header: 'bg-light-tertiary text-light-on-tertiary',
    badge: 'bg-light-on-tertiary/20 text-light-on-tertiary',
  },
  primary: {
    header: 'bg-light-primary text-light-on-primary',
    badge: 'bg-light-on-primary/20 text-light-on-primary',
  },
  error: {
    header: 'bg-light-error text-light-on-error',
    badge: 'bg-light-on-error/20 text-light-on-error',
  },
}

interface TemperatureConfig {
  label: string
  icon: string
  badge: string
  /** Selo do cartão na visão do corretor (modelo `corretores/meu_pipeline`). */
  brokerBadge: string
  chip: string
  chipIcon: string
  chipIconFilled: boolean
  chipRing: string
  /** Faixa na borda esquerda do cartão do lead (a temperatura lida de relance na coluna). */
  spine: string
}

export const temperatureConfig: Record<Temperature, TemperatureConfig> = {
  quente: {
    label: 'Quente',
    icon: 'local_fire_department',
    badge: 'bg-light-error text-light-on-error',
    brokerBadge: 'bg-light-error text-light-on-error shadow-sm',
    chip: 'bg-light-error-container text-light-on-error-container',
    chipIcon: 'text-light-error',
    chipIconFilled: true,
    chipRing: 'ring-light-error',
    spine: 'bg-light-error',
  },
  morno: {
    label: 'Morno',
    icon: 'wb_sunny',
    badge: 'bg-warning text-on-warning',
    brokerBadge: 'bg-warning text-on-warning shadow-sm',
    chip: 'bg-warning-container text-on-warning-container',
    chipIcon: 'text-warning',
    chipIconFilled: true,
    chipRing: 'ring-warning',
    spine: 'bg-warning',
  },
  frio: {
    label: 'Frio',
    icon: 'ac_unit',
    badge: 'bg-light-primary-container text-light-on-primary',
    brokerBadge: 'bg-light-surface-variant text-light-primary',
    chip: 'bg-light-surface-variant text-light-primary',
    chipIcon: 'text-light-primary',
    chipIconFilled: false,
    chipRing: 'ring-light-primary',
    spine: 'bg-light-primary-container',
  },
}

interface IncomeToneClasses {
  container: string
  icon: string
}

export const incomeToneClasses: Record<IncomeTone, IncomeToneClasses> = {
  neutral: {
    container:
      'bg-light-surface-container-high text-light-on-surface border border-light-outline-variant/60',
    icon: 'text-light-on-surface-variant',
  },
  primary: {
    container:
      'bg-light-surface-variant text-light-primary border border-light-primary/25',
    icon: 'text-light-primary',
  },
  warning: {
    container:
      'bg-warning-container text-on-warning-container border border-warning/40',
    icon: 'text-warning',
  },
  accent: {
    container: 'bg-accent text-light-on-primary shadow-sm',
    icon: 'text-light-on-primary',
  },
}
