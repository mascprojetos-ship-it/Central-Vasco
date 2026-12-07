import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Plus, Search } from 'lucide-react';
import { supabase } from './supabase';

type Fields = { name: string; position: string; club: string };
type Candidate = { id: string; name: string; position: string; current_club: string | null; source_url: string | null };
const empty = (): Fields => ({ name: '', position: '', club: '' });
const queryText = (value: string) => value.trim().length >= 2 ? value.trim() : '';

export function ReinforcementForm({ category, onAdd }: { category: string; onAdd: (fields: Fields) => boolean }) {
  const [fields, setFields] = useState<Fields>(empty);
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [results, setResults] = useState<Candidate[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const name = queryText(fields.name);
  const position = queryText(fields.position);
  const club = queryText(fields.club);
  const searching = Boolean((name || position || club) && !selected);

  useEffect(() => {
    const client = supabase;
    if (!searching || !client) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void client.rpc('search_transfer_candidates', {
        category, player_name: name, player_position: position, club_name: club,
      }).abortSignal(controller.signal).then(({ data, error }) => {
        if (controller.signal.aborted) return;
        setResults(error ? [] : data ?? []);
        setState(error ? 'error' : 'ready');
      });
    }, 280);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [category, name, position, club, searching]);

  function change(key: keyof Fields, value: string) {
    const next = { ...fields, [key]: value };
    if (selected || queryText(fields[key]) !== queryText(value)) {
      setResults([]);
      setState('loading');
    }
    setSelected(null);
    setFields(next);
  }

  function choose(candidate: Candidate) {
    setSelected(candidate);
    setFields({ name: candidate.name, position: candidate.position, club: candidate.current_club ?? '' });
    setResults([]);
    setState('idle');
  }

  return <form className="reinforcement" onSubmit={event => {
    event.preventDefault();
    const name = fields.name.trim();
    if (!name || !onAdd({ name, position: fields.position.trim(), club: fields.club.trim() })) return;
    setFields(empty());
    setSelected(null);
    setResults([]);
    setState('idle');
  }}>
    <div className="reinforcement-heading"><Search size={17} aria-hidden="true" /><strong>Buscar reforço</strong></div>
    <label>Nome do reforço<input value={fields.name} onChange={event => change('name', event.target.value)} autoComplete="off" required maxLength={60} placeholder="Digite o nome do atleta" /></label>
    <div className="reinforcement-filters">
      <label>Posição<input value={fields.position} onChange={event => change('position', event.target.value)} autoComplete="off" maxLength={35} placeholder="Ex.: Zagueiro" /></label>
      <label>Clube de referência<input value={fields.club} onChange={event => change('club', event.target.value)} autoComplete="off" maxLength={60} placeholder="Ex.: Bahia" /></label>
    </div>
    {searching && <div className="suggestions">
      <p aria-live="polite">
        {!supabase || state === 'error' ? 'Busca indisponível. Você pode preencher e adicionar o alvo.'
          : state === 'loading' ? 'Buscando jogadores…'
          : results.length ? `${results.length} sugestões nas súmulas de 2026`
          : 'Nenhum resultado. Você pode adicionar o alvo manualmente.'}
      </p>
      {results.length > 0 && <ul aria-label="Sugestões de reforços">{results.map(item => <li key={item.id}>
        <button type="button" onClick={() => choose(item)}><strong>{item.name}</strong><small>{[item.position, item.current_club].filter(Boolean).join(' · ')}</small></button>
        {item.source_url && /^https:\/\//i.test(item.source_url) && <a href={item.source_url} target="_blank" rel="noreferrer" aria-label={`Fonte de ${item.name}`} title="Conferir fonte"><ArrowUpRight size={16} /></a>}
      </li>)}</ul>}
    </div>}
    {selected && <p className="selected-candidate"><Check size={15} aria-hidden="true" /> Atleta selecionado</p>}
    <button type="submit" className="utility-button"><Plus size={16} /> Adicionar alvo</button>
  </form>;
}
