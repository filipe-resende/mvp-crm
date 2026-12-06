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

function SecurityCard() {
  return (
    <section className={`xl:col-span-5 ${cardClass} flex flex-col gap-4`}>
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
          verified_user
        </span>
        <h2 className="font-headline text-headline-md text-light-on-surface">Segurança &amp; Boas Práticas</h2>
      </div>

      {PRACTICES.map((practice) => (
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
