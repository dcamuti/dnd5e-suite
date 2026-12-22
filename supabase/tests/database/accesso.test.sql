-- Chi vede e chi modifica cosa. Personaggi: Marta (master), Gino e Pia (giocatori), Ezio (estraneo).
-- Tutto avviene in una transazione annullata alla fine. Lancio: supabase db start && supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'marta@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'gino@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'pia@example.com'),
  ('00000000-0000-0000-0000-00000000000d', 'ezio@example.com');

-- ---------- vale per ogni tabella, anche quelle che verranno ----------
select is_empty($$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$, 'ogni tabella ha la sicurezza per riga');
select is_empty($$ select table_name, privilege_type from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'PUBLIC') $$, 'senza accesso non si ha alcun permesso');
select is_empty($$ select table_name, column_name from information_schema.column_privileges
  where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE')
  and column_name in ('versione', 'modificato', 'autore', 'proprietario', 'utente', 'ruolo') $$, 'versione, date, autore e ruoli non si scrivono dalla pagina');
select is_empty($$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'privato') and has_function_privilege('anon', p.oid, 'execute') $$, 'nessuna funzione è aperta a chi non ha fatto l''accesso');

-- ---------- Marta crea la campagna ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ insert into profili (nome) values ('Marta') $$, 'ognuno crea il proprio profilo');
select results_eq($$ insert into campagne (id, nome) values ('cmp_1', 'Le Miniere') returning proprietario $$,
  $$ values ('00000000-0000-0000-0000-00000000000a'::uuid) $$, 'chi crea la campagna ne è il proprietario');
select lives_ok($$ insert into elementi (campagna, tipo, id, dati) values ('cmp_1', 'npcs', 'npc_1', '{"nome":"Oste","segreto":"è un drago"}') $$, 'il master scrive i suoi dati');
select lives_ok($$ insert into pubblicati (campagna, tipo, id, dati) values ('cmp_1', 'npcs', 'npc_1', '{"nome":"Oste"}') $$, 'il master pubblica');
select lives_ok($$ insert into personali (tipo, id, dati) values ('homebrew', 'hb_1', '{"nome":"Spada"}') $$, 'dati personali');
select throws_ok($$ insert into membri (campagna, utente) values ('cmp_1', '00000000-0000-0000-0000-00000000000d') $$, '42501', null, 'nemmeno il master aggiunge membri senza invito');
select throws_ok($$ insert into campagne (id, nome, proprietario) values ('cmp_x', 'X', '00000000-0000-0000-0000-00000000000b') $$, '42501', null, 'non si creano campagne a nome di altri');
select throws_ok($$ insert into campagne (id, nome) values ('cmp_2', '<b>x</b>') $$, '23514', null, 'niente codice nel nome');

-- gli inviti arriveranno con M5: qui i giocatori li aggiunge il database
reset role;
insert into membri (campagna, utente) values ('cmp_1', '00000000-0000-0000-0000-00000000000b'), ('cmp_1', '00000000-0000-0000-0000-00000000000c');
set local role authenticated;
select lives_ok($$ insert into schede (campagna, id, dati, giocatore) values
  ('cmp_1', 'pc_gino', '{"pf":10}', '00000000-0000-0000-0000-00000000000b'), ('cmp_1', 'pc_pia', '{"pf":12}', '00000000-0000-0000-0000-00000000000c') $$, 'il master assegna le schede');
select throws_ok($$ insert into schede (campagna, id, dati, giocatore) values ('cmp_1', 'pc_ezio', '{}', '00000000-0000-0000-0000-00000000000d') $$, '23503', null, 'niente schede a chi non partecipa');

-- versioni
select results_eq($$ update elementi set dati = '{"nome":"Oste 2"}' where id = 'npc_1' and versione = 1 returning versione, autore $$,
  $$ values (2::bigint, '00000000-0000-0000-0000-00000000000a'::uuid) $$, 'ogni modifica alza la versione e segna l''autore');
select is_empty($$ update elementi set dati = '{}' where id = 'npc_1' and versione = 1 returning id $$, 'chi parte da una versione vecchia non sovrascrive');
select throws_ok($$ update elementi set versione = 99 where id = 'npc_1' $$, '42501', null, 'la versione non si falsifica');
select throws_ok($$ delete from elementi where id = 'npc_1' $$, '42501', null, 'gli elementi si segnano come eliminati, non spariscono');

-- ---------- Gino, giocatore ----------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select lives_ok($$ insert into profili (nome) values ('Gino') $$, 'profilo di Gino');
select results_eq($$ select nome from campagne $$, $$ values ('Le Miniere') $$, 'il giocatore vede la campagna');
select is_empty($$ select 1 from elementi $$, 'il giocatore non legge i dati del master');
select results_eq($$ select dati from pubblicati $$, $$ values ('{"nome":"Oste"}'::jsonb) $$, 'il giocatore legge ciò che è pubblicato');
select results_eq($$ select id from schede $$, $$ values ('pc_gino') $$, 'il giocatore vede solo la propria scheda');
select is_empty($$ select 1 from personali $$, 'i dati personali degli altri non si vedono');
select results_eq($$ select nome from profili order by nome $$, $$ values ('Gino'), ('Marta') $$, 'si vedono i nomi di chi gioca insieme');
select results_eq($$ update schede set dati = '{"pf":7}' returning id $$, $$ values ('pc_gino') $$, 'il giocatore modifica solo la propria scheda');
select throws_ok($$ update schede set giocatore = '00000000-0000-0000-0000-00000000000c' where id = 'pc_gino' $$, '42501', null, 'non può cederla');
select throws_ok($$ update schede set giocatore = null where id = 'pc_gino' $$, '42501', null, 'non può lasciarla senza giocatore');
select throws_ok($$ update schede set eliminato = true where id = 'pc_gino' $$, '42501', null, 'non può eliminarla');
select throws_ok($$ insert into schede (campagna, id, dati) values ('cmp_1', 'pc_nuovo', '{}') $$, '42501', null, 'non crea schede');
select throws_ok($$ insert into elementi (campagna, tipo, id, dati) values ('cmp_1', 'npcs', 'npc_2', '{}') $$, '42501', null, 'non scrive fra i dati del master');
select throws_ok($$ insert into pubblicati (campagna, tipo, id, dati) values ('cmp_1', 'npcs', 'npc_2', '{}') $$, '42501', null, 'non pubblica');
select is_empty($$ update pubblicati set dati = '{}' returning id $$, 'non cambia ciò che è pubblicato');
select is_empty($$ delete from pubblicati returning id $$, 'non toglie ciò che è pubblicato');
select is_empty($$ update campagne set nome = 'Mia' returning id $$, 'non rinomina la campagna');
select throws_ok($$ update membri set ruolo = 'master' $$, '42501', null, 'non si promuove a master');
select is_empty($$ delete from membri where utente = '00000000-0000-0000-0000-00000000000c' returning utente $$, 'non caccia gli altri');
select is_empty($$ update profili set nome = 'Falso' where nome = 'Marta' returning id $$, 'non cambia il nome degli altri');

-- ---------- Ezio, estraneo ----------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select is_empty($$ select id from campagne union all select campagna from membri union all select id from elementi
  union all select id from schede union all select id from pubblicati union all select id from personali union all select nome from profili $$, 'un estraneo non vede nulla');
select throws_ok($$ insert into elementi (campagna, tipo, id, dati) values ('cmp_1', 'npcs', 'npc_3', '{}') $$, '42501', null, 'un estraneo non scrive');
select throws_ok($$ insert into campagne (id, nome) values ('cmp_1', 'Furto') $$, '23505', null, 'non prende il posto di una campagna esistente');

-- ---------- senza accesso ----------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select 1 from campagne $$, '42501', null, 'senza accesso le tabelle sono chiuse');
select throws_ok($$ select 1 from pubblicati $$, '42501', null, 'anche quelle pubblicate');

-- ---------- Gino esce, Pia viene tolta, la campagna finisce nel cestino ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select results_eq($$ delete from membri where utente = '00000000-0000-0000-0000-00000000000b' returning ruolo $$, $$ values ('giocatore') $$, 'un giocatore può uscire');
select is_empty($$ select id from campagne union all select id from schede union all select id from pubblicati $$, 'chi è uscito non vede più nulla');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select results_eq($$ select giocatore, dati from schede where id = 'pc_gino' $$, $$ values (null::uuid, '{"pf":7}'::jsonb) $$, 'la scheda resta al master');
select lives_ok($$ update campagne set eliminata = now() where id = 'cmp_1' $$, 'il master elimina la campagna');
select isnt_empty($$ select id from elementi $$, 'e può ancora recuperarla');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is_empty($$ select id from campagne union all select id from schede union all select id from pubblicati $$, 'nel cestino i giocatori non la vedono');
select is_empty($$ update schede set dati = '{}' returning id $$, 'e non la modificano');

-- ---------- un account eliminato porta via i suoi dati ----------
reset role;
select lives_ok($$ delete from auth.users where id = '00000000-0000-0000-0000-00000000000a' $$, 'account eliminato');
select is_empty($$ select id from campagne union all select id from elementi union all select id from schede
  union all select id from pubblicati union all select id from personali $$, 'nessun dato resta');

select * from finish();
rollback;
