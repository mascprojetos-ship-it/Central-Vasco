import { useEffect, useState } from 'react';
import { ArrowUpRight, ClipboardList, Copy, Plus, Search, Shirt, Users, X } from 'lucide-react';
import { supabase } from './supabase';
import './club-desk.css';

const teams = [
  ['masculino', 'Masculino profissional'], ['feminino', 'Feminino profissional'],
  ['sub-20', 'Masculino Sub-20'], ['sub-17', 'Masculino Sub-17'], ['sub-15', 'Masculino Sub-15'],
  ['feminino-sub-20', 'Feminino Sub-20'], ['feminino-sub-17', 'Feminino Sub-17'],
] as const;
const formations = {
  '4-3-3': [['PE', 'CA', 'PD'], ['MC', 'VOL', 'MC'], ['LE', 'ZAG', 'ZAG', 'LD'], ['GOL']],
  '4-2-3-1': [['CA'], ['PE', 'MEI', 'PD'], ['VOL', 'VOL'], ['LE', 'ZAG', 'ZAG', 'LD'], ['GOL']],
  '4-4-2': [['ATA', 'ATA'], ['ME', 'MC', 'MC', 'MD'], ['LE', 'ZAG', 'ZAG', 'LD'], ['GOL']],
  '3-5-2': [['ATA', 'ATA'], ['AE', 'MC', 'VOL', 'MC', 'AD'], ['ZAG', 'ZAG', 'ZAG'], ['GOL']],
  '3-4-3': [['PE', 'CA', 'PD'], ['AE', 'MC', 'MC', 'AD'], ['ZAG', 'ZAG', 'ZAG'], ['GOL']],
};
const decisions = [['keep', 'Fica'], ['loan', 'Empresta'], ['out', 'Vende / dispensa'], ['target', 'Alvos de contratação']] as const;
const sections = [['elencos', 'Elenco', Users], ['prancheta', 'Escale seu time', Shirt], ['temporada', 'Planejamento', ClipboardList]] as const;

type Team = typeof teams[number][0];
type Formation = keyof typeof formations;
type Decision = typeof decisions[number][0];
type Section = typeof sections[number][0];
type Player = { id: string; name: string; position: string; contract_until?: string | null; stats?: { source?: string; source_url?: string; scope?: string; checked_at?: string; latest_match?: string } };
type Target = { id: string; name: string; position: string; club: string };
type Scenario = { formation: Formation; slots: Record<string, string>; moves: Record<string, Decision>; targets: Target[] };
const blank = (): Scenario => ({ formation: '4-3-3', slots: {}, moves: {}, targets: [] });
const teamSet = new Set<string>(teams.map(([value]) => value));
const params = () => new URLSearchParams(location.search);
const fragment = () => location.hash.slice(1).split('?', 1)[0];
const sectionFromUrl = (): Section => {
  const selected = fragment();
  return selected === 'prancheta' || selected === 'temporada' ? selected : 'elencos';
};
const keyFor = (team: string, season: string) => `central-vasco:scenario:1:${team}:${season}`;
const safeText = (text: unknown, max: number) => typeof text === 'string' ? text.trim().slice(0, max) : '';
const normalized = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const seasonNow = new Date().getFullYear();
const initialSeason = String(seasonNow + 1);
const seasons = [seasonNow, seasonNow + 1, seasonNow + 2].map(String);

function sanitize(raw: unknown): Scenario {
  const value = raw && typeof raw === 'object' ? raw as Partial<Scenario> : {};
  const formation = value.formation && Object.hasOwn(formations, value.formation) ? value.formation : '4-3-3';
  const slots: Record<string, string> = {};
  const used = new Set<string>();
  formations[formation].forEach((row, r) => row.forEach((_, c) => {
    const slot = `${r}-${c}`;
    const id = safeText(value.slots?.[slot], 80);
    if (id && !used.has(id)) { slots[slot] = id; used.add(id); }
  }));
  const targets: Target[] = (Array.isArray(value.targets) ? value.targets : []).slice(0, 25).flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const id = safeText(item.id, 80);
    const name = safeText(item.name, 60);
    return /^target-[a-f0-9-]+$/i.test(id) && name ? [{ id, name, position: safeText(item.position, 35), club: safeText(item.club, 60) }] : [];
  }).filter((item, index, list) => list.findIndex(other => other.id === item.id) === index);
  const moves: Record<string, Decision> = {};
  for (const [id, move] of Object.entries(value.moves ?? {}).slice(0, 160)) {
    if (/^[a-f0-9-]{36}$/i.test(id) && decisions.some(([name]) => name === move)) moves[id] = move;
  }
  return { formation, slots, moves, targets };
}

function readScenario(team: Team, season: string, allowShare = false) {
  try {
    const shared = allowShare ? new URLSearchParams(location.hash.split('?')[1]).get('cenario') : null;
    if (shared && shared.length < 16000) return sanitize(JSON.parse(shared));
    return sanitize(JSON.parse(localStorage.getItem(keyFor(team, season)) ?? 'null'));
  } catch { return blank(); }
}

export function ClubDesk({ live }: { live: boolean }) {
  const [section, setSection] = useState(sectionFromUrl);
  const [team, setTeam] = useState<Team>(() => {
    const value = params().get('categoria') ?? params().get('sport');
    return value && teamSet.has(value) ? value as Team : 'masculino';
  });
  const [season, setSeason] = useState(() => {
    const selection = params().get('temporada');
    return selection && /^20\d{2}$/.test(selection) ? selection : initialSeason;
  });
  const [scenario, setScenario] = useState(() => readScenario(team, season, true));
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState(!supabase);
  const [term, setTerm] = useState('');
  const [chosen, setChosen] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const followHash = () => { if (sections.some(([id]) => id === fragment())) setSection(sectionFromUrl()); };
    window.addEventListener('hashchange', followHash);
    return () => window.removeEventListener('hashchange', followHash);
  }, []);

  useEffect(() => {
    if (fragment() === section) document.getElementById(section)?.scrollIntoView({ block: 'start' });
  }, [section]);

  useEffect(() => {
    if (!supabase) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    void supabase.from('players').select('id,name,position,contract_until,stats')
      .eq('sport_id', team).order('name').abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (controller.signal.aborted) return;
        setPlayers(data ?? []);
        setError(Boolean(error));
        setLoading(false);
      });
    return () => controller.abort();
  }, [team]);

  function chooseCategory(next: Team, year: string) {
    setScenario(readScenario(next, year));
    if (next !== team) { setPlayers([]); setLoading(Boolean(supabase)); }
    setTeam(next);
    setSeason(year);
    setChosen('');
    setTerm('');
    setNotice('');
    const url = new URL(location.href);
    url.searchParams.set('categoria', next);
    url.searchParams.set('temporada', year);
    url.hash = section;
    history.replaceState(null, '', url);
  }

  function save(next: Scenario) {
    setScenario(next);
    try { localStorage.setItem(keyFor(team, season), JSON.stringify(next)); }
    catch { setNotice('O navegador não conseguiu guardar este cenário. Use o link para preservar a escalação.'); }
  }

  function assign(slot: string, id: string) {
    const slots = Object.fromEntries(Object.entries(scenario.slots).filter(([key, value]) => key !== slot && value !== id));
    if (id) slots[slot] = id;
    save({ ...scenario, slots });
  }

  async function share() {
    const url = new URL(location.href);
    url.searchParams.delete('sport');
    url.searchParams.set('live', '1');
    url.searchParams.set('categoria', team);
    url.searchParams.set('temporada', season);
    const payload = new URLSearchParams({ cenario: JSON.stringify(scenario) });
    url.hash = `${section === 'temporada' ? 'temporada' : 'prancheta'}?${payload}`;
    try {
      await navigator.clipboard.writeText(url.href);
      setNotice('Link do cenário copiado.');
    } catch {
      setNotice('O navegador bloqueou a cópia do link.');
    }
  }

  function move(id: string, decision: Decision | '') {
    if (!id) return;
    const moves = { ...scenario.moves };
    if (decision) moves[id] = decision;
    else delete moves[id];
    save({ ...scenario, moves });
    setChosen('');
  }

  const options = [...players, ...scenario.targets];
  const byId = new Map(options.map(player => [player.id, player]));
  const count = Object.values(scenario.slots).filter(id => byId.has(id)).length;
  const source = players.find(player => player.stats?.source_url)?.stats;
  const displayed = players.filter(player => normalized(`${player.name} ${player.position}`).includes(normalized(term)));
  const positionGroups = [...new Set(players.map(player => player.position))].map(position => [position, players.filter(p => p.position === position)] as const);

  return <section className="desk" id="elencos" data-view={section} aria-labelledby="club-title">
    <header className="desk-heading">
      <div><p className="eyebrow"><span /> FUTEBOL</p><h2 id="club-title">Elencos e temporada</h2></div>
      <div className="desk-controls">
        <label>Categoria<select aria-label="Categoria do elenco" value={team} onChange={e => chooseCategory(e.target.value as Team, season)}>{teams.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Temporada<select value={season} onChange={e => chooseCategory(team, e.target.value)}>{[...new Set([...seasons, season])].sort().map(year => <option key={year}>{year}</option>)}</select></label>
      </div>
    </header>
    <div className="desk-tabs" aria-label="Ferramentas de elenco">
      {sections.map(([id, title, Icon]) => <a key={id} href={`#${id}`} aria-current={section === id ? 'true' : undefined} onClick={() => {setSection(id);setNotice('');}}><Icon size={17} />{title}</a>)}
    </div>
    {error && <p className="feedback" role="alert">Não foi possível carregar o elenco desta categoria.</p>}
    {loading && <p role="status" className="empty">Carregando elenco…</p>}
    {notice && <p role="status" className="desk-notice">{notice}</p>}

    {section === 'elencos' && <>
      <div className="desk-bar"><label className="player-search"><Search size={17} /><span className="sr-only">Buscar jogador</span><input placeholder="Buscar nome ou posição" value={term} onChange={e => setTerm(e.target.value)} /></label><span>{displayed.length} atletas</span></div>
      {source?.source_url && /^https:\/\//.test(source.source_url) && <p className="desk-source">{source.scope}{source.latest_match ? ` · última súmula na fonte: ${source.latest_match}` : ''}{source.checked_at ? ` · conferido em ${source.checked_at.split('-').reverse().join('/')}` : ''} <a href={source.source_url} target="_blank" rel="noreferrer">{source.source} <ArrowUpRight size={14} /></a></p>}
      {!loading && !error && !displayed.length && <p className="empty">Nenhum atleta corresponde à busca.</p>}
      <ul className="player-grid">{displayed.map(player => <li key={player.id}>
        <span className="shirt-icon"><Shirt size={18} /></span>
        <div><strong>{player.name}</strong><span>{player.position}{player.contract_until ? ` · contrato até ${player.contract_until.slice(0, 4)}` : ''}</span></div>
      </li>)}</ul>
    </>}

    {section === 'prancheta' && <div id="prancheta" className="desk-content">
      <div className="desk-bar">
        <label className="inline-control">Formação <select value={scenario.formation} onChange={e => {
          const formation = e.target.value as Formation;
          const slots = Object.fromEntries(Object.entries(scenario.slots).filter(([slot]) => {
            const [r, c] = slot.split('-').map(Number);
            return formations[formation][r]?.[c] === formations[scenario.formation][r]?.[c] && Boolean(formations[formation][r]?.[c]);
          }));
          save({ ...scenario, formation, slots });
        }}>{Object.keys(formations).map(item => <option key={item}>{item}</option>)}</select></label>
        <span>{count} de 11 escalados</span>
        <button type="button" className="utility-button" onClick={share}><Copy size={16} /> Copiar escalação para live</button>
      </div>
      <div className="pitch" aria-label={`Campo e escalação ${scenario.formation}`}>
        <div className="pitch-lines" aria-hidden="true"><i /><i /><i /></div>
        {formations[scenario.formation].map((row, r) => <div className="pitch-row" key={r}>
          {row.map((position, c) => {
            const slot = `${r}-${c}`;
            const id = scenario.slots[slot] ?? '';
            const player = byId.get(id);
            return <div className={`pitch-slot ${player ? 'assigned' : ''}`} key={slot}>
              <span aria-hidden="true">{position}</span>
              {live ? <strong title={player?.name}>{player?.name ?? 'A definir'}</strong> :
                <select aria-label={`Posição ${position}, linha ${r + 1}, vaga ${c + 1}`} value={player ? id : ''} onChange={e => assign(slot, e.target.value)}>
                  <option value="">Escolher atleta</option>
                  {positionGroups.map(([group, list]) => <optgroup key={group} label={group}>{list.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>)}
                  {scenario.targets.length > 0 && <optgroup label="Reforços simulados">{scenario.targets.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>}
                </select>}
            </div>;
          })}
        </div>)}
      </div>
      {!live && <p className="desk-note">O cenário é salvo neste navegador. Ao escolher alguém que já está em campo, o atleta muda de posição.</p>}
    </div>}

    {section === 'temporada' && <div id="temporada" className="desk-content">
      <div className="desk-bar"><span>Simulação · temporada {season}</span><button className="utility-button" type="button" onClick={share}><Copy size={16} /> Copiar cenário para live</button></div>
      {!live && <div className="plan-forms">
        <form onSubmit={e => { e.preventDefault(); const form = new FormData(e.currentTarget); move(chosen, form.get('decision') as Decision); }}>
          <label>Atleta do elenco<select value={chosen} required onChange={e => setChosen(e.target.value)}><option value="">Selecionar</option>{players.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label>
          <label>Destino<select name="decision">{decisions.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          <button type="submit" className="utility-button"><Plus size={16} /> Aplicar decisão</button>
        </form>
        <form onSubmit={e => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          const name = safeText(data.get('name'), 60);
          if (!name) return;
          if (scenario.targets.length >= 25) { setNotice('Limite de 25 reforços neste cenário.'); return; }
          if (scenario.targets.some(target => normalized(target.name) === normalized(name))) { setNotice('Este reforço já está no cenário.'); return; }
          const target = { id: `target-${crypto.randomUUID()}`, name, position: safeText(data.get('position'), 35), club: safeText(data.get('club'), 60) };
          save({ ...scenario, targets: [...scenario.targets, target] });
          setNotice('');
          form.reset();
        }}>
          <label>Nome do reforço<input name="name" required maxLength={60} placeholder="Nome do atleta" /></label>
          <label>Posição<input name="position" maxLength={35} placeholder="Ex.: Zagueiro" /></label>
          <label>Clube atual<input name="club" maxLength={60} placeholder="Opcional" /></label>
          <button type="submit" className="utility-button"><Plus size={16} /> Adicionar alvo</button>
        </form>
      </div>}
      <div className="plan-board">{decisions.map(([id, label]) => {
        const included = players.filter(player => scenario.moves[player.id] === id);
        const targets = id === 'target' ? scenario.targets : [];
        return <section key={id} className="plan-col" aria-label={label}>
          <h3>{label} <span>{included.length + targets.length}</span></h3>
          {included.length + targets.length === 0 && <p>Em aberto</p>}
          {included.map(player => <div className="plan-card" key={player.id}><div><strong>{player.name}</strong><small>{player.position}</small></div>{!live && <button className="icon-button" type="button" aria-label={`Remover decisão de ${player.name}`} onClick={() => move(player.id,'')}><X size={15} /></button>}</div>)}
          {targets.map(target => <div className="plan-card" key={target.id}><div><strong>{target.name}</strong><small>{[target.position,target.club].filter(Boolean).join(' · ')}</small></div>{!live && <button className="icon-button" type="button" aria-label={`Remover alvo ${target.name}`} onClick={() => save({ ...scenario, targets: scenario.targets.filter(item => item.id !== target.id), slots: Object.fromEntries(Object.entries(scenario.slots).filter(([,value]) => value !== target.id)) })}><X size={15} /></button>}</div>)}
        </section>;
      })}</div>
    </div>}
  </section>;
}
