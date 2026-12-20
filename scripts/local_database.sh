#!/usr/bin/env bash
# Reset or seed the Compose PostgreSQL database used for local development.
# Refuses to migrate unless the backend is pointed at the Compose db service.

set -euo pipefail

root_directory="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root_directory"

usage() {
  echo "Usage: scripts/local_database.sh drop|seed|reset" >&2
  echo "  drop   Recreate the public schema and apply Alembic head." >&2
  echo "  seed   Seed local tournaments, products, and development participants." >&2
  echo "  reset  Clear local uploads, drop the database schema, migrate, then seed." >&2
}

require_local_backend_database() {
  docker compose exec -T backend python -c "
import sys

from config import settings

host = settings.DB_HOST.lower()
database_name = settings.DB_NAME
if host != 'db' or database_name != 'postgres':
    print(
        'Refusing to change a database that is not the local Compose database postgres on host db.',
        file=sys.stderr,
    )
    sys.exit(1)
"
}

drop_public_schema() {
  docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = current_database()
  AND pid <> pg_backend_pid();

DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO public;
SQL
}

apply_migrations() {
  docker compose exec -T backend alembic upgrade head
}

seed_local_data() {
  docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;

INSERT INTO public.disciplines (slug, created_at, updated_at)
SELECT catalog.slug, now(), now()
FROM (
    VALUES
        ('longsword'),
        ('sabre'),
        ('rapier'),
        ('rapier_dagger'),
        ('singlestick'),
        ('sword_buckler'),
        ('sidesword')
) AS catalog(slug)
WHERE NOT EXISTS (
    SELECT 1
    FROM public.disciplines existing
    WHERE existing.slug = catalog.slug
);

INSERT INTO public.tournaments (
    name,
    slug,
    discipline,
    starts_at,
    ends_at,
    location,
    registration_opens_on,
    registration_closes_on
)
SELECT
    'Monomachia',
    'monomachia-2027',
    'A confirmar',
    -- Local placeholder times. The event schedule is not yet confirmed.
    TIMESTAMPTZ '2027-01-16 00:00:00-03',
    TIMESTAMPTZ '2027-01-17 00:00:00-03',
    'A confirmar',
    CURRENT_DATE - 1,
    DATE '2027-01-16'
WHERE NOT EXISTS (
    SELECT 1
    FROM public.tournaments
    WHERE slug = 'monomachia-2027'
);

-- Development fixtures for Monomachia registration products.
DO $$
DECLARE
    event_id integer;
    seed_product_id integer;
    option_record record;
BEGIN
    SELECT id INTO STRICT event_id
    FROM public.tournaments WHERE slug = 'monomachia-2027';

    FOR option_record IN
        SELECT * FROM (VALUES
            ('Inscrição Social', 'Participação e troféu em caso de vitória. Não inclui outras premiações, cupons ou brindes de patrocinadores.', 50.00::numeric, true),
            ('Inscrição Plena', 'Participação, premiações para ganhadores e distribuição de cupons e brindes de patrocinadores.', 100.00::numeric, true),
            ('Inscrição Plus', 'Inclui todos os benefícios da Inscrição Plena e acrescenta o exclusivo KIT DO COMPETIDOR, atualmente em preparação, além de brindes e comodidades extras, como lanches e bebidas disponibilizados durante o evento. Após o dia 30/11/2026 as camisetas dependerão da disponibilidade dos tamanhos já pedidos nas 60 camisetas que foram encomendadas.', 200.00::numeric, true),
            ('Passe da Realeza', 'Não inclui participação no campeonato oficial. A entrada para espectadores permanece gratuita, porém, no passe da realeza, você terá acesso ao kit de brindes, participação em sorteios, acesso às áreas exclusivas e direito aos combates livres não competitivos de domingo, mediante uso dos equipamentos obrigatórios. Após o dia 30/11/2026 as camisetas dependerão da disponibilidade dos tamanhos já pedidos nas 60 camisetas que foram encomendadas.', 100.00::numeric, false)
        ) AS options(name, description, amount, consumes_capacity)
    LOOP
        SELECT p.id INTO seed_product_id
        FROM public.products p
        JOIN public.tournament_products tp ON tp.product_id = p.id
        WHERE tp.tournament_id = event_id AND p.name = option_record.name
        LIMIT 1;

        IF seed_product_id IS NULL THEN
            INSERT INTO public.products (name, description)
            VALUES (option_record.name, option_record.description)
            RETURNING id INTO seed_product_id;
            INSERT INTO public.tournament_products (tournament_id, product_id, consumes_capacity)
            VALUES (event_id, seed_product_id, option_record.consumes_capacity);
        ELSE
            UPDATE public.products
            SET description = option_record.description, updated_at = now()
            WHERE id = seed_product_id AND description IS DISTINCT FROM option_record.description;
            UPDATE public.tournament_products
            SET consumes_capacity = option_record.consumes_capacity, updated_at = now()
            WHERE tournament_id = event_id AND product_id = seed_product_id
              AND consumes_capacity IS DISTINCT FROM option_record.consumes_capacity;
        END IF;

        IF option_record.amount IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.prices WHERE prices.product_id = seed_product_id
        ) THEN
            INSERT INTO public.prices (product_id, amount)
            VALUES (seed_product_id, option_record.amount);
        END IF;
    END LOOP;
END $$;

-- Illustrative development fixtures. Existing tag records are not overwritten.
INSERT INTO public.tournament_tags (tournament_id, name, eligibility_description)
SELECT tournament.id, fixture.name, fixture.description
FROM public.tournaments AS tournament
CROSS JOIN (VALUES
    ('Mystai', 'Atletas que disputam sua primeira competição.'),
    ('Neophytoi', 'Atletas com menos de um ano de prática de esgrima histórica.'),
    ('Amazones', 'Atletas mulheres cisgênero.'),
    ('Poikilia', 'Atletas de gêneros sub-representados.'),
    ('Hoplitai', 'Atletas experientes que atendam a pelo menos dois dos critérios: 35 anos ou mais, um ou mais filhos, emprego com carteira assinada.')
) AS fixture(name, description)
WHERE tournament.slug = 'monomachia-2027'
  AND NOT EXISTS (
      SELECT 1 FROM public.tournament_tags AS existing
      WHERE existing.tournament_id = tournament.id AND existing.name = fixture.name
  );
-- Local event configurations. Dates and venues are illustrative.
DO $$
DECLARE
    fixture record;
    event_id integer;
    seed_product_id integer;
BEGIN
    FOR fixture IN
        SELECT * FROM (VALUES
            ('Torneio das Flores', 'local-torneio-das-flores', false, 60, 32,
             'Curitiba, PR · Ginásio fictício das Flores',
             'Encontro de espada longa. Dados ilustrativos para desenvolvimento.',
             'Inscrição · Torneio das Flores', 'Participação no Torneio das Flores.', 100.00::numeric),
            ('Liga de Inverno', 'local-liga-de-inverno', true, 180, 20,
             'São Paulo, SP · Sala de armas fictícia',
             'Liga interna de espada longa, exclusiva para membros da guilda. Inscrição gratuita.',
             'Inscrição · Liga de Inverno', 'Participação gratuita na liga interna da guilda.', 0.00::numeric),
            ('Liga Aberta Paulista', 'local-liga-aberta-paulista', false, 90, 100,
             'São Paulo, SP · Centro esportivo fictício',
             'Torneio público fictício de espada longa. Inscrição gratuita.',
             'Inscrição · Liga Aberta Paulista', 'Participação gratuita na Liga Aberta Paulista.', 0.00::numeric)
        ) AS events(name, slug, is_internal, days_ahead, capacity, location,
                    description, product_name, product_description, amount)
    LOOP
        INSERT INTO public.tournaments (
            name, slug, description, discipline, starts_at, ends_at, location,
            registration_opens_on, registration_closes_on, competitor_capacity, is_internal
        )
        SELECT fixture.name, fixture.slug, fixture.description, 'Espada longa',
            (CURRENT_DATE + fixture.days_ahead + TIME '09:00') AT TIME ZONE 'America/Sao_Paulo',
            (CURRENT_DATE + fixture.days_ahead + TIME '18:00') AT TIME ZONE 'America/Sao_Paulo',
            fixture.location, CURRENT_DATE - 7, CURRENT_DATE + fixture.days_ahead - 7,
            fixture.capacity, fixture.is_internal
        WHERE NOT EXISTS (SELECT 1 FROM public.tournaments WHERE slug = fixture.slug);

        SELECT id INTO STRICT event_id FROM public.tournaments WHERE slug = fixture.slug;
        SELECT p.id INTO seed_product_id
        FROM public.products p
        JOIN public.tournament_products tp ON tp.product_id = p.id
        WHERE tp.tournament_id = event_id AND p.name = fixture.product_name
        LIMIT 1;

        IF seed_product_id IS NULL THEN
            INSERT INTO public.products (name, description)
            VALUES (fixture.product_name, fixture.product_description)
            RETURNING id INTO seed_product_id;
            INSERT INTO public.tournament_products (tournament_id, product_id, consumes_capacity)
            VALUES (event_id, seed_product_id, true);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM public.prices WHERE product_id = seed_product_id) THEN
            INSERT INTO public.prices (product_id, amount) VALUES (seed_product_id, fixture.amount);
        END IF;
    END LOOP;
END $$;

-- Increase the previous local default without reducing a customized capacity.
UPDATE public.tournaments SET competitor_capacity = 100, updated_at = now()
WHERE slug = 'local-liga-aberta-paulista' AND competitor_capacity = 40;

-- These selections exercise single, multiple and absent tags under REG-020.
INSERT INTO public.tournament_tags (tournament_id, name, eligibility_description)
SELECT t.id, fixture.name, fixture.description
FROM public.tournaments t
CROSS JOIN (VALUES
    ('Estreantes', 'Atletas sem participações anteriores em torneios.'),
    ('Em formação', 'Atletas com até duas participações anteriores em torneios.'),
    ('35+', 'Atletas com 35 anos ou mais na data do evento.'),
    ('Canhotos', 'Atletas que utilizam predominantemente a mão esquerda.')
) AS fixture(name, description)
WHERE t.slug = 'local-liga-aberta-paulista'
  AND NOT EXISTS (
      SELECT 1 FROM public.tournament_tags existing
      WHERE existing.tournament_id = t.id AND existing.name = fixture.name
  );

COMMIT;
SQL
  docker compose exec -T backend python - < scripts/local_seed_participants.py
}

command="${1:-}"

case "$command" in
  drop)
    require_local_backend_database
    drop_public_schema
    apply_migrations
    ;;
  seed)
    require_local_backend_database
    seed_local_data
    ;;
  reset)
    require_local_backend_database
    docker compose exec -T backend python - < scripts/local_reset_files.py
    drop_public_schema
    apply_migrations
    seed_local_data
    ;;
  *)
    usage
    exit 1
    ;;
esac
