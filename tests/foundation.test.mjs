import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('foundation migration protects data and separates public, member and admin access', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to anon, authenticated;
      create schema storage;
      create table storage.buckets (
        id text primary key, name text, public boolean, file_size_limit integer, allowed_mime_types text[]
      );
      create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text);
      alter table storage.objects enable row level security;
      grant usage on schema storage to anon, authenticated;
      grant select on storage.objects to anon;
      grant select, insert, update, delete on storage.objects to authenticated;
      create table public.profiles (id uuid primary key);
      alter table public.profiles enable row level security;
      create publication supabase_realtime;
    `);
    const migration = new URL('../supabase/migrations/20261207031547_central_vasco_foundation.sql', import.meta.url);
    await db.exec(await readFile(migration, 'utf8'));
    const publicTables = await db.query("select relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
    assert.equal(publicTables.rows.length, 15);
    assert(publicTables.rows.every(row => row.relrowsecurity));
    const admin = '00000000-0000-0000-0000-000000000001';
    const member = '00000000-0000-0000-0000-000000000002';
    await db.query('insert into auth.users values ($1), ($2)', [admin, member]);
    await db.query("update public.central_vasco_profiles set role = 'admin' where id = $1", [admin]);
    await db.exec("set role anon");
    assert.equal((await db.query('select id from public.sports')).rows.length, 15);
    await assert.rejects(db.query('select * from public.central_vasco_profiles'), /permission denied/);
    await db.exec('reset role; set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [member]);
    assert.deepEqual((await db.query('select id from public.central_vasco_profiles')).rows, [{ id: member }]);
    await assert.rejects(db.query("update public.central_vasco_profiles set role = 'admin'"), /permission denied/);
    await assert.rejects(db.query("insert into public.sports (id, name) values ('foo','Foo')"), /row-level security/);
    await assert.rejects(db.query("insert into storage.objects (bucket_id) values ('central-vasco-media')"), /row-level security/);
    await db.query("insert into public.lineups (user_id, sport_id, formation) values ($1, 'masculino', '4-3-3')", [member]);
    await assert.rejects(db.query("insert into public.lineups (user_id, sport_id, formation) values ($1, 'masculino', '4-3-3')", [admin]), /row-level security/);
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [admin]);
    await db.query("insert into storage.objects (bucket_id) values ('central-vasco-media')");
    await db.query("insert into public.news (title, summary, source, category, published_at) values ('Publicada', 'Texto', 'Fonte', 'Jogo', now()), ('Rascunho', 'Texto', 'Fonte', 'Jogo', null)");
    await db.exec('reset role; set role anon');
    assert.deepEqual((await db.query('select title from public.news')).rows, [{ title: 'Publicada' }]);
    assert.equal((await db.query('select id from public.lineups')).rows.length, 0);
    await db.exec('reset role');
    const publication = await db.query("select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename");
    assert.deepEqual(publication.rows.map(row => row.tablename), ['forum_posts', 'matches', 'news']);
    const rosterMigration = new URL('../supabase/migrations/20261207032618_elencos_2026.sql', import.meta.url);
    const seed = await readFile(rosterMigration, 'utf8');
    await db.exec(seed);
    await db.exec(seed);
    await db.exec('set role anon');
    const groups = await db.query('select sport_id, count(*)::integer as athletes from public.players group by sport_id order by sport_id');
    assert.equal(groups.rows.length, 7);
    assert.equal(groups.rows.reduce((total, row) => total + row.athletes, 0), 274);
    await db.exec('reset role');
    const searchMigration = new URL('../supabase/migrations/20261207034736_busca_reforcos.sql', import.meta.url);
    await db.exec(await readFile(searchMigration, 'utf8'));
    await db.exec(`insert into public.scout_targets (sport_id, name, position, current_club)
      values ('masculino', 'Atleta Secreto', 'Defensor', 'Flamengo')`);
    await db.exec('set role anon');
    const leo = await db.query("select name from public.search_transfer_candidates('masculino','Léo Ortiz','zagueiro','Flamengo')");
    assert.deepEqual(leo.rows, [{ name: 'Leonardo Rech Ortiz' }]);
    const defenders = await db.query("select position from public.search_transfer_candidates('masculino','','zagueiro','Flamengo')");
    assert(defenders.rows.length >= 1 && defenders.rows.length <= 8);
    assert(defenders.rows.every(row => row.position === 'Defensor'));
    assert.equal((await db.query("select name from public.search_transfer_candidates('feminino','Léo Ortiz','','')")).rows.length, 0);
    assert.equal((await db.query("select name from public.search_transfer_candidates('masculino','secreto','','')")).rows.length, 0);
  } finally {
    await db.close();
  }
});
