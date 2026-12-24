import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import ServiceTerritoryMap from './ServiceTerritoryMap';
const from = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from } }));
vi.mock('@/components/ui/LanguageToggle', () => ({ useLanguage: () => ({ lang: 'fr' }) }));
describe('approved illustrated territory', () => {
  it('shows the illustration and city links without requesting coordinates or Google Maps', () => {
    render(<QueryClientProvider client={new QueryClient()}><ServiceTerritoryMap businessName="La Boîte à Outils" areas={['Montréal', 'Laval', 'Rive-Sud'].map(city_name => ({ city_name }))} illustrationSrc="/images/territories/montreal-laval-rive-sud.png" /></QueryClientProvider>);
    expect(screen.getByRole('img').getAttribute('src')).toBe('/images/territories/montreal-laval-rive-sud.png');
    expect(screen.getByRole('link', { name: 'Voir Laval dans Google Maps' })).toBeTruthy();
    expect(screen.queryByText('Chargement de la carte…')).toBeNull();
    expect(document.querySelector('script[src*="maps.googleapis.com"]')).toBeNull();
    expect(from).not.toHaveBeenCalled();
  });
});
