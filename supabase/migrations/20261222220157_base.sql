-- Antro del Master: account e campagne condivise, schema di base (M0).
--
-- Regole generali:
-- - ogni tabella ha la sicurezza per riga (RLS): decide il server chi vede cosa, mai la pagina;
-- - chi non ha fatto l'accesso (anon) non può fare nulla;
-- - i permessi sono dati colonna per colonna: versione, date e autore li scrive solo il database;
-- - i dati riservati del master stanno in «elementi»; ai giocatori arriva solo ciò che il master copia in «pubblicati»;
-- - campagna, tipo e id sono gli stessi identificativi della suite (common/id-visibilita.js).

-- ---------- niente permessi automatici: ogni tabella e funzione nuova parte chiusa ----------
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- funzioni di servizio: schema non raggiungibile dall'API
create schema privato;
grant usage on schema privato to authenticated;

-- ---------- tabelle ----------
create table public.profili (
  id uuid primary key default auth.uid() references auth.users on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 40 and nome !~ '[<>]'),
  creato timestamptz not null default now()
);

create table public.campagne (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  proprietario uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 40 and nome !~ '[<>]'),
  creata timestamptz not null default now(),
  modificato timestamptz not null default now(),
  versione bigint not null default 1,
  eliminata timestamptz -- nel cestino da questa data: i giocatori non la vedono più, il proprietario può recuperarla
);
create index on public.campagne (proprietario);

-- chi partecipa oltre al proprietario; si entra solo con un invito (M5), mai scrivendo qui direttamente
create table public.membri (
  campagna text not null references public.campagne on delete cascade,
  utente uuid not null references auth.users on delete cascade,
  ruolo text not null default 'giocatore' check (ruolo in ('master', 'giocatore')),
  entrato timestamptz not null default now(),
  primary key (campagna, utente)
);
create index on public.membri (utente);

-- tutto ciò che appartiene al master: NPC, incontri, Diario, Mondo, Enigmi, Mappe…
create table public.elementi (
  campagna text not null references public.campagne on delete cascade,
  tipo text not null check (tipo ~ '^[A-Za-z0-9_]{1,32}$'),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  dati jsonb not null check (octet_length(dati::text) <= 2097152),
  eliminato boolean not null default false, -- le cancellazioni restano come segno, per gli altri dispositivi
  versione bigint not null default 1,
  modificato timestamptz not null default now(),
  autore uuid,
  primary key (campagna, tipo, id)
);

-- schede dei PG: del master e del giocatore a cui sono assegnate
create table public.schede (
  campagna text not null references public.campagne on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  giocatore uuid,
  dati jsonb not null check (octet_length(dati::text) <= 2097152),
  eliminato boolean not null default false,
  versione bigint not null default 1,
  modificato timestamptz not null default now(),
  autore uuid,
  primary key (campagna, id),
  -- solo a chi partecipa; quando esce la scheda resta, senza giocatore
  foreign key (campagna, giocatore) references public.membri (campagna, utente) on delete set null (giocatore)
);
create index on public.schede (campagna, giocatore);

-- ciò che il master svela ai giocatori: una copia già senza i campi riservati
create table public.pubblicati (
  campagna text not null references public.campagne on delete cascade,
  tipo text not null check (tipo ~ '^[A-Za-z0-9_]{1,32}$'),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  dati jsonb not null check (octet_length(dati::text) <= 2097152),
  versione bigint not null default 1,
  modificato timestamptz not null default now(),
  autore uuid,
  primary key (campagna, tipo, id)
);

-- dati comuni a tutte le campagne di una persona: homebrew, fonti, preferenze
create table public.personali (
  utente uuid not null default auth.uid() references auth.users on delete cascade,
  tipo text not null check (tipo ~ '^[A-Za-z0-9_]{1,32}$'),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  dati jsonb not null check (octet_length(dati::text) <= 2097152),
  eliminato boolean not null default false,
  versione bigint not null default 1,
  modificato timestamptz not null default now(),
  autore uuid,
  primary key (utente, tipo, id)
);

-- ---------- chi può cosa ----------
-- «security definer»: leggono campagne e membri senza ripassare dalle regole di quelle tabelle (sarebbe un giro infinito)
create function privato.mie_da_master() returns setof text
language sql stable security definer set search_path = '' as $$
  select c.id from public.campagne c where c.proprietario = (select auth.uid())
  union
  select m.campagna from public.membri m join public.campagne c on c.id = m.campagna
  where m.utente = (select auth.uid()) and m.ruolo = 'master' and c.eliminata is null
$$;

create function privato.mie_campagne() returns setof text
language sql stable security definer set search_path = '' as $$
  select c.id from public.campagne c where c.proprietario = (select auth.uid())
  union
  select m.campagna from public.membri m join public.campagne c on c.id = m.campagna
  where m.utente = (select auth.uid()) and c.eliminata is null
$$;

-- le persone con cui si condivide almeno una campagna
create function privato.compagni() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.proprietario from public.campagne c where c.id in (select privato.mie_campagne())
  union
  select m.utente from public.membri m where m.campagna in (select privato.mie_campagne())
$$;

grant execute on function privato.mie_da_master(), privato.mie_campagne(), privato.compagni() to authenticated;

-- ---------- versione, data e autore: li scrive il database ----------
create function privato.segna_versione() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.versione := case when tg_op = 'INSERT' then 1 else old.versione + 1 end;
  new.modificato := now();
  return new;
end $$;

create function privato.segna_autore() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.autore := auth.uid();
  return new;
end $$;

-- il giocatore modifica i dati della sua scheda, ma non può cederla né eliminarla.
-- Quando un giocatore esce è il database (non «authenticated») a togliere l'assegnazione, e quello è permesso.
create function privato.proteggi_scheda() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated')
     and (new.giocatore is distinct from old.giocatore or new.eliminato is distinct from old.eliminato)
     and new.campagna not in (select privato.mie_da_master()) then
    raise exception 'Solo il master può assegnare o eliminare una scheda' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger versione before insert or update on public.campagne for each row execute function privato.segna_versione();
create trigger versione before insert or update on public.elementi for each row execute function privato.segna_versione();
create trigger versione before insert or update on public.schede for each row execute function privato.segna_versione();
create trigger versione before insert or update on public.pubblicati for each row execute function privato.segna_versione();
create trigger versione before insert or update on public.personali for each row execute function privato.segna_versione();
create trigger autore before insert or update on public.elementi for each row execute function privato.segna_autore();
create trigger autore before insert or update on public.schede for each row execute function privato.segna_autore();
create trigger autore before insert or update on public.pubblicati for each row execute function privato.segna_autore();
create trigger autore before insert or update on public.personali for each row execute function privato.segna_autore();
create trigger proteggi before update on public.schede for each row execute function privato.proteggi_scheda();

-- ---------- permessi ----------
revoke all on all tables in schema public from anon, authenticated;

grant select, insert (id, nome), update (nome) on public.profili to authenticated;
grant select, insert (id, nome), update (nome, eliminata) on public.campagne to authenticated;
grant select, delete on public.membri to authenticated;
grant select, insert (campagna, tipo, id, dati, eliminato), update (dati, eliminato) on public.elementi to authenticated;
grant select, insert (campagna, id, dati, giocatore), update (dati, eliminato, giocatore) on public.schede to authenticated;
grant select, insert (campagna, tipo, id, dati), update (dati), delete on public.pubblicati to authenticated;
grant select, insert (tipo, id, dati, eliminato), update (dati, eliminato) on public.personali to authenticated;

-- ---------- regole per riga ----------
alter table public.profili enable row level security;
alter table public.campagne enable row level security;
alter table public.membri enable row level security;
alter table public.elementi enable row level security;
alter table public.schede enable row level security;
alter table public.pubblicati enable row level security;
alter table public.personali enable row level security;

create policy leggi on public.profili for select to authenticated
  using (id = (select auth.uid()) or id in (select privato.compagni()));
create policy crea on public.profili for insert to authenticated with check (id = (select auth.uid()));
create policy modifica on public.profili for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy leggi on public.campagne for select to authenticated
  using (proprietario = (select auth.uid()) or id in (select privato.mie_campagne()));
create policy crea on public.campagne for insert to authenticated with check (proprietario = (select auth.uid()));
create policy modifica on public.campagne for update to authenticated
  using (proprietario = (select auth.uid())) with check (proprietario = (select auth.uid()));

create policy leggi on public.membri for select to authenticated using (campagna in (select privato.mie_campagne()));
create policy esci on public.membri for delete to authenticated
  using (utente = (select auth.uid()) or campagna in (select privato.mie_da_master()));

create policy master on public.elementi for all to authenticated
  using (campagna in (select privato.mie_da_master())) with check (campagna in (select privato.mie_da_master()));

create policy leggi on public.schede for select to authenticated
  using (campagna in (select privato.mie_da_master())
    or (giocatore = (select auth.uid()) and campagna in (select privato.mie_campagne())));
create policy crea on public.schede for insert to authenticated with check (campagna in (select privato.mie_da_master()));
create policy modifica on public.schede for update to authenticated
  using (campagna in (select privato.mie_da_master())
    or (giocatore = (select auth.uid()) and campagna in (select privato.mie_campagne())))
  with check (campagna in (select privato.mie_da_master())
    or (giocatore = (select auth.uid()) and campagna in (select privato.mie_campagne())));

create policy leggi on public.pubblicati for select to authenticated using (campagna in (select privato.mie_campagne()));
create policy crea on public.pubblicati for insert to authenticated with check (campagna in (select privato.mie_da_master()));
create policy modifica on public.pubblicati for update to authenticated
  using (campagna in (select privato.mie_da_master())) with check (campagna in (select privato.mie_da_master()));
create policy togli on public.pubblicati for delete to authenticated using (campagna in (select privato.mie_da_master()));

create policy mie on public.personali for all to authenticated
  using (utente = (select auth.uid())) with check (utente = (select auth.uid()));
