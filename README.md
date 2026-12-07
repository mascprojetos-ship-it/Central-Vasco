# Central Vasco

Base do portal e painel para transmissões em React, TypeScript e Vite.

```sh
npm ci
npm run dev
npm test
npm run build
```

A URL com `?live=1` abre o Modo Live, inclusive numa fonte de navegador do OBS. O botão **Copiar link para OBS** inclui a modalidade selecionada. A página consulta as tabelas de modalidades, notícias e partidas ao configurar as duas variáveis públicas de `.env.example` em `.env.local`. No Netlify, configure essas variáveis antes do build, que publica `dist/`.

Em **Elencos**, o painel mostra a fonte e o recorte das sete categorias. A prancheta e o planejamento salvam cenários por categoria e temporada neste navegador. Os links de compartilhamento incluem uma cópia do cenário e abrem o Modo Live em outro navegador. Reforços inseridos no planejamento também aparecem nas opções da prancheta.

Em **Planejamento**, a busca de reforços consulta o catálogo público da categoria por nome, posição e clube de referência, com até oito resultados. O catálogo inicial usa súmulas de 2026 e fontes oficiais para posições verificadas. O cadastro manual também aceita atletas fora do catálogo.

## Banco

A migration em `supabase/migrations/` é a instalação inicial em um banco compatível com Supabase. Ela ativa RLS, provisiona perfis em novos cadastros na tabela `public.central_vasco_profiles`, registra a publicação Realtime e cria o bucket de mídia. Conceda o primeiro papel `admin` via sessão administrativa do banco após confirmar o UUID do usuário.

A migration já está registrada no projeto Supabase `neotdgoftxkfaljpmddk`. O portal jurídico mantém seus perfis em `public.profiles`. O ensaio automatizado usa PGlite com contratos mínimos de Auth e Storage. O painel inicia com uma importação do RSS do ge e exibe alterações de notícias e partidas feitas no banco via Realtime, com atualização periódica de reserva. A sincronização automática com fontes externas é uma etapa posterior.
