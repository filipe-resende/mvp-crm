import { describe, expect, it } from 'vitest'
import { BROKERS } from '@/test/factories'
import { brokerIdsInFilter, brokersInTeam, EMPTY_TEAM_FILTER, matchesTeamFilter } from './team-filter'

describe('brokersInTeam', () => {
  it('sem equipe escolhida devolve todos os corretores', () => {
    expect(brokersInTeam(BROKERS, '')).toHaveLength(3)
  })

  it('com equipe devolve só os corretores dela', () => {
    expect(brokersInTeam(BROKERS, '9').map((broker) => broker.id)).toEqual(['arthur-amaral', 'laura-muniz'])
  })
})

describe('matchesTeamFilter', () => {
  const record = { brokerId: 'arthur-amaral', managerId: '9' }

  it('filtro vazio aceita tudo', () => {
    expect(matchesTeamFilter(record, EMPTY_TEAM_FILTER)).toBe(true)
  })

  it('confere a equipe do lead e o corretor', () => {
    expect(matchesTeamFilter(record, { teamId: '9', brokerId: '' })).toBe(true)
    expect(matchesTeamFilter(record, { teamId: '15', brokerId: '' })).toBe(false)
    expect(matchesTeamFilter(record, { teamId: '', brokerId: 'laura-muniz' })).toBe(false)
  })

  it('lead sem equipe só aparece sem filtro de equipe', () => {
    expect(matchesTeamFilter({ brokerId: null, managerId: null }, { teamId: '9', brokerId: '' })).toBe(false)
  })
})

describe('brokerIdsInFilter', () => {
  it('sem filtro não restringe', () => {
    expect(brokerIdsInFilter(BROKERS, EMPTY_TEAM_FILTER)).toBeNull()
  })

  it('o corretor escolhido vale mais que a equipe', () => {
    expect([...(brokerIdsInFilter(BROKERS, { teamId: '9', brokerId: 'laura-muniz' }) ?? [])]).toEqual(['laura-muniz'])
  })

  it('só equipe: os corretores dela', () => {
    expect([...(brokerIdsInFilter(BROKERS, { teamId: '15', brokerId: '' }) ?? [])]).toEqual(['vitor-oliveira'])
  })
})
