-- Official club records refine positions where available.
with verified(name, club, position, source_url) as (values
  ('Leonardo Rech Ortiz', 'Flamengo', 'Zagueiro', 'https://hmlhub.flamengo.com.br/futebol/elenco'),
  ('Leonardo Pereira', 'Flamengo', 'Zagueiro', 'https://www.flamengo.com.br/noticias/futebol/flamengo-tem-quatro-representantes-na-selecao-do-brasileirao-samuel-lino-e-eleito-o-craque'),
  ('Danilo Luiz da Silva', 'Flamengo', 'Zagueiro', 'https://ftp.flamengo.com.br/noticias/futebol/danilo-renova-contrato-com-o-flamengo-ate-dezembro-de-2027'),
  ('Giorgian Daniel de Arrascaeta Benedetti', 'Flamengo', 'Meia', 'https://www.flamengo.com.br/noticias/futebol/flamengo-tem-quatro-representantes-na-selecao-do-brasileirao-samuel-lino-e-eleito-o-craque'),
  ('Jorge Andres Carrascal Guardo', 'Flamengo', 'Meio-campista', 'https://hmlhub.flamengo.com.br/futebol/elenco'),
  ('Lucas Tolentino Coelho de Lima', 'Flamengo', 'Meio-campista', 'https://hmlhub.flamengo.com.br/futebol/elenco'),
  ('Diego Nicolas de La Cruz Arcosa', 'Flamengo', 'Meio-campista', 'https://hmlhub.flamengo.com.br/futebol/elenco'),
  ('Robert Abel Arboleda Escobar', 'São Paulo', 'Zagueiro', 'https://www.saopaulofc.net/atleta/arboleda/'),
  ('Hercules Pereira do Nascimento', 'Fluminense', 'Volante', 'https://www.fluminense.com.br/jogador/hercules'),
  ('Matheus Fellipe Costa Pereira', 'Cruzeiro', 'Meia', 'https://www.flamengo.com.br/noticias/futebol/flamengo-tem-quatro-representantes-na-selecao-do-brasileirao-samuel-lino-e-eleito-o-craque')
)
update public.scout_targets as target
set position = verified.position,
    metrics = target.metrics || jsonb_build_object(
      'roster_source_url', coalesce(target.metrics ->> 'roster_source_url', target.metrics ->> 'source_url'),
      'source_url', verified.source_url
    )
from verified
where target.sport_id = 'masculino' and target.name = verified.name
  and target.current_club = verified.club and target.metrics ->> 'season' = '2026';
