import { cardClass } from './settings-styles'

const PRACTICES = [
  {
    title: 'Armazenamento Irreversível de Senhas (Hash Bcrypt)',
    text: 'As senhas de todos os usuários são processadas por algoritmos criptográficos unidirecionais (bcrypt) com sal de alta entropia. Elas nunca são gravadas em texto simples no banco de dados e jamais ficam visíveis — nem mesmo para o gerente geral ou desenvolvedores do sistema.',
  },
  {
    title: 'Recomendações e Higiene de Credenciais',
    text: 'Recomenda-se que o gerente atualize sua senha periodicamente a cada 90 dias, evite reaproveitar senhas de e-mails pessoais e solicite aos corretores que personalizem sua senha temporária logo após a aprovação da conta.',
  },
]

const BROKER_PRACTICES = [
  {
    title: 'Armazenamento Criptografado (Bcrypt)',
    text: 'Sua senha é protegida por hash criptográfico irreversível. Ninguém tem acesso à sua senha em texto legível, garantindo total privacidade às suas credenciais.',
  },
  {
    title: 'Higiene de Senha & Boas Práticas',
    text: 'Nunca compartilhe seus dados de login com outros corretores. Mantenha sua senha segura e utilize combinações exclusivas para a plataforma MVP CRM.',
  },
]

/** Boas práticas de segurança; na visão do corretor, os textos falam da conta dele. */
function SecurityCard({ isBrokerView = false }: { isBrokerView?: boolean }) {
  const practices = isBrokerView ? BROKER_PRACTICES : PRACTICES
  return (
    <section className={`xl:col-span-5 ${cardClass} flex flex-col gap-4`}>
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
          verified_user
        </span>
        <h2 className="font-headline text-headline-md text-light-on-surface">
          {isBrokerView ? 'Segurança da Sua Conta' : 'Segurança & Boas Práticas'}
        </h2>
      </div>

      {practices.map((practice) => (
        <div
          key={practice.title}
          className="p-3.5 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col gap-1.5"
        >
          <span className="font-body text-title-md text-light-on-surface">{practice.title}</span>
          <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">{practice.text}</p>
        </div>
      ))}
    </section>
  )
}

export default SecurityCard
