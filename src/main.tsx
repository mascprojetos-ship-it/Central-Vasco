import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDown, ArrowUpRight, CalendarDays, Check, ChevronDown, CircleAlert, Copy, ListFilter, Monitor, Newspaper, Radio, RefreshCw } from 'lucide-react';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import { supabase } from './supabase';
import { ClubDesk } from './ClubDesk';
import './style.css';

type Sport = { id: string; name: string; parent_id: string | null };
type News = { id: string; title: string; summary: string; original_url: string | null; category: string; source: string; published_at: string };
type Match = { id: string; opponent: string; competition: string; starts_at: string; venue: string | null; home: boolean; status: string };
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const newsDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const external = (url: string | null) => url && /^https?:\/\//i.test(url) ? url : undefined;

function App() {
  const [live, setLive] = useState(() => new URLSearchParams(location.search).get('live') === '1');
  const [sports, setSports] = useState<Sport[]>([]);
  const [sport, setSport] = useState(() => new URLSearchParams(location.search).get('sport') ?? '');
  const [view, setView] = useState<{ news: News[]; matches: Match[] }>({ news: [], matches: [] });
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(supabase ? 'loading' : 'error');
  const [revision, setRevision] = useState(0);
  const [clipboard, setClipboard] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (!supabase) return;
    const controller = new AbortController();
    void supabase.from('sports').select('id,name,parent_id').order('sort_order').abortSignal(controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted && data) setSports(data); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const refresh = () => setRevision(value => value + 1);
    const channel = client.channel('central-vasco-portal')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'news' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, refresh)
      .subscribe();
    const retry = window.setInterval(refresh, 120_000);
    return () => {
      window.clearInterval(retry);
      void client.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const controller = new AbortController();
    const ids = [sport, ...sports.filter(item => item.parent_id === sport).map(item => item.id)];
    let news = supabase.from('news').select('id,title,summary,original_url,category,source,published_at')
      .order('published_at', { ascending: false }).limit(12);
    let matches = supabase.from('matches').select('id,opponent,competition,starts_at,venue,home,status')
      .or(`status.eq.live,and(status.eq.scheduled,starts_at.gte.${new Date().toISOString()})`)
      .order('starts_at').limit(6);
    if (sport) {
      news = news.in('sport_id', ids);
      matches = matches.in('sport_id', ids);
    }
    void Promise.all([news.abortSignal(controller.signal), matches.abortSignal(controller.signal)]).then(([stories, fixtures]) => {
      if (controller.signal.aborted) return;
      if (stories.error || fixtures.error) return setStatus('error');
      setView({ news: stories.data, matches: fixtures.data });
      setStatus('ready');
    });
    return () => controller.abort();
  }, [sport, sports, revision]);

  function toggleLive() {
    const url = new URL(location.href);
    if (live) url.searchParams.delete('live');
    else {
      url.searchParams.set('live', '1');
      if (!['#elencos', '#prancheta', '#temporada'].includes(url.hash.split('?')[0])) url.hash = '';
    }
    history.replaceState(null, '', url);
    setLive(!live);
    setClipboard('idle');
    if (!live && !url.hash) window.scrollTo(0, 0);
  }

  async function copyLive() {
    const url = new URL(location.href);
    url.searchParams.set('live', '1');
    if (sport) url.searchParams.set('sport', sport);
    else url.searchParams.delete('sport');
    url.hash = '';
    try {
      await navigator.clipboard.writeText(url.href);
      setClipboard('copied');
    } catch {
      setClipboard('error');
    }
  }

  const quickSports = sports.filter(item => ['masculino', 'feminino', 'base', 'futsal'].includes(item.id));
  const [featured, ...stories] = view.news;
  const statusText = status === 'ready' ? 'Dados conectados' : status === 'loading' ? 'Atualizando dados' : supabase ? 'Conexão indisponível' : 'Banco não configurado';

  function selectSport(id: string) {
    if (sport === id) return;
    const url = new URL(location.href);
    if (id) url.searchParams.set('sport', id);
    else url.searchParams.delete('sport');
    history.replaceState(null, '', url);
    setSport(id);
    setStatus('loading');
    setView({ news: [], matches: [] });
  }

  return (
    <div className={live ? 'app broadcast' : 'app'} id="inicio">
      <a className="skip" href="#conteudo">Ir para o conteúdo</a>
      <header className="top">
        <div className="top-inner">
          <a className="wordmark" href="#inicio"><span className="badge" aria-hidden="true">✠</span> CENTRAL<span className="mark-accent">VASCO</span></a>
          {!live && <nav aria-label="Seções"><a href="#noticias"><Newspaper size={16} /> Notícias</a><a href="#agenda"><CalendarDays size={16} /> Agenda</a><a href="#elencos">Elencos</a><a href="#prancheta">Escale seu time</a><a href="#temporada">Planejamento</a></nav>}
          <button type="button" className="live-toggle" aria-pressed={live} aria-label="Modo Live" onClick={toggleLive}>
            {live ? <Radio size={18} /> : <Monitor size={18} />}
            <span>{live ? 'Sair do Modo Live' : 'Modo Live'}</span>
          </button>
        </div>
      </header>
      <main id="conteudo">
        <section className="hero" aria-labelledby="title">
          <div className="hero-art" aria-hidden="true"><span>✠</span></div>
          <div className="hero-body">
            <p className="eyebrow"><span /> PORTAL CRUZMALTINO</p>
            <h1 id="title">CENTRAL <span>VASCO</span></h1>
            {!live && <>
              <p className="hero-deck">Notícias e agenda do Vasco em um só lugar.</p>
              <a className="hero-button" href="#noticias">Ver notícias <ArrowDown size={17} /></a>
            </>}
          </div>
        </section>
        <div className="toolbar">
          {!live && sports.length > 0 && <div className="filters" aria-label="Filtrar por modalidade">
            <button type="button" className="chip" aria-pressed={!sport} onClick={() => selectSport('')}>Todas</button>
            {quickSports.map(item => <button type="button" className="chip" key={item.id} aria-pressed={sport === item.id} onClick={() => selectSport(item.id)}>{item.name}</button>)}
            <label className="filter">
              <ListFilter size={16} aria-hidden="true" />
              <span className="sr-only">Todas as modalidades</span>
              <select value={sport} onChange={event => selectSport(event.target.value)}>
                <option value="">Modalidades</option>
                {sports.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
          </div>}
          <div className="tools">
            <span className={`status ${status}`} role="status"><i />{statusText}</span>
            {!live && supabase && <button className="icon-button" type="button" aria-label="Atualizar painel" title="Atualizar painel" onClick={() => { setStatus('loading'); setRevision(value => value + 1); }}><RefreshCw size={16} /></button>}
            {live && <button className="utility-button" type="button" onClick={copyLive}>{clipboard === 'copied' ? <Check size={16} /> : <Copy size={16} />}{clipboard === 'copied' ? 'Link copiado' : 'Copiar link para OBS'}</button>}
          </div>
        </div>
        {clipboard === 'error' && <p className="feedback" role="status">Não foi possível copiar. O endereço para o OBS está na barra do navegador.</p>}
        {status === 'error' && supabase && <p className="feedback" role="alert"><CircleAlert size={18} /> Falha ao atualizar o painel. {!live && 'Use o botão Atualizar painel para tentar de novo.'}</p>}
        <div className="board">
          <section id="noticias" className="panel" aria-labelledby="news-title">
            <header className="panel-header"><span className="panel-icon"><Newspaper size={21} /></span><h2 id="news-title">Minuto a minuto</h2></header>
            {featured ? <div className="news-body">
              <article className="feature">
                <div className="meta"><span className="category">{featured.category}</span><span>{featured.source} · {newsDate.format(new Date(featured.published_at))}</span></div>
                <h3>{external(featured.original_url) ? <a href={external(featured.original_url)} target="_blank" rel="noreferrer">{featured.title} <ArrowUpRight size={19} aria-hidden="true" /></a> : featured.title}</h3>
                {featured.summary && <p>{featured.summary}</p>}
              </article>
              <div className="news-list">{stories.map(item => <article key={item.id} className="story">
                <div className="meta"><span className="story-category">{item.category}</span><span>{item.source} · {newsDate.format(new Date(item.published_at))}</span></div>
                <h3>{external(item.original_url) ? <a href={external(item.original_url)} target="_blank" rel="noreferrer">{item.title} <ArrowUpRight size={16} aria-hidden="true" /></a> : item.title}</h3>
              </article>)}</div>
            </div> : <p className="empty">{status === 'loading' ? 'Carregando notícias…' : status === 'error' ? 'Notícias indisponíveis no momento.' : 'Nenhuma notícia publicada nesta modalidade.'}</p>}
          </section>
          <section id="agenda" className="panel agenda" aria-labelledby="agenda-title">
            <header className="panel-header"><span className="panel-icon"><CalendarDays size={21} /></span><h2 id="agenda-title">Próximos jogos</h2></header>
            {view.matches.length ? view.matches.map(item => <article className="fixture" key={item.id}>
              <div className="meta">{item.status === 'live' ? <span className="category">Ao vivo</span> : <time dateTime={item.starts_at}>{date.format(new Date(item.starts_at))} · BRT</time>}</div>
              <h3>{item.home ? `Vasco × ${item.opponent}` : `${item.opponent} × Vasco`}</h3>
              <p>{[item.competition, item.venue].filter(Boolean).join(' · ')}</p>
            </article>) : <p className="empty">{status === 'loading' ? 'Carregando agenda…' : status === 'error' ? 'Agenda indisponível no momento.' : 'Nenhum próximo jogo cadastrado nesta seleção.'}</p>}
          </section>
        </div>
        <ClubDesk live={live} />
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
