/**
 * Editorial content for the four contractor "alternatives" guides.
 * French (Quebec) and English (Canada) are written separately. Examples are
 * hypothetical and labelled as such; no result is promised.
 */
import type { CalcChannel, CalcLang } from '../features/adAlternatives/costCalculator';

export interface AdAlternativeSection { h2: string; paragraphs: string[]; bullets?: string[] }
export interface AdAlternativePage {
  lang: CalcLang; channel: CalcChannel; path: string; alternate: string; sibling: string; siblingLabel: string;
  title: string; description: string; eyebrow: string; h1: string; answerLabel: string; answer: string;
  sections: AdAlternativeSection[];
  example: { h2: string; intro: string; rows: Array<[string, string]>; outcome: string[] };
  after: AdAlternativeSection[];
  faqTitle: string; faq: Array<{ q: string; a: string }>;
}

/** First publication; change only after a substantive editorial review. */
export const AD_ALTERNATIVES_PUBLISHED = '2026-12-20';
export const AD_ALTERNATIVES_SIGNATURE: Record<CalcLang, string> = {
  fr: 'Vous vous occupez de vos clients. Clara s’occupe de trouver les prochains.',
  en: 'While you work, Clara looks for your next customer.',
};
export const AD_ALTERNATIVES_TRADEMARK: Record<CalcLang, string> = {
  fr: 'Google Ads, Meta, Facebook et Instagram sont des marques de leurs propriétaires respectifs. UNPRO est indépendant de ces entreprises.',
  en: 'Google Ads, Meta, Facebook and Instagram are trademarks of their respective owners. UNPRO is independent of these companies.',
};

const unproFr: AdAlternativeSection = {
  h2: 'Où UNPRO se place : des rendez-vous exclusifs, selon votre offre',
  paragraphs: [
    'UNPRO ne vend pas de clics ni de demandes partagées entre plusieurs entreprises. Clara, l’assistante d’UNPRO, discute avec le propriétaire, précise son projet, son secteur, son budget et son échéancier, puis recommande l’entrepreneur le plus compatible avec la situation.',
    'L’entrée se fait par la Présence IA — Lancement : 350 $ + taxes, payés une seule fois, pour votre profil professionnel et 12 mois de présence sur UNPRO. Paiement unique · sans abonnement automatique · taxes en sus. Cette activation ne comprend aucun rendez-vous par défaut.',
    'Les rendez-vous exclusifs relèvent d’un forfait distinct, établi sur devis selon votre métier, votre territoire et votre capacité. La quantité, le prix et les conditions sont affichés avant tout paiement. Un rendez-vous exclusif est réservé à une seule entreprise : la vôtre.',
  ],
};
const unproEn: AdAlternativeSection = {
  h2: 'Where UNPRO fits: exclusive appointments, depending on your offer',
  paragraphs: [
    'UNPRO doesn’t sell clicks or requests shared among several companies. Clara, UNPRO’s assistant, talks with the homeowner, pins down the project, the area, the budget and the timing, then recommends the contractor who fits the situation best.',
    'You start with AI Presence — Launch: $350 + tax, paid once, for your professional profile and 12 months of presence on UNPRO. One-time payment · no automatic subscription · taxes extra. This activation includes no appointments by default.',
    'Exclusive appointments are a separate plan, quoted for your trade, your territory and your capacity. The quantity, the price and the terms are shown before any payment. An exclusive appointment goes to one company only: yours.',
  ],
};

export const AD_ALTERNATIVES: AdAlternativePage[] = [
  {
    lang: 'fr', channel: 'google-ads', path: '/alternatives/google-ads', alternate: '/en/alternatives/google-ads',
    sibling: '/alternatives/meta-ads', siblingLabel: 'Lire aussi : alternative à Meta Ads (Facebook, Instagram)',
    title: 'Alternative à Google Ads pour entrepreneurs en rénovation | UNPRO',
    description: 'Google Ads capte l’intention locale, mais chaque clic se paie. Calculez votre coût réel par rendez-vous et par client, et voyez quand garder ce canal.',
    eyebrow: 'ENTREPRENEURS · PUBLICITÉ SUR GOOGLE',
    h1: 'Alternative à Google Ads : ce que vos rendez-vous vous coûtent vraiment',
    answerLabel: 'La réponse courte',
    answer: 'Google Ads reste utile quand un propriétaire cherche tout de suite un service précis près de chez lui. Sa limite : chaque clic se paie, que l’appel devienne un contrat ou non. La vraie alternative, c’est d’ajouter des sources qui ne se facturent pas au clic — fiche d’entreprise locale, référencement local, recommandations — et de mesurer tous vos canaux avec le même calcul : le coût par rendez-vous tenu et le coût par nouveau client.',
    sections: [
      {
        h2: 'Ce que Google Ads fait bien : capter l’intention locale',
        paragraphs: [
          'Quelqu’un qui tape « peintre intérieur Longueuil » ou « isolation entretoit Laval » a déjà un besoin et souvent une échéance. Aucun autre canal payant ne vous place aussi directement devant cette intention.',
          'Le revers est mécanique. Vous payez le clic, pas le contrat. Les mots-clés de rénovation dans les grandes villes sont convoités par les entreprises locales, les franchises et les plateformes de demandes; le prix du clic suit la concurrence, pas votre marge. Et un clic peut venir d’un locataire curieux, d’un concurrent ou d’un projet à deux heures de route.',
        ],
        bullets: [
          'Fort : besoins urgents, services précis, secteurs que vous voulez vraiment desservir.',
          'Fragile : mots-clés larges, grandes zones, page d’arrivée générique, appels manqués pendant que vous êtes sur un chantier.',
        ],
      },
      {
        h2: 'Référencement local et recommandations : ce qui travaille encore quand le budget s’arrête',
        paragraphs: [
          'Une annonce disparaît le jour où vous coupez le budget. Une fiche d’entreprise complète, des avis récents, des pages claires par service et par ville, et des photos de vrais chantiers continuent de vous faire trouver sans facture au clic. C’est plus lent à bâtir, mais chaque amélioration reste acquise.',
          'Les recommandations suivent une autre logique : le propriétaire arrive déjà convaincu qu’il parle à la bonne entreprise. Le rendez-vous est plus court, la soumission moins contestée. C’est aussi de cette façon que de plus en plus de propriétaires commencent : ils décrivent leur projet à un assistant et demandent qui appeler, au lieu de comparer dix annonces.',
        ],
      },
      {
        h2: 'Quand garder Google Ads',
        paragraphs: ['Garder un canal qui paie est une bonne décision. Conservez Google Ads si ces conditions sont réunies :'],
        bullets: [
          'Votre coût par nouveau client, temps compris, laisse une marge qui vous convient.',
          'Vous répondez aux appels et aux formulaires rapidement, y compris en saison forte.',
          'Vos campagnes visent des services et des secteurs précis, pas « rénovation » partout au Québec.',
          'Vous savez, chaque mois, combien de rendez-vous tenus et de contrats viennent de ce canal.',
        ],
      },
    ],
    example: {
      h2: 'Exemple chiffré : une entreprise de peinture intérieure',
      intro: 'Exemple hypothétique, pour illustrer le calcul. Une entreprise de peinture de la Rive-Sud regarde un mois de Google Ads.',
      rows: [
        ['Dépenses publicitaires', '3 000 $'],
        ['Honoraires de gestion', '750 $'],
        ['Temps commercial : 10 h à 50 $', '500 $'],
        ['Autres frais (suivi d’appels, page d’arrivée, photos)', '750 $'],
        ['Total du mois', '5 000 $'],
        ['Rendez-vous tenus : 10', '500 $ par rendez-vous'],
        ['Nouveaux clients : 4', '1 250 $ par client'],
      ],
      outcome: [
        'Dans le tableau de bord publicitaire, ce mois-là affiche 3 000 $. Le coût réel est de 5 000 $, et c’est lui qui se compare à la valeur d’un contrat.',
      ],
    },
    after: [
      {
        h2: 'Marge : ce qu’il reste après le coût d’acquisition',
        paragraphs: [
          'Toujours dans cet exemple, supposons un contrat moyen de 4 800 $ et une marge brute de 40 %, soit 1 920 $ par contrat. Une fois les 1 250 $ d’acquisition retirés, il reste 670 $ pour couvrir les frais fixes et dégager un profit.',
          'Le même canal devient très rentable si un client rappelle pour l’extérieur l’été suivant ou vous recommande à son voisin. Il devient déficitaire si le contrat moyen baisse à 2 500 $. Le coût par client ne veut rien dire tant qu’il n’est pas placé à côté de votre marge.',
        ],
      },
      {
        h2: 'Le temps perdu, le coût qu’on oublie',
        paragraphs: [
          'Sur 10 rendez-vous tenus, 6 n’ont pas mené à un contrat. Ce sont des déplacements, des mesures et des soumissions pour rien : des heures prises sur les chantiers ou sur les soirées. Les compter à votre coût horaire, comme dans le calculateur ci-dessous, change souvent le classement de vos canaux.',
          'Réduire ce temps ne demande pas forcément plus de demandes. Il faut des demandes mieux préparées : projet décrit, secteur confirmé, budget et échéancier connus avant de prendre la route.',
        ],
      },
      unproFr,
    ],
    faqTitle: 'Questions fréquentes sur Google Ads en rénovation',
    faq: [
      { q: 'Est-ce que je devrais arrêter Google Ads?', a: 'Pas si le canal est rentable une fois votre temps compté. Calculez d’abord votre coût par nouveau client sur une période complète, comparez-le à votre marge par contrat, puis décidez. Beaucoup d’entreprises gardent Google Ads pour quelques services précis et développent d’autres sources à côté.' },
      { q: 'Quelle est la différence entre Google Ads et le référencement local?', a: 'Google Ads place une annonce payée au clic au-dessus des résultats. Le référencement local améliore ce qui apparaît sans paiement au clic : votre fiche d’entreprise, vos avis et vos pages de services par ville. Le premier agit vite et s’arrête avec le budget; le second se bâtit lentement et dure.' },
      { q: 'Comment calculer mon coût par rendez-vous?', a: 'Additionnez, pour une même période, vos dépenses publicitaires, vos honoraires, vos heures commerciales multipliées par votre coût horaire et vos autres frais. Divisez ce total par le nombre de rendez-vous réellement tenus. Divisez-le par le nombre de nouveaux clients pour obtenir votre coût d’acquisition par client.' },
      { q: 'Qu’est-ce qu’un rendez-vous exclusif chez UNPRO?', a: 'Un rendez-vous attribué à une seule entreprise, après que Clara a précisé le projet avec le propriétaire. Les rendez-vous font partie d’un forfait distinct de l’activation de 350 $ + taxes; la quantité et le prix sont affichés avant le paiement.' },
      { q: 'UNPRO remplace-t-il Google Ads?', a: 'UNPRO s’ajoute à vos sources de clients. Vous pouvez garder vos campagnes, mesurer chaque canal avec le même calcul et mettre votre budget là où le coût par client est le meilleur.' },
    ],
  },
  {
    lang: 'fr', channel: 'meta-ads', path: '/alternatives/meta-ads', alternate: '/en/alternatives/meta-ads',
    sibling: '/alternatives/google-ads', siblingLabel: 'Lire aussi : alternative à Google Ads',
    title: 'Alternative à Meta Ads (Facebook, Instagram) en rénovation | UNPRO',
    description: 'Les formulaires Facebook et Instagram amènent du volume, pas toujours des projets mûrs. Calculez votre coût par rendez-vous tenu et par client en rénovation.',
    eyebrow: 'ENTREPRENEURS · PUBLICITÉ FACEBOOK ET INSTAGRAM',
    h1: 'Alternative à Meta Ads : beaucoup de formulaires, combien de vrais projets?',
    answerLabel: 'La réponse courte',
    answer: 'Facebook et Instagram sont excellents pour montrer votre travail à des gens qui ne cherchaient rien. Un formulaire rempli en deux touches arrive vite, mais le projet derrière est souvent flou. L’alternative tient en deux gestes : qualifier le projet avant de vous déplacer, et bâtir des partenariats qui vous envoient des clients déjà décidés. Dans tous les cas, comptez votre coût par rendez-vous tenu, pas par formulaire reçu.',
    sections: [
      {
        h2: 'Ce que Facebook et Instagram font bien : montrer votre travail',
        paragraphs: [
          'Un avant-après de sous-sol, une vidéo de laine soufflée dans un entretoit, une cuisine repeinte en deux jours : ces images arrêtent le pouce. Meta vous permet de les montrer aux propriétaires d’un secteur donné, même s’ils n’ont encore rien cherché.',
          'C’est la grande différence avec la recherche : vous créez l’envie au lieu de répondre à une demande. Pour faire connaître une entreprise, annoncer une promotion saisonnière ou rester présent dans un quartier, c’est efficace.',
        ],
      },
      {
        h2: 'Formulaires instantanés : le volume avant l’intention',
        paragraphs: [
          'Les formulaires de Meta se remplissent presque tout seuls : le nom, le téléphone et le courriel viennent du compte de la personne. Deux touches, et la demande part. C’est ce qui fait baisser le coût par formulaire, et c’est aussi ce qui le rend trompeur.',
          'Une partie de ces personnes ne se souviennent plus d’avoir répondu, n’ont pas de budget arrêté ou pensent à un projet « un jour ». Chaque formulaire demande pourtant un appel, parfois trois. Le vrai coût se trouve là : dans les rappels, les rendez-vous annulés et les visites qui ne mènent nulle part.',
        ],
        bullets: [
          'Fort : notoriété locale, projets visuels, promotions saisonnières, reciblage de visiteurs.',
          'Fragile : formulaires sans question de qualification, grandes zones, rappels faits le lendemain.',
        ],
      },
      {
        h2: 'Qualification et partenariats : l’autre chemin',
        paragraphs: [
          'Qualifier, c’est poser les bonnes questions avant le déplacement : quel est le projet, où, pour quand, avec quel budget, et qui décide. Quelques questions suffisent à écarter une bonne partie des visites inutiles — et à arriver mieux préparé aux autres.',
          'Les partenariats font le reste. Un fournisseur de matériaux, un entrepreneur d’un métier complémentaire, un inspecteur en bâtiment ou un courtier immobilier voient passer des propriétaires au moment précis où le besoin apparaît. Un client envoyé par quelqu’un en qui il a confiance arrive avec un projet réel et une attente claire.',
        ],
      },
      {
        h2: 'Quand garder Meta Ads',
        paragraphs: ['Meta mérite sa place dans votre budget si ces conditions sont réunies :'],
        bullets: [
          'Votre service se montre bien en photo ou en vidéo et vous avez de vrais chantiers à présenter.',
          'Quelqu’un rappelle chaque demande rapidement, idéalement dans l’heure.',
          'Vos formulaires posent au moins une question sur le projet et le secteur.',
          'Votre coût par nouveau client, rappels compris, reste sous votre marge par contrat.',
        ],
      },
    ],
    example: {
      h2: 'Exemple chiffré : une entreprise d’isolation d’entretoit',
      intro: 'Exemple hypothétique, pour illustrer le calcul. Une entreprise d’isolation de Lanaudière regarde un mois de publicité Facebook et Instagram : 40 formulaires reçus, 12 visites réellement tenues.',
      rows: [
        ['Dépenses publicitaires', '1 800 $'],
        ['Honoraires (création et gestion)', '600 $'],
        ['Temps commercial : 16 h à 45 $', '720 $'],
        ['Autres frais (outil de rappel, montage vidéo)', '180 $'],
        ['Total du mois', '3 300 $'],
        ['Rendez-vous tenus : 12', '275 $ par rendez-vous'],
        ['Nouveaux clients : 3', '1 100 $ par client'],
      ],
      outcome: [
        'Le coût par formulaire paraît excellent : 45 $ en publicité seulement. Le coût par client, lui, est de 1 100 $. C’est le deuxième chiffre qui décide si le canal est rentable.',
      ],
    },
    after: [
      {
        h2: 'Marge : ce qu’il reste après le coût d’acquisition',
        paragraphs: [
          'Dans cet exemple, supposons un contrat moyen de 4 200 $ et une marge brute de 35 %, soit 1 470 $ par contrat. Après 1 100 $ d’acquisition, il reste 370 $ pour les frais fixes et le profit.',
          'Deux leviers changent le portrait : faire passer 3 contrats à 5 avec les mêmes 12 visites, ou tenir moins de visites inutiles. Dans les deux cas, la solution passe par des projets mieux précisés avant le déplacement, pas par plus de formulaires.',
        ],
      },
      {
        h2: 'Le temps perdu, le coût qu’on oublie',
        paragraphs: [
          'Quarante formulaires, ce sont quarante personnes à joindre, souvent en plusieurs essais, le soir et la fin de semaine. Sur 12 visites tenues, 9 n’ont pas mené à un contrat. Ces heures n’apparaissent sur aucune facture publicitaire, mais elles sortent de votre semaine.',
          'Inscrivez-les dans le calculateur ci-dessous, à votre coût horaire. C’est souvent la ligne qui surprend le plus.',
        ],
      },
      unproFr,
    ],
    faqTitle: 'Questions fréquentes sur Meta Ads en rénovation',
    faq: [
      { q: 'Pourquoi mes formulaires Facebook ne répondent-ils pas quand je rappelle?', a: 'Le formulaire se remplit en deux touches avec les coordonnées du compte; plusieurs personnes l’envoient par curiosité, sans projet arrêté. Ajouter une ou deux questions sur le projet et rappeler rapidement améliore le taux de réponse, au prix de moins de formulaires.' },
      { q: 'Est-ce que Meta Ads fonctionne pour un entrepreneur en rénovation?', a: 'Oui pour faire connaître l’entreprise et montrer des réalisations dans un secteur précis. Le résultat dépend surtout de la rapidité des rappels et de la qualification. Mesurez le coût par rendez-vous tenu et par nouveau client plutôt que le coût par formulaire.' },
      { q: 'Quelle est la différence entre un formulaire et un projet qualifié?', a: 'Un formulaire donne un nom et un téléphone. Un projet qualifié précise le type de travaux, le secteur, l’échéancier, le budget et la personne qui décide. Le second prend plus de temps à obtenir, mais il évite les déplacements inutiles.' },
      { q: 'Quels partenariats rapportent le plus en rénovation?', a: 'Ceux qui voient le besoin naître : fournisseurs de matériaux, métiers complémentaires, inspecteurs en bâtiment et courtiers immobiliers. Une entente simple, des attentes claires et un suivi rapide des clients envoyés suffisent pour commencer.' },
      { q: 'Qu’est-ce qu’UNPRO change par rapport aux formulaires?', a: 'Clara discute avec le propriétaire et précise son projet avant de recommander une entreprise compatible. Les rendez-vous exclusifs sont offerts dans un forfait distinct de l’activation de 350 $ + taxes, avec la quantité et le prix affichés avant le paiement.' },
    ],
  },
  {
    lang: 'en', channel: 'google-ads', path: '/en/alternatives/google-ads', alternate: '/alternatives/google-ads',
    sibling: '/en/alternatives/meta-ads', siblingLabel: 'Read next: an alternative to Meta Ads (Facebook, Instagram)',
    title: 'Google Ads Alternative for Renovation Contractors | UNPRO',
    description: 'Google Ads reaches homeowners who are ready to hire, but you pay for every click. Work out your true cost per appointment and per client before you decide.',
    eyebrow: 'CONTRACTORS · GOOGLE ADVERTISING',
    h1: 'A Google Ads alternative: what each appointment really costs you',
    answerLabel: 'The short answer',
    answer: 'Google Ads earns its keep when a homeowner nearby is searching for a specific service right now. The catch is that you pay for the click whether or not the call turns into a job. The real alternative is to add sources that don’t bill by the click — your local business listing, local SEO, referrals — and to judge every channel by the same two numbers: cost per appointment held and cost per new client.',
    sections: [
      {
        h2: 'What Google Ads does well: local intent',
        paragraphs: [
          'Someone typing “interior painter near me” or “attic insulation Laval” already has a need and usually a deadline. No other paid channel puts you in front of that moment so directly.',
          'The trade-off is built in. You buy clicks, not contracts. Renovation keywords in larger cities are contested by local firms, franchises and lead platforms, so the price of a click follows the competition rather than your margin. And a click can come from a renter browsing, a competitor, or a job two hours away.',
        ],
        bullets: [
          'Strong for: urgent needs, clearly named services, neighbourhoods you actually want to serve.',
          'Weak for: broad keywords, wide service areas, generic landing pages, calls that ring while you’re on a job site.',
        ],
      },
      {
        h2: 'Local SEO and referrals: what keeps working when the budget stops',
        paragraphs: [
          'An ad vanishes the day you pause the budget. A complete business listing, recent reviews, a clear page for each service and city, and photos of real jobs keep bringing people in with no per-click bill. It takes longer to build, and every improvement stays.',
          'Referrals work differently again: the homeowner shows up already believing you’re the right company. The visit is shorter and the quote is questioned less. It’s also how more homeowners now start — by describing their project to an assistant and asking who to call, instead of comparing ten ads.',
        ],
      },
      {
        h2: 'When to keep Google Ads',
        paragraphs: ['Keeping a channel that pays is a good decision. Keep Google Ads running if all of this is true:'],
        bullets: [
          'Your cost per new client, with your time included, leaves a margin you’re happy with.',
          'Calls and forms are answered quickly, even in peak season.',
          'Campaigns target specific services and areas, not “renovation” across the province.',
          'Each month you know how many held appointments and signed jobs came from it.',
        ],
      },
    ],
    example: {
      h2: 'A worked example: an interior painting company',
      intro: 'A hypothetical example to show the math. A painting company on Montreal’s South Shore looks at one month of Google Ads.',
      rows: [
        ['Ad spend', '$3,000'],
        ['Management fees', '$750'],
        ['Sales time: 10 h at $50', '$500'],
        ['Other costs (call tracking, landing page, photos)', '$750'],
        ['Total for the month', '$5,000'],
        ['Appointments held: 10', '$500 per appointment'],
        ['New clients: 4', '$1,250 per client'],
      ],
      outcome: [
        'The ad dashboard shows $3,000 for that month. The real cost is $5,000, and that’s the figure to hold up against the value of a job.',
      ],
    },
    after: [
      {
        h2: 'Margin: what’s left after acquisition',
        paragraphs: [
          'Staying with the example, say the average job is $4,800 at a 40% gross margin, or $1,920 per job. Take off $1,250 to win the client and $670 remains for overhead and profit.',
          'The same channel looks great if that client calls back for the exterior next summer or sends you a neighbour. It loses money if the average job slips to $2,500. Cost per client only means something next to your margin.',
        ],
      },
      {
        h2: 'Wasted time, the cost nobody invoices',
        paragraphs: [
          'Of 10 appointments held, 6 didn’t become jobs. That’s driving, measuring and quoting for nothing — hours taken from paid work or from your evenings. Pricing them at your hourly cost, as the calculator below does, often reshuffles which channel comes out on top.',
          'Cutting that time doesn’t have to mean more requests. It means better-prepared ones: project described, area confirmed, budget and timing known before you get in the truck.',
        ],
      },
      unproEn,
    ],
    faqTitle: 'Google Ads for renovation contractors: common questions',
    faq: [
      { q: 'Should I stop running Google Ads?', a: 'Not if it’s profitable once your time is counted. Work out your cost per new client over a full period, compare it with your margin per job, then decide. Many contractors keep Google Ads for a few specific services and build other sources alongside it.' },
      { q: 'What’s the difference between Google Ads and local SEO?', a: 'Google Ads places a pay-per-click ad above the results. Local SEO improves what shows up without a per-click charge: your business listing, your reviews and your service pages by city. Ads act fast and stop with the budget; local SEO builds slowly and lasts.' },
      { q: 'How do I calculate my cost per appointment?', a: 'For one period, add your ad spend, your fees, your sales hours multiplied by your hourly cost, and any other costs. Divide that total by the appointments you actually held. Divide it by your new clients to get your acquisition cost per client.' },
      { q: 'What is an exclusive appointment at UNPRO?', a: 'An appointment given to one company only, after Clara has clarified the project with the homeowner. Appointments are part of a plan separate from the $350 + tax activation; the quantity and the price are shown before you pay.' },
      { q: 'Does UNPRO replace Google Ads?', a: 'UNPRO adds to your sources of clients. You can keep your campaigns, measure every channel the same way and put your budget where the cost per client is best.' },
    ],
  },
  {
    lang: 'en', channel: 'meta-ads', path: '/en/alternatives/meta-ads', alternate: '/alternatives/meta-ads',
    sibling: '/en/alternatives/google-ads', siblingLabel: 'Read next: an alternative to Google Ads',
    title: 'Meta Ads Alternative for Contractors (Facebook, Instagram) | UNPRO',
    description: 'Facebook and Instagram lead forms bring volume, not always real projects. Work out your cost per appointment held and per new client as a renovation contractor.',
    eyebrow: 'CONTRACTORS · FACEBOOK AND INSTAGRAM ADVERTISING',
    h1: 'A Meta Ads alternative: plenty of forms, but how many real projects?',
    answerLabel: 'The short answer',
    answer: 'Facebook and Instagram are very good at putting your work in front of people who weren’t looking for anything. A form filled in two taps arrives fast, but the project behind it is often vague. The alternative comes down to two habits: qualify the project before you drive out, and build partnerships that send you homeowners who have already decided. Either way, count your cost per appointment held, not per form received.',
    sections: [
      {
        h2: 'What Facebook and Instagram do well: showing your work',
        paragraphs: [
          'A basement before-and-after, a clip of insulation being blown into an attic, a kitchen repainted in two days: those stop the scroll. Meta lets you show them to homeowners in a chosen area even when they haven’t searched for a thing.',
          'That’s the real difference from search: you create the appetite instead of answering a request. For getting a company known, promoting a seasonal offer or staying visible in a neighbourhood, it works.',
        ],
      },
      {
        h2: 'Instant forms: volume before intent',
        paragraphs: [
          'Meta’s lead forms nearly fill themselves in: name, phone and email come from the person’s account. Two taps and the request is sent. That’s what pushes the cost per form down, and it’s also what makes that number misleading.',
          'Some of those people don’t remember submitting anything, have no budget in mind, or are thinking about a project “someday.” Every form still needs a call, sometimes three. The real cost sits there — in the callbacks, the cancelled visits and the appointments that go nowhere.',
        ],
        bullets: [
          'Strong for: local awareness, visual projects, seasonal offers, retargeting past visitors.',
          'Weak for: forms with no qualifying question, wide service areas, callbacks made the next day.',
        ],
      },
      {
        h2: 'Qualification and partnerships: the other route',
        paragraphs: [
          'Qualifying means asking the right questions before the drive: what’s the project, where, by when, on what budget, and who decides. A few questions are enough to screen out a good share of pointless visits — and to arrive better prepared for the rest.',
          'Partnerships do the rest. A materials supplier, a contractor in a complementary trade, a home inspector or a real estate broker meets homeowners at the exact moment the need appears. A client sent by someone they trust comes with a real project and clear expectations.',
        ],
      },
      {
        h2: 'When to keep Meta Ads',
        paragraphs: ['Meta deserves a place in your budget if all of this is true:'],
        bullets: [
          'Your work shows well in photos or video and you have real jobs to feature.',
          'Someone calls every request back quickly, ideally within the hour.',
          'Your forms ask at least one question about the project and the area.',
          'Your cost per new client, callbacks included, stays below your margin per job.',
        ],
      },
    ],
    example: {
      h2: 'A worked example: an attic insulation company',
      intro: 'A hypothetical example to show the math. An insulation company north of Montreal looks at one month of Facebook and Instagram ads: 40 forms received, 12 visits actually held.',
      rows: [
        ['Ad spend', '$1,800'],
        ['Fees (creative and management)', '$600'],
        ['Sales time: 16 h at $45', '$720'],
        ['Other costs (callback tool, video editing)', '$180'],
        ['Total for the month', '$3,300'],
        ['Appointments held: 12', '$275 per appointment'],
        ['New clients: 3', '$1,100 per client'],
      ],
      outcome: [
        'Cost per form looks excellent: $45 in ad spend alone. Cost per client is $1,100. The second number is the one that tells you whether the channel pays.',
      ],
    },
    after: [
      {
        h2: 'Margin: what’s left after acquisition',
        paragraphs: [
          'In this example, say the average job is $4,200 at a 35% gross margin, or $1,470 per job. After $1,100 in acquisition, $370 remains for overhead and profit.',
          'Two levers change the picture: turning 3 jobs into 5 from the same 12 visits, or holding fewer pointless visits. Both come from projects that are better defined before the drive, not from more forms.',
        ],
      },
      {
        h2: 'Wasted time, the cost nobody invoices',
        paragraphs: [
          'Forty forms means forty people to reach, often over several tries, on evenings and weekends. Of 12 visits held, 9 didn’t become jobs. Those hours never show up on an ad invoice, but they come out of your week.',
          'Enter them in the calculator below at your hourly cost. It’s often the line that surprises people most.',
        ],
      },
      unproEn,
    ],
    faqTitle: 'Meta Ads for renovation contractors: common questions',
    faq: [
      { q: 'Why don’t my Facebook leads answer when I call back?', a: 'The form takes two taps and uses the contact details on the account, so many people send it out of curiosity with no firm project. Adding one or two questions about the project and calling back quickly improves the answer rate, at the price of fewer forms.' },
      { q: 'Do Meta Ads work for renovation contractors?', a: 'Yes, for getting known and showing finished work in a specific area. Results depend mostly on callback speed and qualification. Measure cost per appointment held and per new client rather than cost per form.' },
      { q: 'What’s the difference between a form and a qualified project?', a: 'A form gives you a name and a phone number. A qualified project tells you the type of work, the area, the timing, the budget and who decides. It takes longer to get, and it saves the wasted trips.' },
      { q: 'Which partnerships pay off most in renovation?', a: 'The ones that see the need appear: materials suppliers, complementary trades, home inspectors and real estate brokers. A simple agreement, clear expectations and fast follow-up on every client sent are enough to start.' },
      { q: 'What does UNPRO change compared with lead forms?', a: 'Clara talks with the homeowner and clarifies the project before recommending a compatible company. Exclusive appointments are offered in a plan separate from the $350 + tax activation, with the quantity and the price shown before you pay.' },
    ],
  },
];

export const AD_ALTERNATIVE_PATHS = AD_ALTERNATIVES.map(page => page.path);
export const findAdAlternative = (pathname: string) => AD_ALTERNATIVES.find(page => page.path === pathname.replace(/\/+$/, ''));
