import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fromDbDebtRow,
  fromDbGreenbarSettingsRow,
  fromDbPayScheduleRow,
  fromDbPlannedItemRow,
  isValidUuid,
  toDbDebtRow,
  toDbGreenbarSettingsRow,
  toDbPayScheduleRow,
  toDbPlannedItemRow,
} from './supabaseV12Sync';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ROW_ID = '22222222-2222-4222-8222-222222222222';

test('supabaseV12Sync: pay_schedules mappers preserve snake_case columns and strip non-UUID local ids', () => {
  assert.equal(isValidUuid(ROW_ID), true);
  assert.equal(isValidUuid('pay-12345'), false);

  const localPay = {
    id: 'pay-12345',
    name: 'Primary Paycheck',
    amount: 2850.5,
    frequency: 'biweekly' as const,
    nextPayDate: '2026-12-26',
    accountId: 'acc-chk',
    active: true,
    notes: 'Direct deposit',
  };
  const dbRow = toDbPayScheduleRow(localPay, USER_ID);
  assert.equal(dbRow.id, undefined);
  assert.equal(dbRow.user_id, USER_ID);
  assert.equal(dbRow.entry_type, 'income');
  assert.equal(dbRow.frequency, 'biweekly');
  assert.equal(dbRow.next_date, '2026-12-26');
  assert.equal(dbRow.account_id, 'acc-chk');
  assert.equal(dbRow.is_active, true);

  const roundTripped = fromDbPayScheduleRow({ ...dbRow, id: ROW_ID });
  assert.equal(roundTripped.id, ROW_ID);
  assert.equal(roundTripped.name, 'Primary Paycheck');
  assert.equal(roundTripped.nextPayDate, '2026-12-26');
  assert.equal(roundTripped.accountId, 'acc-chk');

  // One-time planned item maps to frequency: 'once'
  const planned = {
    id: ROW_ID,
    name: 'Car Insurance',
    amount: 420,
    type: 'expense' as const,
    date: '2027-01-15',
    category: 'Auto',
  };
  const dbPlanned = toDbPlannedItemRow(planned, USER_ID);
  assert.equal(dbPlanned.id, ROW_ID);
  assert.equal(dbPlanned.frequency, 'once');
  assert.equal(dbPlanned.entry_type, 'expense');
  const plannedBack = fromDbPlannedItemRow(dbPlanned);
  assert.equal(plannedBack.category, 'Auto');
  assert.equal(plannedBack.type, 'expense');
  assert.equal(plannedBack.date, '2027-01-15');
});

test('supabaseV12Sync: debts mappers round-trip debt_type enums and preserve numeric bounds', () => {
  const debt = {
    id: 'debt-acc-chase',
    name: 'Chase Sapphire',
    type: 'Credit Card' as const,
    currentBalance: 4500,
    apr: 21.99,
    minimumPayment: 120,
    linkedAccountId: 'acc-chase',
  };
  const dbDebt = toDbDebtRow(debt, USER_ID);
  assert.equal(dbDebt.id, undefined);
  assert.equal(dbDebt.debt_type, 'credit_card');
  assert.equal(dbDebt.current_balance, 4500);
  assert.equal(dbDebt.minimum_payment, 120);
  assert.equal(dbDebt.linked_account_id, 'acc-chase');

  const back = fromDbDebtRow({ ...dbDebt, id: ROW_ID });
  assert.equal(back.id, ROW_ID);
  assert.equal(back.type, 'Credit Card');
  assert.equal(back.linkedAccountId, 'acc-chase');
});

test('supabaseV12Sync: greenbar_settings mappers align exact snake_case columns and dedupe dismissed merchants', () => {
  const row = toDbGreenbarSettingsRow(
    {
      lowBalanceThreshold: 500,
      isolatePropertyCashFlow: true,
      debtStrategy: 'snowball',
      debtExtraMonthlyPayment: 350,
    },
    ['spotify', 'spotify', 'hulu'],
    USER_ID
  );
  assert.equal(row.user_id, USER_ID);
  assert.equal(row.low_balance_threshold, 500);
  assert.equal(row.isolate_property_cashflow, true);
  assert.equal(row.debt_strategy, 'snowball');
  assert.equal(row.debt_extra_monthly_payment, 350);
  assert.deepEqual(row.dismissed_recurring_merchants, ['spotify', 'hulu']);

  const parsed = fromDbGreenbarSettingsRow(row);
  assert.equal(parsed.settings.lowBalanceThreshold, 500);
  assert.equal(parsed.settings.isolatePropertyCashFlow, true);
  assert.equal(parsed.settings.debtStrategy, 'snowball');
  assert.equal(parsed.settings.debtExtraMonthlyPayment, 350);
  assert.deepEqual(parsed.dismissedRecurringKeys, ['spotify', 'hulu']);
});
