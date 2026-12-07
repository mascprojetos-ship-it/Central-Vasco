import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/barlow-condensed/700.css';
import { supabase } from './supabase';
import './style.css';

type Sport = { id: string; name: string };
type News = { id: string; title: string; summary: string; original_url: string | null };
type Match = { id: string; opponent: string; competition: string; starts_at: string; venue: string | null };
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });

function App() {
  const [live, setLive] = useState(() => new URLSearchParams(location.search).get('live') === '1');
  const [sports, setSports] = useState<Sport[]>([]);
  const [sport, setSport] = useState('');
  const [view, setView] = useState<{ news: News[]; matches: Match[] } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const controller = new AbortController();
    void supabase.from('sports').select('id,name').order('sort_order').abortSignal(controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted && data) setSports(data); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const controller = new AbortController();
    let news = supabase.from('news').select('id,title,summary,original_url').order('published_at', { ascending: false }).limit(12);
    let matches = supabase.from('matches').select('id,opponent,competition,starts_at,venue')
      .in('status', ['scheduled', 'live']).order('starts_at').limit(6);
    if (sport) {
      news = news.eq('sport_id', sport);
      matches = matches.eq('sport_id', sport);
    }
    setView(null);
    setError(false);
    void Promise.all([news.abortSignal(controller.signal), matches.abortSignal(controller.signal)]).then(([stories, fixtures]) => {
      if (controller.signal.aborted) return;
      if (stories.error || fixtures.error) return setError(true);
      setView({ news: stories.data, matches: fixtures.data });
    });
    return () => controller.abort();
  }, [sport]);

  function toggleLive() {
    const url = new URL(location.href);
    if (live) url.searchParams.delete('live');
    else url.searchParams.set('live', '1');
    history.replaceState(null, '', url);
    setLive(!live);
  }

  const status = !supabase ? 'Fonte de dados ainda sem conexão.' : error ? 'A fonte de dados está indisponível.' : !view ? 'Carregando…' : '';
  return (
    <div className={live ? 'app broadcast' : 'app'}>
      <header className="top">
        <a className="wordmark" href={live ? '?live=1' : './'}><span aria-hidden="true">✠</span> CENTRAL VASCO</a>
        <nav aria-label="Seções">
          <a href="#noticias">Notícias</a><a href="#agenda">Agenda</a>
        </nav>
        <button type="button" aria-pressed={live} onClick={toggleLive}><span className="dot" />Modo Live</button>
      </header>
      <main>
        <section className="hero" aria-labelledby="title">
          <p>PORTAL CRUZMALTINO</p>
          <h1 id="title">CENTRAL <span>VASCO</span></h1>
          <div className="hero-cross" aria-hidden="true">✠</div>
        </section>
        {sports.length > 0 && <label className="filter">Modalidade
          <select value={sport} onChange={event => setSport(event.target.value)}>
            <option value="">Todas</option>
            {sports.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>}
        {status && <p className="connection" role="status">{status}</p>}
        <div className="board">
          <section id="noticias" className="panel">
            <h2>Minuto a minuto</h2>
            {view?.news.length === 0 && <p>Nenhuma notícia publicada nesta seleção.</p>}
            {view?.news.map(item => <article key={item.id}>
              <h3>{item.original_url && /^https?:\/\//i.test(item.original_url)
                ? <a href={item.original_url} target="_blank" rel="noreferrer">{item.title}</a> : item.title}</h3>
              <p>{item.summary}</p>
            </article>)}
          </section>
          <section id="agenda" className="panel">
            <h2>Próximos jogos</h2>
            {view?.matches.length === 0 && <p>Nenhuma partida cadastrada nesta seleção.</p>}
            {view?.matches.map(item => <article key={item.id}>
              <time dateTime={item.starts_at}>{date.format(new Date(item.starts_at))} · BRT</time>
              <h3>Vasco × {item.opponent}</h3>
              <p>{[item.competition, item.venue].filter(Boolean).join(' · ')}</p>
            </article>)}
          </section>
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
