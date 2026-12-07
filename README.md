# Central Vasco

Base do portal e painel para transmissões em React, TypeScript e Vite.

```sh
npm ci
npm run dev
npm test
npm run build
```

A URL com `?live=1` abre o Modo Live, inclusive numa fonte de navegador do OBS. A página consulta as tabelas de modalidades, notícias e partidas ao configurar as duas variáveis públicas de `.env.example` em `.env.local`. No Netlify, configure essas variáveis antes do build, que publica `dist/`.

## Banco

A migration em `supabase/migrations/` é a instalação inicial em um banco compatível com Supabase. Ela ativa RLS, provisiona perfis em novos cadastros, registra a publicação Realtime e cria o bucket de mídia. Conceda o primeiro papel `admin` via sessão administrativa do banco após confirmar o UUID do usuário.

Valide o catálogo e as dependências antes de aplicar a migration à instância legada. A migration exige que o nome `public.profiles` esteja livre. O ensaio automatizado usa PGlite com contratos mínimos de Auth e Storage. A aplicação hospedada ainda requer validação de Auth, Data API, Storage e Realtime no projeto de destino.
