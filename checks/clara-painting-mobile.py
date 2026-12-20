"""Run with Python Playwright and a local Chromium. No provider or customer traffic."""
from pathlib import Path
import io
import os
import wave
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / 'public'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME_BIN'),
                                args=['--autoplay-policy=no-user-gesture-required'])
    for lang in ['en', 'fr']:
        page = browser.new_page(viewport={'width': 375, 'height': 760}, is_mobile=True,
                                has_touch=True, reduced_motion='reduce', service_workers='block')
        requests = []
        def route(r):
            q = r.request
            if q.url == 'https://test.invalid/':
                return r.fulfill(content_type='text/html', body=f'''<meta charset="utf-8">
                <meta name="viewport" content="width=device-width">
                <iframe style="position:fixed;inset:0;width:100%;height:100%" allow="microphone; autoplay"
                data-entry="Peinture intérieure" data-resume="/conversation?ab=clara&lang={lang}&service=peinture+intérieure&ville=&scope="
                src="/reno-bulles/index.html"></iframe>''')
            if q.url.startswith('https://test.invalid/reno-bulles/'):
                path = root / q.url.split('/', 3)[3].split('?')[0]
                if path.is_file() and path.resolve().is_relative_to(root):
                    return r.fulfill(path=path)
            if 'route=clara-turn' in q.url:
                return r.fulfill(headers={'Access-Control-Allow-Origin': '*'}, json={
                    'facts': {**q.post_data_json['state']['facts'], 'surfaceCondition': q.post_data_json['message']},
                    'ready': True, 'choices': [], 'reply': 'OK'})
            if 'route=clara-speech' in q.url:
                requests.append(q.post_data_json)
                buf = io.BytesIO()
                with wave.open(buf, 'wb') as w:
                    w.setparams((1, 2, 8000, 0, 'NONE', 'NONE'))
                    w.writeframes(bytes(64000))
                return r.fulfill(content_type='audio/wav', headers={'Access-Control-Allow-Origin': '*',
                    'X-Clara-Voice': '6DxNjjgC78TfjXZkyocP'}, body=buf.getvalue())
            return r.abort()
        page.route('**/*', route)
        page.goto('https://test.invalid/')
        frame = page.frames[-1]
        for i, stage in enumerate(['start', 'scope', 'account']):
            expected = ['As soon as possible', 'The whole house', 'Sign in'] if lang == 'en' else ['Dès que possible', 'Toute la maison', 'Me connecter']
            button = frame.get_by_role('button', name=expected[i], exact=True)
            button.wait_for(timeout=5000)
            frame.wait_for_function('window.__claraSharedAudio.currentTime > 0 && !window.__claraSharedAudio.paused', timeout=4000)
            assert requests == [{'key': f'paint-{s}-{lang}' + ('-' if s == 'start' else ''), 'speaker': 'mathilde'}
                                for s in ['start', 'scope', 'account'][:i+1]]
            if not i:
                question = frame.locator('#question').inner_text()
                assert (question.index('painter') < question.index('When') if lang == 'en'
                        else question.index('peintre') < question.index('Vous aimeriez'))
            if lang == 'en':
                text = frame.locator('body').inner_text()
                assert 'New search' in text and 'Nouvelle recherche' not in text and 'Écrire' not in text
            if i < 2:
                button.click(timeout=3000)
        # Simulate a returning user and an empty preview without using live accounts.
        frame.evaluate("""() => {
          window.requestRenoMatch = async () => ({status:'empty', match:null, reply:'No match'});
          dialogue.choices=[];
          dialogue.facts.confirmedLocation=true;
          dialogue.facts.city='Laval';
          return runClaraTurn(window.claraCampaignEnglish?'Walls in good condition':'Murs en bon état');
        }""")
        assert frame.locator('#answers button').all_inner_texts() == (
            ['Check property', 'New search'] if lang == 'en' else ['Vérifier la propriété', 'Nouvelle recherche'])
        frame.evaluate("""() => {
          home={propertyId:'test',confirmedLocation:true,city:'Laval'};
          dialogue.reply='État des murs?';
          dialogue.facts={service:'Peinture intérieure',paintingLocation:'intérieur',timing:'Soon',
                          projectScope:'house',confirmedLocation:true,city:'Laval'};
          const prompt=paintWallQuestion(window.claraCampaignEnglish);
          if(prompt.choices[0].label!==(window.claraCampaignEnglish?'Walls in good condition':'Murs en bon état'))
            throw Error('Wrong language');
          if(!paintingStep('Murs en bon état')?.ready || !paintingStep('Walls in good condition')?.ready ||
             paintingStep('Besoin de réparation')?.ready)throw Error('Wall choice regression');
          home=null;
          if(paintingStep('Murs en bon état')?.ready)throw Error('Missing property');
        }""")
        page.close()
        print('PASS', lang, 'mobile, painting first, three Mathilde prompts with simulated audio')
    browser.close()
