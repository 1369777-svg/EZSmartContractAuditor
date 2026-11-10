-- Таблица пользователей
CREATE TABLE IF NOT EXISTS public.users (
    telegram_id bigint PRIMARY KEY,
    username text,
    credits integer DEFAULT 0 NOT NULL,
    language text DEFAULT 'ru',
    chain text DEFAULT 'ethereum',
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Таблица аудитов
CREATE TABLE IF NOT EXISTS public.audits (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    telegram_id bigint REFERENCES public.users(telegram_id) ON DELETE CASCADE,
    contract_address text NOT NULL,
    chain text NOT NULL,
    status text DEFAULT 'pending' NOT NULL,
    report jsonb,
    cost_usd numeric DEFAULT 0,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Таблица платежей
CREATE TABLE IF NOT EXISTS public.payments (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    telegram_id bigint REFERENCES public.users(telegram_id) ON DELETE CASCADE,
    amount integer NOT NULL,
    currency text DEFAULT 'XTR' NOT NULL,
    status text DEFAULT 'pending' NOT NULL,
    telegram_payment_charge_id text,
    provider_payment_charge_id text,
    invoice_payload text,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Включаем RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Разрешаем всё для service_role (чтобы бот мог писать)
DROP POLICY IF EXISTS "Allow all for service role" ON public.users;
CREATE POLICY "Allow all for service role" ON public.users FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all for service role" ON public.audits;
CREATE POLICY "Allow all for service role" ON public.audits FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all for service role" ON public.payments;
CREATE POLICY "Allow all for service role" ON public.payments FOR ALL USING (true) WITH CHECK (true);
