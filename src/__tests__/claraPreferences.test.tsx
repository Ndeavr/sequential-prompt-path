import React from 'react';
import {render,fireEvent,screen,cleanup,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {ClaraPreferences} from '@/pages/ClaraPreferences';

afterEach(cleanup);
const questions=Array.from({length:25},(_,i)=>({
  id:String(i),code:i===16?'priority':'q'+i,display_order:i+1,
  question_en:'Question '+i,question_fr:'Question '+i,
  answer_options:[{code:'A',label_en:'Choose A',label_fr:'Choix A'}]
}));
const base={questions,initial:{},english:true,pro:false,close:vi.fn(),save:async()=>{}};
const progress=()=>screen.getByRole('progressbar').getAttribute('aria-valuenow');

it('waits for a confirmed answer, then resumes at the first unanswered question',async()=>{
  const save=vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValue(undefined);
  const view=render(<ClaraPreferences {...base} save={save}/>);
  fireEvent.click(screen.getByText(/A lower price/));
  await screen.findByRole('alert');
  expect(progress()).toBe('0');
  fireEvent.click(screen.getByText(/A lower price/));
  await screen.findByText('Question 0');
  expect(progress()).toBe('4');
  expect(save).toHaveBeenCalledWith('16','A');
  view.unmount();
  render(<ClaraPreferences {...base} initial={{16:'A'}}/>);
  expect(screen.getByText('Question 0')).toBeTruthy();
  expect(progress()).toBe('4');
});

it('celebrates a newly completed professional profile only once',async()=>{
  const initial=Object.fromEntries(questions.slice(0,24).map(q=>[q.id,'A']));
  const view=render(<ClaraPreferences {...base} pro initial={initial}/>);
  fireEvent.click(screen.getByText('Choose A'));
  await waitFor(()=>expect(progress()).toBe('100'));
  expect(view.container.querySelectorAll('.spark').length).toBeGreaterThan(0);
  view.unmount();
  const resumed=render(<ClaraPreferences {...base} pro initial={{...initial,24:'A'}}/>);
  expect(resumed.container.querySelector('.spark')).toBeNull();
});

it('ends a chat turn after one confirmed preference and resumes on a later visit',async()=>{
  const chat=render(<ClaraPreferences {...base} single/>);
  fireEvent.click(screen.getByText(/A lower price/));
  await screen.findByText(/saved your preference/);
  expect(screen.queryByText('Question 0')).toBeNull();
  chat.unmount();
  render(<ClaraPreferences {...base} single initial={{16:'A'}}/>);
  expect(screen.getByText('Question 0')).toBeTruthy();
  expect(progress()).toBe('4');
});
