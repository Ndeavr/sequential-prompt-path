import { render,screen,fireEvent,cleanup } from '@testing-library/react';
import { afterEach,expect,it,vi } from 'vitest';
import { ReelCalendar } from '@/components/booking/ReelCalendar';
import type { SlotCandidate } from '@/services/bookingSlotEngine';

afterEach(cleanup);
it('only continues with a selected server slot, including across weeks',()=>{
  const slots = ['2027-01-02T20:00Z','2027-01-04T22:00Z'].map(start=>({start:new Date(start)} as SlotCandidate));
  const onSelect = vi.fn();
  render(<ReelCalendar slots={slots} title="Test" onSelect={onSelect}/>);
  const next = screen.getByText('Continuer') as HTMLButtonElement;
  expect(next.disabled).toBe(true);
  fireEvent.click(screen.getByText(/^15 h/));
  expect(next.disabled).toBe(false);
  fireEvent.click(screen.getByText(/4 janvier/));
  expect(next.disabled).toBe(true);
  expect(onSelect).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(/^17 h/));
  fireEvent.click(next);
  expect(onSelect).toHaveBeenCalledWith(slots[1]);
});
