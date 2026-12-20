-- =====================================================================
-- Charges settled from the security deposit
-- ---------------------------------------------------------------------
-- When staff deduct an amount from the deposit (damage, late fee, extra
-- charges), that amount settles part of the booking balance. It is kept in
-- the payments ledger as a verified 'extra_charge' row flagged
-- from_deposit = true, so booking balances, payment status and revenue
-- reports stay consistent. The row is kept in sync automatically whenever
-- security_deposits.deduction_amount changes; nobody records it by hand.
-- =====================================================================

alter table public.payments add column from_deposit boolean not null default false;
create unique index payments_one_deposit_settlement on public.payments (booking_id) where from_deposit;

create or replace function public.trg_sync_deposit_deduction()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.deduction_amount is not distinct from old.deduction_amount then
    return new;
  end if;
  delete from public.payments where booking_id = new.booking_id and from_deposit;
  if coalesce(new.deduction_amount, 0) > 0 then
    insert into public.payments (booking_id, kind, amount, method, paid_at, verification_status,
                                 verified_by, verified_at, notes, recorded_by, from_deposit)
    values (new.booking_id, 'extra_charge', new.deduction_amount, coalesce(new.method, 'cash'), now(), 'verified',
            auth.uid(), now(), 'Settled from security deposit' || coalesce(': ' || nullif(new.deduction_reason, ''), ''),
            auth.uid(), true);
  end if;
  return new;
end $$;

create trigger security_deposits_settlement
  after insert or update of deduction_amount on public.security_deposits
  for each row execute function public.trg_sync_deposit_deduction();

revoke all on function public.trg_sync_deposit_deduction() from public, anon, authenticated;
