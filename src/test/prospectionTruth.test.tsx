import { render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProspectionTodayPanel from '@/pages/admin/acquisition/ProspectionTodayPanel';

const state = vi.hoisted(() => ({ flag: true as unknown, error: false, gated: false }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  functions: { invoke: vi.fn() },
  from: (table: string) => {
    const response = table === 'system_flags' ? { data: { value: state.flag } }
      : table === 'recruitment_controls' ? { data: { global_enabled: true, autonomous_enqueue_enabled: true } }
      : table === 'outreach_autopilot_gate' ? { data: { gated: state.gated, operational_score: 95 } }
      : { data: [], count: 0, error: state.error ? { message: 'unavailable' } : null };
    const query: Record<string, unknown> = { then: (resolve: (r: unknown) => unknown) => Promise.resolve(response).then(resolve) };
    for (const method of ['select', 'eq', 'gte', 'not', 'order', 'limit', 'maybeSingle']) query[method] = () => query;
    return query;
  },
} }));
afterEach(cleanup);
beforeEach(() => { state.flag = true; state.error = false; state.gated = false; });
describe('prospection evidence', () => {
  it('does not mistake a failed query for zero activity', async () => {
    state.error = true;
    render(<ProspectionTodayPanel />);
    expect(await screen.findByText(/Données opérationnelles indisponibles/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Lancer un cycle/ })).toBeDisabled();
    expect(screen.queryByText('Aucun envoi réel enregistré aujourd\'hui.')).toBeNull();
  });
  it('refuses a string flag and disables a blocked live cycle', async () => {
    state.flag = 'false';
    render(<ProspectionTodayPanel />);
    expect(await screen.findByText('PROSPECTION BLOQUÉE')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Lancer un cycle/ })).toBeDisabled();
  });
  it('shows the commercial gate even with the master switch open', async () => {
    state.gated = true;
    render(<ProspectionTodayPanel />);
    expect(await screen.findByText('ENVOIS BLOQUÉS PAR LE CONTRÔLE OPÉRATIONNEL')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Lancer un cycle/ })).toBeDisabled();
  });
  it('labels all-time counts and permits a cycle only with readable open controls', async () => {
    render(<ProspectionTodayPanel />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Lancer un cycle/ })).not.toBeDisabled());
    expect(screen.getByText('Vérifiées (total)')).toBeTruthy();
    expect(screen.queryByText(/\/ 10/)).toBeNull();
  });
});
