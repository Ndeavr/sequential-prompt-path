/**
 * Editorial content for the ten contractor "alternatives" guides.
 * French (Quebec) and English (Canada) are written separately. Examples are
 * hypothetical and labelled as such; no result is promised.
 */
import type { CalcChannel, CalcLang } from '../features/adAlternatives/costCalculator';

export interface AdAlternativeSection { h2: string; paragraphs: string[]; bullets?: string[] }
export interface AdAlternativePage {
  lang: CalcLang; channel: CalcChannel; path: string; alternate: string; navLabel: string;
  /** Visible action at the top of the guide: opens Clara with this draft, never sent automatically. */
  cta?: { label: string; hint: string; draft: string };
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
    navLabel: 'Alternative à Google Ads',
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
    navLabel: 'Alternative à Meta Ads (Facebook, Instagram)',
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
    navLabel: 'Google Ads alternative',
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
    navLabel: 'Meta Ads alternative (Facebook, Instagram)',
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
  {
    lang: 'fr', channel: 'agency', path: '/alternatives/agence-marketing', alternate: '/en/alternatives/marketing-agency',
    navLabel: 'Trouver des clients sans agence marketing',
    title: 'Trouver des clients en rénovation sans agence marketing | UNPRO',
    description: 'Honoraires, budget publicitaire, attribution : voyez ce qu’une agence vous coûte par rendez-vous tenu et par client, et quand la garder.',
    eyebrow: 'ENTREPRENEURS · AGENCE MARKETING',
    h1: 'Comment trouver des clients en rénovation sans agence marketing?',
    answerLabel: 'La réponse courte',
    answer: 'Un entrepreneur en rénovation peut trouver des clients sans agence : une fiche d’entreprise à jour, des avis récents, d’anciens clients relancés et deux ou trois partenaires fiables amènent des projets sans mensualité. Une agence vaut son prix quand elle vous apporte des contrats que vous n’auriez pas eus autrement. Pour le savoir, additionnez ses honoraires, le budget publicitaire et votre temps, puis divisez par vos rendez-vous tenus et par vos nouveaux clients.',
    cta: {
      label: 'Je cherche des clients maintenant',
      hint: 'Clara prépare votre message; vous le relisez avant de l’envoyer. Aucune inscription pour lire ou calculer.',
      draft: 'Je suis entrepreneur en rénovation et je cherche de nouveaux clients maintenant, sans dépendre d’une agence marketing. Comment UNPRO peut m’aider?',
    },
    sections: [
      {
        h2: 'Ce que vous payez vraiment à une agence',
        paragraphs: [
          'La facture d’une agence a souvent trois étages : des honoraires mensuels, des frais de démarrage et un budget publicitaire, tantôt compris dans la facture, tantôt payé directement aux plateformes. Tant que ces montants ne sont pas additionnés pour une même période, impossible de dire ce qu’un client vous coûte.',
          'Avant de signer ou de renouveler, quatre questions clarifient presque tout.',
        ],
        bullets: [
          'Le budget publicitaire est-il compris dans la facture ou payé à part?',
          'À qui appartiennent les comptes publicitaires, le site et le numéro de suivi d’appels si vous partez?',
          'Quelle est la durée de l’engagement, et quel préavis faut-il donner?',
          'Le rapport mensuel compte-t-il des rendez-vous tenus et des contrats, ou des clics et des formulaires?',
        ],
      },
      {
        h2: 'Attribution : à qui revient vraiment ce client?',
        paragraphs: [
          'Un propriétaire voit votre camion chez son voisin, tape le nom de votre entreprise, clique sur l’annonce qui apparaît en premier et remplit le formulaire. Dans le rapport, ce client vient de la campagne. Dans les faits, il vous connaissait déjà.',
          'Deux habitudes règlent la question. Demandez à l’agence de séparer les recherches sur le nom de votre entreprise des autres recherches. Et demandez vous-même à chaque nouveau client comment il vous a connu, puis notez sa réponse. Après trois mois, vous savez quels contrats l’agence a réellement ajoutés.',
        ],
      },
      {
        h2: 'Six façons de trouver des clients sans agence',
        paragraphs: ['Aucune ne demande de compétence technique. Elles demandent de la régularité, une heure ou deux par semaine.'],
        bullets: [
          'Complétez votre fiche d’entreprise : services, secteurs desservis, heures, photos de vrais chantiers.',
          'Demandez un avis à la fin de chaque chantier, pendant que le client est content, et répondez à tous les avis.',
          'Relancez vos anciens clients une fois par année : entretien, autre pièce, voisin qui a un projet.',
          'Bâtissez deux ou trois partenariats : fournisseur de matériaux, métier complémentaire, inspecteur en bâtiment, courtier immobilier.',
          'Rendez vos chantiers visibles : pancarte, lettrage du camion, carte laissée aux voisins immédiats.',
          'Sur votre site, une page claire par service et par ville vaut mieux qu’une page « Services » qui dit tout.',
        ],
      },
      {
        h2: 'Quand garder votre agence',
        paragraphs: ['Une agence qui livre mérite d’être gardée. Conservez la vôtre si ces conditions sont réunies :'],
        bullets: [
          'Votre coût par nouveau client, honoraires et temps compris, laisse la marge que vous visez.',
          'Elle vous apporte des clients qui ne vous connaissaient pas, et le rapport le montre.',
          'Vous êtes propriétaire de vos comptes, de votre site et de vos données.',
          'Vous n’avez ni le temps ni le goût de vous occuper de la publicité, et ce temps vaut plus sur vos chantiers.',
        ],
      },
    ],
    example: {
      h2: 'Exemple chiffré : une entreprise de toiture',
      intro: 'Exemple hypothétique, pour illustrer le calcul. Une entreprise de toiture des Laurentides regarde un trimestre avec son agence.',
      rows: [
        ['Budget publicitaire géré par l’agence', '4 500 $'],
        ['Honoraires de l’agence : 3 mois à 1 200 $', '3 600 $'],
        ['Temps commercial : 30 h à 60 $', '1 800 $'],
        ['Autres frais (site, photos de chantiers)', '600 $'],
        ['Total du trimestre', '10 500 $'],
        ['Rendez-vous tenus : 21', '500 $ par rendez-vous'],
        ['Nouveaux clients : 6', '1 750 $ par client'],
      ],
      outcome: [
        'En posant la question à chacun, l’entrepreneur apprend que 2 des 6 clients étaient d’anciens clients passés par le formulaire du site. Les contrats réellement ajoutés par l’agence sont au nombre de 4, soit 2 625 $ par client.',
      ],
    },
    after: [
      {
        h2: 'Marge : ce qu’il reste après le coût d’acquisition',
        paragraphs: [
          'Dans cet exemple, supposons un contrat moyen de 12 000 $ et une marge brute de 30 %, soit 3 600 $ par contrat. À 1 750 $ par client, il reste 1 850 $. À 2 625 $, il reste 975 $.',
          'Les deux résultats peuvent justifier de garder l’agence. Ils ne justifient pas le même budget, et c’est précisément ce que ce calcul permet de négocier.',
        ],
      },
      {
        h2: 'Le temps qu’une agence ne fait pas à votre place',
        paragraphs: [
          'L’agence amène la demande. Les rappels, les visites, les mesures et les soumissions restent à vous. Sur 21 rendez-vous tenus, 15 n’ont pas mené à un contrat : ce sont des soumissions pour rien et des déplacements inutiles.',
          'Ajoutez les rencontres de suivi et les approbations de textes et d’annonces. Inscrites à votre coût horaire dans le calculateur ci-dessous, ces heures pèsent souvent autant que les honoraires.',
        ],
      },
      unproFr,
    ],
    faqTitle: 'Questions fréquentes sur les agences marketing en rénovation',
    faq: [
      { q: 'Combien coûte une agence marketing pour un entrepreneur en rénovation?', a: 'Les formules varient beaucoup : honoraires fixes, pourcentage du budget publicitaire, frais de démarrage. Le montant qui compte est le total d’une période — honoraires, publicité, votre temps et les autres frais — divisé par vos nouveaux clients. Demandez une soumission écrite qui sépare chaque poste.' },
      { q: 'Puis-je trouver des clients sans agence?', a: 'Oui. Une fiche d’entreprise complète, des avis demandés à chaque chantier, la relance des anciens clients et quelques partenariats amènent des projets sans mensualité. C’est plus lent qu’une campagne payante, et chaque effort reste acquis.' },
      { q: 'Comment savoir si mon agence est rentable?', a: 'Calculez votre coût par nouveau client sur un trimestre complet et comparez-le à votre marge par contrat. Retirez les clients qui vous connaissaient déjà pour voir ce que l’agence a réellement ajouté.' },
      { q: 'Que dois-je récupérer si je quitte mon agence?', a: 'Les accès à vos comptes publicitaires, à votre fiche d’entreprise, à votre site et à votre nom de domaine, ainsi que vos numéros de téléphone et l’historique des demandes. Faites-le préciser par écrit dans l’entente dès le départ.' },
      { q: 'UNPRO remplace-t-il une agence marketing?', a: 'UNPRO s’ajoute à vos sources de clients. Clara précise le projet avec le propriétaire et recommande l’entreprise la plus compatible. L’activation coûte 350 $ + taxes, une seule fois, sans rendez-vous inclus par défaut; les rendez-vous exclusifs font l’objet d’un forfait distinct sur devis.' },
    ],
  },
  {
    lang: 'fr', channel: 'lead-buying', path: '/alternatives/achat-de-leads', alternate: '/en/alternatives/buying-leads',
    navLabel: 'Trouver des contrats sans acheter de leads',
    title: 'Trouver des contrats en rénovation sans acheter de leads | UNPRO',
    description: 'Leads partagés ou exclusifs, contacts injoignables : calculez votre coût par visite tenue et par client, et voyez où trouver des contrats au Québec.',
    eyebrow: 'ENTREPRENEURS · ACHAT DE LEADS',
    h1: 'Comment trouver des contrats en rénovation sans acheter de leads?',
    answerLabel: 'La réponse courte',
    answer: 'Les contrats les plus rentables viennent rarement d’une liste achetée : ils viennent de vos anciens clients, de leurs voisins, de partenaires qui voient le besoin naître et de propriétaires qui vous trouvent par votre fiche d’entreprise. Acheter des leads peut dépanner pour remplir un calendrier, à condition de compter le vrai prix : pas le coût par lead, mais le coût par visite tenue et par client signé, contacts injoignables et temps de rappel compris.',
    cta: {
      label: 'Je cherche des contrats maintenant',
      hint: 'Clara prépare votre message; vous le relisez avant de l’envoyer. Aucune inscription pour lire ou calculer.',
      draft: 'Je suis entrepreneur en rénovation et je cherche des contrats maintenant, sans acheter de leads partagés. Comment UNPRO peut m’aider?',
    },
    sections: [
      {
        h2: 'Où trouver des contrats en rénovation au Québec',
        paragraphs: ['Avant de payer pour une liste, faites le tour des sources qui vous appartiennent déjà. Elles demandent du suivi, pas un budget.'],
        bullets: [
          'Vos anciens clients : un appel ou un message par année pour l’entretien, la prochaine pièce ou une recommandation.',
          'Le voisinage de vos chantiers : pancarte, camion lettré, carte laissée aux maisons voisines.',
          'Votre fiche d’entreprise et vos avis : c’est là que regarde un propriétaire avant d’appeler, avec votre numéro de licence RBQ bien en vue.',
          'Les partenaires : fournisseurs de matériaux, métiers complémentaires, inspecteurs en bâtiment, courtiers immobiliers, gestionnaires d’immeubles.',
          'Les donneurs d’ouvrage : entrepreneurs généraux, syndicats de copropriété, assureurs après sinistre, selon votre métier.',
          'Les assistants et les plateformes de recommandation, où le propriétaire décrit son projet avant qu’on lui propose une entreprise.',
        ],
      },
      {
        h2: 'Leads partagés ou exclusifs : ce que vous achetez',
        paragraphs: [
          'Un lead partagé est vendu à plusieurs entreprises en même temps. Le propriétaire reçoit plusieurs appels dans l’heure; le premier qui le joint a l’avantage, et la conversation tourne vite autour du prix. Vous payez le contact, que vous lui parliez ou non.',
          'Un lead exclusif n’est remis qu’à vous. Il coûte plus cher à l’unité et reste un contact : un nom, un téléphone, parfois quelques mots sur le projet. Rien ne dit que le budget, l’échéancier ou le secteur vous conviennent.',
        ],
        bullets: [
          'À demander avant d’acheter : à combien d’entreprises ce contact est-il envoyé?',
          'Quelles questions le propriétaire a-t-il remplies, et quand?',
          'Dans quels cas un contact invalide est-il crédité, et dans quel délai faut-il le signaler?',
        ],
      },
      {
        h2: 'Contacts injoignables : le coût caché d’une liste',
        paragraphs: [
          'Numéro erroné, boîte vocale pleine, personne qui a déjà choisi quelqu’un d’autre ou qui « regardait seulement les prix » : une part des leads achetés ne mène à aucune conversation. Chacun a pourtant demandé deux ou trois essais.',
          'Trois gestes limitent les dégâts : rappeler dans les minutes qui suivent, noter chaque essai, et demander le crédit prévu pour les contacts invalides. Surtout, suivez deux chiffres chaque mois : combien de leads sont devenus des visites tenues, et combien de visites sont devenues des contrats.',
        ],
      },
      {
        h2: 'Quand l’achat de leads reste utile',
        paragraphs: ['Acheter des leads garde sa place dans certaines situations :'],
        bullets: [
          'Vous lancez l’entreprise ou un nouveau service et votre calendrier est vide.',
          'Quelqu’un chez vous rappelle chaque contact en quelques minutes.',
          'Votre coût par client signé, temps de rappel compris, reste sous votre marge par contrat.',
          'Vous vous en servez comme appoint pendant que vous bâtissez vos propres sources.',
        ],
      },
    ],
    example: {
      h2: 'Exemple chiffré : une entreprise de rénovation de salles de bain',
      intro: 'Exemple hypothétique, pour illustrer le calcul. Une entreprise de la Montérégie achète 30 leads dans le mois. Douze contacts restent injoignables, 9 visites ont lieu.',
      rows: [
        ['Achat de leads : 30 à 45 $', '1 350 $'],
        ['Abonnement à la plateforme', '150 $'],
        ['Temps commercial : 20 h à 55 $', '1 100 $'],
        ['Autres frais (déplacements)', '100 $'],
        ['Total du mois', '2 700 $'],
        ['Rendez-vous tenus : 9', '300 $ par rendez-vous'],
        ['Nouveaux clients : 2', '1 350 $ par client'],
      ],
      outcome: [
        'Sur la facture, un lead coûte 45 $. Une fois tout compté, une visite tenue revient à 300 $ et un client signé à 1 350 $, soit trente fois le prix affiché.',
      ],
    },
    after: [
      {
        h2: 'Marge : ce qu’il reste après le coût d’acquisition',
        paragraphs: [
          'Dans cet exemple, supposons un contrat moyen de 14 000 $ et une marge brute de 25 %, soit 3 500 $ par contrat. Après 1 350 $ d’acquisition, il reste 2 150 $.',
          'Le calcul tient à peu de chose : un mois avec un seul contrat signé fait passer le coût par client à 2 700 $, et il ne reste que 800 $. Avec des leads, c’est le taux de transformation qui décide, pas le prix à l’unité.',
        ],
      },
      {
        h2: 'Le temps perdu à courir après des contacts',
        paragraphs: [
          'Trente leads, ce sont trente personnes à joindre, en plusieurs essais, souvent le soir. Sur 9 visites tenues, 7 n’ont pas mené à un contrat. Ces heures sortent de vos chantiers ou de vos fins de semaine.',
          'Inscrivez-les dans le calculateur ci-dessous à votre coût horaire. Si la ligne du temps dépasse celle des leads, le problème est la qualité des contacts, pas leur prix.',
        ],
      },
      unproFr,
    ],
    faqTitle: 'Questions fréquentes sur l’achat de leads en rénovation',
    faq: [
      { q: 'Où trouver des contrats en rénovation au Québec?', a: 'Commencez par ce qui vous appartient : anciens clients, voisinage de vos chantiers, fiche d’entreprise et avis, partenaires comme les fournisseurs, les inspecteurs et les courtiers. Ajoutez ensuite les sources payantes en mesurant chacune avec le même calcul.' },
      { q: 'Quelle est la différence entre un lead partagé et un lead exclusif?', a: 'Un lead partagé est vendu à plusieurs entreprises à la fois; un lead exclusif n’est remis qu’à une seule. Dans les deux cas, il s’agit d’un contact à rappeler, pas d’un rendez-vous ni d’un projet validé.' },
      { q: 'Que faire quand un lead ne répond pas?', a: 'Essayez à des moments différents de la journée, laissez un message court avec votre nom et le projet, puis notez vos essais. Si le numéro est invalide, demandez le crédit prévu par la plateforme dans le délai indiqué.' },
      { q: 'Comment calculer mon coût par visite tenue?', a: 'Pour une même période, additionnez l’achat de leads, les abonnements, vos heures de rappel et de visite multipliées par votre coût horaire, et vos autres frais. Divisez par le nombre de visites qui ont réellement eu lieu, puis par le nombre de contrats signés.' },
      { q: 'UNPRO vend-il des leads?', a: 'Non. Clara discute avec le propriétaire, précise son projet et recommande l’entreprise la plus compatible. Un rendez-vous exclusif est réservé à une seule entreprise. Ces rendez-vous relèvent d’un forfait distinct de l’activation de 350 $ + taxes; la quantité et le prix sont affichés avant le paiement.' },
    ],
  },
  {
    lang: 'fr', channel: 'sales-rep', path: '/alternatives/representant-commercial', alternate: '/en/alternatives/sales-rep',
    navLabel: 'Prise de rendez-vous sans embaucher de représentant',
    title: 'Prise de rendez-vous pour entrepreneurs sans représentant | UNPRO',
    description: 'Déléguer la prospection sans embaucher : comparez un représentant, un service de prise de rendez-vous et vos propres heures, par rendez-vous et par client.',
    eyebrow: 'ENTREPRENEURS · PROSPECTION ET RENDEZ-VOUS',
    h1: 'Prise de rendez-vous pour entrepreneurs : déléguer la prospection sans embaucher',
    answerLabel: 'La réponse courte',
    answer: 'Vous pouvez déléguer la prospection sans ajouter un salaire. La prospection se découpe en trois tâches : trouver le propriétaire, préciser son projet, puis conclure la vente. Les deux premières se confient à un service ou à un assistant; la troisième, la visite et la soumission, reste entre vos mains tant que votre volume ne justifie pas un vendeur. Pour comparer les options, ramenez tout au coût par rendez-vous tenu et par nouveau client.',
    cta: {
      label: 'Je veux des rendez-vous qualifiés maintenant',
      hint: 'Clara prépare votre message; vous le relisez avant de l’envoyer. Aucune inscription pour lire ou calculer.',
      draft: 'Je suis entrepreneur en rénovation et je veux des rendez-vous qualifiés maintenant, sans embaucher de représentant. Comment UNPRO peut m’aider?',
    },
    sections: [
      {
        h2: 'Ce que coûte vraiment un représentant',
        paragraphs: [
          'Le salaire et les commissions ne sont que la première ligne. S’ajoutent les charges d’employeur, les vacances, le véhicule ou l’allocation de déplacement, le cellulaire et les outils. Puis votre propre temps : recruter, former, accompagner les premières visites, revoir les soumissions.',
          'Un représentant coûte aussi les mois creux. La paie sort en février comme en juin, que le téléphone sonne ou non. C’est une dépense fixe à placer devant un revenu qui, en rénovation, suit les saisons.',
        ],
      },
      {
        h2: 'Prise de rendez-vous : trois façons de déléguer',
        paragraphs: ['Entre tout faire vous-même et embaucher, il y a un entre-deux. Chaque formule délègue une partie différente du travail.'],
        bullets: [
          'Un service de prise de rendez-vous appelle ou relance des contacts pour vous. Demandez d’où viennent ces contacts et comment un rendez-vous non tenu est traité.',
          'Une personne à l’interne, à temps partiel, répond aux demandes et confirme les visites. Utile si les appels manqués sont votre principal problème.',
          'Un assistant qui discute avec le propriétaire et précise le projet, le secteur, le budget et l’échéancier avant de proposer une visite.',
        ],
      },
      {
        h2: 'Déléguer la prospection sans perdre la vente',
        paragraphs: [
          'Ce qui se délègue mal, c’est la confiance. Le propriétaire veut rencontrer la personne qui répondra de ses travaux. Ce qui se délègue bien, c’est tout ce qui précède : répondre vite, poser les bonnes questions, écarter les projets hors secteur ou hors budget, fixer l’heure.',
          'Avant de confier la prospection à qui que ce soit, écrivez vos critères : services offerts, villes desservies, valeur minimale d’un projet, délais possibles. Sans cette liste, vous recevrez des rendez-vous, pas les mandats que vous voulez. Notez aussi que le porte-à-porte et la sollicitation téléphonique sont encadrés au Québec et au Canada (permis de commerçant itinérant, liste nationale de numéros exclus) : vérifiez vos obligations avant de lancer une campagne.',
        ],
      },
      {
        h2: 'Quand un vendeur reste essentiel',
        paragraphs: ['Embaucher un représentant est la bonne décision dans plusieurs cas :'],
        bullets: [
          'Vos projets ont une forte valeur et demandent plusieurs rencontres avant la signature.',
          'Vous recevez plus de demandes sérieuses que vous ne pouvez en visiter.',
          'Vous vendez en salle d’exposition ou à une clientèle commerciale qui attend un interlocuteur attitré.',
          'Votre temps rapporte plus sur la gestion des chantiers que sur la route, et votre coût par client le confirme.',
        ],
      },
    ],
    example: {
      h2: 'Exemple chiffré : une entreprise de portes et fenêtres',
      intro: 'Exemple hypothétique, pour illustrer le calcul. Une entreprise de portes et fenêtres de la région de Québec regarde un mois avec un représentant à temps plein.',
      rows: [
        ['Salaire et commissions du représentant', '5 200 $'],
        ['Charges, véhicule et cellulaire', '1 100 $'],
        ['Vos heures d’encadrement : 12 h à 75 $', '900 $'],
        ['Autres frais (logiciel de suivi, formation)', '300 $'],
        ['Total du mois', '7 500 $'],
        ['Rendez-vous tenus : 25', '300 $ par rendez-vous'],
        ['Nouveaux clients : 6', '1 250 $ par client'],
      ],
      outcome: [
        'Le même représentant, un mois creux, signe 3 contrats au lieu de 6. Le total reste 7 500 $; le coût par client passe à 2 500 $.',
      ],
    },
    after: [
      {
        h2: 'Marge : ce qu’il reste après le coût d’acquisition',
        paragraphs: [
          'Dans cet exemple, supposons un contrat moyen de 9 000 $ et une marge brute de 30 %, soit 2 700 $ par contrat. À 1 250 $ par client, il reste 1 450 $. À 2 500 $, il reste 200 $.',
          'Un représentant est rentable quand son agenda est plein de bons rendez-vous. La vraie question n’est donc pas « vendeur ou pas », mais « qui remplit son agenda, et à quel coût ».',
        ],
      },
      {
        h2: 'Le temps du vendeur, votre ressource la plus chère',
        paragraphs: [
          'Sur 25 rendez-vous tenus, 19 n’ont pas mené à un contrat. Si une partie de ces visites étaient hors budget ou hors secteur, ce sont des heures payées pour rien, par vous.',
          'Dans le calculateur ci-dessous, inscrivez seulement vos propres heures à la ligne du temps : celles du représentant sont déjà dans son salaire. Vous évitez ainsi de compter deux fois la même heure.',
        ],
      },
      unproFr,
    ],
    faqTitle: 'Questions fréquentes sur la prise de rendez-vous et les représentants',
    faq: [
      { q: 'Comment obtenir des rendez-vous sans embaucher de représentant?', a: 'Déléguez la première partie du travail : la réponse rapide et la qualification du projet. Un service de prise de rendez-vous, une personne à temps partiel ou un assistant comme Clara peuvent s’en charger pendant que vous gardez la visite et la soumission.' },
      { q: 'Combien coûte un représentant commercial en rénovation?', a: 'Additionnez le salaire, les commissions, les charges d’employeur, le véhicule, le cellulaire, les outils et vos heures d’encadrement. Divisez ce total mensuel par les rendez-vous tenus et par les nouveaux clients pour le comparer à vos autres sources.' },
      { q: 'Qu’est-ce qu’un rendez-vous qualifié?', a: 'Un rendez-vous où le type de travaux, le secteur, l’échéancier, le budget et la personne qui décide sont connus avant que vous preniez la route. C’est ce qui sépare une visite utile d’une soumission pour rien.' },
      { q: 'Quand vaut-il mieux embaucher un vendeur?', a: 'Quand les demandes sérieuses dépassent votre capacité à les visiter, quand vos projets demandent plusieurs rencontres, ou quand votre temps vaut plus sur les chantiers. Vérifiez que votre coût par client reste sous votre marge, même pendant un mois creux.' },
      { q: 'Que fait Clara pour un entrepreneur?', a: 'Clara discute avec le propriétaire, précise son projet et recommande l’entreprise la plus compatible. L’activation de votre profil coûte 350 $ + taxes, une seule fois, sans rendez-vous inclus par défaut. Les rendez-vous exclusifs relèvent d’un forfait distinct, sur devis, avec la quantité et le prix affichés avant le paiement.' },
    ],
  },
  {
    lang: 'en', channel: 'agency', path: '/en/alternatives/marketing-agency', alternate: '/alternatives/agence-marketing',
    navLabel: 'Get clients without a marketing agency',
    title: 'Get Renovation Clients Without a Marketing Agency | UNPRO',
    description: 'Retainer, ad budget, attribution: see what an agency costs you per appointment held and per new client, and when it makes sense to keep it.',
    eyebrow: 'CONTRACTORS · MARKETING AGENCY',
    h1: 'How to get renovation clients without a marketing agency',
    answerLabel: 'The short answer',
    answer: 'A renovation contractor can win clients without an agency: an up-to-date business listing, recent reviews, past clients you stay in touch with and two or three dependable partners bring in projects with no monthly retainer. An agency earns its fee when it brings you jobs you wouldn’t have had otherwise. To find out, add up its fees, the ad budget and your own time, then divide by the appointments you held and by your new clients.',
    cta: {
      label: 'I need clients now',
      hint: 'Clara drafts your message; you read it before sending. No sign-up needed to read or calculate.',
      draft: 'I’m a renovation contractor and I’m looking for new clients now, without relying on a marketing agency. How can UNPRO help?',
    },
    sections: [
      {
        h2: 'What you really pay an agency',
        paragraphs: [
          'An agency bill usually has three layers: a monthly retainer, a setup fee and an ad budget that is sometimes on the invoice and sometimes paid straight to the platforms. Until those are added up for the same period, there’s no way to say what a client costs you.',
          'Before you sign or renew, four questions clear up most of it.',
        ],
        bullets: [
          'Is the ad budget included in the invoice or paid separately?',
          'Who owns the ad accounts, the website and the call-tracking number if you leave?',
          'How long is the commitment, and how much notice do you have to give?',
          'Does the monthly report count appointments held and signed jobs, or clicks and forms?',
        ],
      },
      {
        h2: 'Attribution: whose client is it, really?',
        paragraphs: [
          'A homeowner sees your truck next door, types your company name, clicks the ad that shows up first and fills in the form. In the report, that client came from the campaign. In real life, they already knew you.',
          'Two habits settle it. Ask the agency to separate searches for your company name from everything else. And ask every new client yourself how they heard about you, then write it down. After three months you know which jobs the agency actually added.',
        ],
      },
      {
        h2: 'Six ways to find clients without an agency',
        paragraphs: ['None of them takes technical skill. They take consistency — an hour or two a week.'],
        bullets: [
          'Fill in your business listing: services, areas served, hours, photos of real jobs.',
          'Ask for a review at the end of every job, while the client is happy, and reply to every review.',
          'Check in with past clients once a year: maintenance, the next room, a neighbour with a project.',
          'Build two or three partnerships: a materials supplier, a complementary trade, a home inspector, a real estate broker.',
          'Make your job sites visible: a yard sign, truck lettering, a card left with the immediate neighbours.',
          'On your website, one clear page per service and per city beats a single “Services” page that says everything.',
        ],
      },
      {
        h2: 'When to keep your agency',
        paragraphs: ['An agency that delivers is worth keeping. Stay with yours if all of this is true:'],
        bullets: [
          'Your cost per new client, fees and time included, leaves the margin you’re aiming for.',
          'It brings you clients who didn’t already know you, and the report shows it.',
          'You own your accounts, your website and your data.',
          'You have neither the time nor the interest to run ads, and that time is worth more on your job sites.',
        ],
      },
    ],
    example: {
      h2: 'A worked example: a roofing company',
      intro: 'A hypothetical example to show the math. A roofing company in the Laurentians looks at one quarter with its agency.',
      rows: [
        ['Ad budget managed by the agency', '$4,500'],
        ['Agency fees: 3 months at $1,200', '$3,600'],
        ['Sales time: 30 h at $60', '$1,800'],
        ['Other costs (website, job photos)', '$600'],
        ['Total for the quarter', '$10,500'],
        ['Appointments held: 21', '$500 per appointment'],
        ['New clients: 6', '$1,750 per client'],
      ],
      outcome: [
        'By asking each one, the owner learns that 2 of the 6 were past clients who came back through the website form. The agency actually added 4 jobs, which works out to $2,625 per client.',
      ],
    },
    after: [
      {
        h2: 'Margin: what’s left after acquisition',
        paragraphs: [
          'In this example, say the average job is $12,000 at a 30% gross margin, or $3,600 per job. At $1,750 per client, $1,850 is left. At $2,625, it’s $975.',
          'Either result can justify keeping the agency. They don’t justify the same budget — and that is exactly what this math lets you negotiate.',
        ],
      },
      {
        h2: 'The time an agency doesn’t take off your plate',
        paragraphs: [
          'The agency brings the request. The callbacks, visits, measurements and quotes are still yours. Of 21 appointments held, 15 didn’t become jobs: quotes that went nowhere and drives you didn’t need to make.',
          'Add the check-in meetings and the ad and copy approvals. Entered at your hourly cost in the calculator below, those hours often weigh as much as the fees.',
        ],
      },
      unproEn,
    ],
    faqTitle: 'Marketing agencies for renovation contractors: common questions',
    faq: [
      { q: 'How much does a marketing agency cost a renovation contractor?', a: 'Pricing models vary widely: flat retainers, a percentage of ad spend, setup fees. The figure that matters is the total for one period — fees, advertising, your time and other costs — divided by your new clients. Ask for a written quote that separates each item.' },
      { q: 'Can I find clients without an agency?', a: 'Yes. A complete business listing, a review request after every job, regular contact with past clients and a few partnerships bring in projects with no retainer. It’s slower than a paid campaign, and everything you build stays yours.' },
      { q: 'How do I know if my agency is paying off?', a: 'Work out your cost per new client over a full quarter and compare it with your margin per job. Take out the clients who already knew you to see what the agency truly added.' },
      { q: 'What should I get back if I leave my agency?', a: 'Access to your ad accounts, your business listing, your website and your domain name, along with your phone numbers and the history of requests. Have it written into the agreement from day one.' },
      { q: 'Does UNPRO replace a marketing agency?', a: 'UNPRO adds to your sources of clients. Clara clarifies the project with the homeowner and recommends the most compatible company. Activation is $350 + tax, paid once, with no appointments included by default; exclusive appointments are a separate, quoted plan.' },
    ],
  },
  {
    lang: 'en', channel: 'lead-buying', path: '/en/alternatives/buying-leads', alternate: '/alternatives/achat-de-leads',
    navLabel: 'Get renovation jobs without buying leads',
    title: 'How to Get Renovation Jobs Without Buying Leads | UNPRO',
    description: 'Shared or exclusive leads, contacts who never pick up: work out your cost per visit held and per signed client, and see where renovation jobs come from.',
    eyebrow: 'CONTRACTORS · BUYING LEADS',
    h1: 'How to get renovation jobs without buying leads',
    answerLabel: 'The short answer',
    answer: 'The most profitable jobs rarely come from a purchased list. They come from past clients, their neighbours, partners who see the need appear, and homeowners who find you through your business listing. Buying leads can help fill a calendar in a pinch, as long as you count the real price: not cost per lead, but cost per visit held and per signed client, with unreachable contacts and callback time included.',
    cta: {
      label: 'I need jobs now',
      hint: 'Clara drafts your message; you read it before sending. No sign-up needed to read or calculate.',
      draft: 'I’m a renovation contractor and I’m looking for jobs now, without buying shared leads. How can UNPRO help?',
    },
    sections: [
      {
        h2: 'Where renovation jobs come from in Quebec',
        paragraphs: ['Before paying for a list, go through the sources you already own. They need follow-up, not a budget.'],
        bullets: [
          'Past clients: one call or message a year about maintenance, the next room or a referral.',
          'The streets around your job sites: a yard sign, a lettered truck, a card left at the neighbouring houses.',
          'Your business listing and reviews: that’s where a homeowner looks before calling, with your RBQ licence number in plain view.',
          'Partners: materials suppliers, complementary trades, home inspectors, real estate brokers, property managers.',
          'Organizations that hand out work: general contractors, condo boards, insurers after a claim, depending on your trade.',
          'Assistants and recommendation platforms, where the homeowner describes the project before a company is suggested.',
        ],
      },
      {
        h2: 'Shared or exclusive leads: what you’re buying',
        paragraphs: [
          'A shared lead is sold to several companies at once. The homeowner gets several calls within the hour; whoever reaches them first has the edge, and the conversation quickly turns to price. You pay for the contact whether you speak to them or not.',
          'An exclusive lead goes to you alone. It costs more per unit and is still a contact: a name, a phone number, maybe a few words about the project. Nothing says the budget, the timing or the area suit you.',
        ],
        bullets: [
          'Ask before you buy: how many companies receive this contact?',
          'Which questions did the homeowner answer, and when?',
          'When is an invalid contact credited, and how soon do you have to report it?',
        ],
      },
      {
        h2: 'Unreachable contacts: the hidden cost of a list',
        paragraphs: [
          'Wrong number, full voicemail, someone who already hired another company or was “just checking prices”: a share of purchased leads never turns into a conversation. Each one still took two or three attempts.',
          'Three habits limit the damage: call back within minutes, log every attempt, and claim the credit offered for invalid contacts. Above all, track two numbers every month: how many leads became visits held, and how many visits became signed jobs.',
        ],
      },
      {
        h2: 'When buying leads still makes sense',
        paragraphs: ['Buying leads has its place in some situations:'],
        bullets: [
          'You’re starting the company or a new service and your calendar is empty.',
          'Someone on your team calls every contact back within minutes.',
          'Your cost per signed client, callback time included, stays below your margin per job.',
          'You use it as a top-up while you build sources of your own.',
        ],
      },
    ],
    example: {
      h2: 'A worked example: a bathroom renovation company',
      intro: 'A hypothetical example to show the math. A company on Montreal’s South Shore buys 30 leads in a month. Twelve contacts are never reached and 9 visits take place.',
      rows: [
        ['Leads purchased: 30 at $45', '$1,350'],
        ['Platform subscription', '$150'],
        ['Sales time: 20 h at $55', '$1,100'],
        ['Other costs (travel)', '$100'],
        ['Total for the month', '$2,700'],
        ['Appointments held: 9', '$300 per appointment'],
        ['New clients: 2', '$1,350 per client'],
      ],
      outcome: [
        'On the invoice, a lead costs $45. With everything counted, a visit held comes to $300 and a signed client to $1,350 — thirty times the listed price.',
      ],
    },
    after: [
      {
        h2: 'Margin: what’s left after acquisition',
        paragraphs: [
          'In this example, say the average job is $14,000 at a 25% gross margin, or $3,500 per job. After $1,350 in acquisition, $2,150 is left.',
          'It doesn’t take much to change that: a month with a single signed job pushes the cost per client to $2,700 and leaves only $800. With leads, the conversion rate decides, not the unit price.',
        ],
      },
      {
        h2: 'Time lost chasing contacts',
        paragraphs: [
          'Thirty leads means thirty people to reach, over several tries, often in the evening. Of 9 visits held, 7 didn’t become jobs. Those hours come out of your job sites or your weekends.',
          'Enter them in the calculator below at your hourly cost. If the time line is bigger than the leads line, the problem is the quality of the contacts, not their price.',
        ],
      },
      unproEn,
    ],
    faqTitle: 'Buying renovation leads: common questions',
    faq: [
      { q: 'Where can I find renovation jobs in Quebec?', a: 'Start with what’s already yours: past clients, the streets around your job sites, your business listing and reviews, and partners such as suppliers, inspectors and brokers. Then add paid sources and measure each one with the same math.' },
      { q: 'What’s the difference between a shared lead and an exclusive lead?', a: 'A shared lead is sold to several companies at once; an exclusive lead goes to one. Either way it’s a contact to call back, not an appointment or a validated project.' },
      { q: 'What should I do when a lead doesn’t answer?', a: 'Try at different times of day, leave a short message with your name and the project, and log your attempts. If the number is invalid, claim the credit the platform offers within its deadline.' },
      { q: 'How do I calculate my cost per visit held?', a: 'For one period, add what you paid for leads, your subscriptions, your callback and visit hours multiplied by your hourly cost, and your other costs. Divide by the visits that actually took place, then by the jobs you signed.' },
      { q: 'Does UNPRO sell leads?', a: 'No. Clara talks with the homeowner, clarifies the project and recommends the most compatible company. An exclusive appointment goes to one company only. Those appointments are a plan separate from the $350 + tax activation; the quantity and the price are shown before you pay.' },
    ],
  },
  {
    lang: 'en', channel: 'sales-rep', path: '/en/alternatives/sales-rep', alternate: '/alternatives/representant-commercial',
    navLabel: 'Appointment setting without hiring a sales rep',
    title: 'Appointment Setting for Contractors Without a Sales Rep | UNPRO',
    description: 'Delegate prospecting without hiring: compare a sales rep, an appointment-setting service and your own hours, per appointment held and per new client.',
    eyebrow: 'CONTRACTORS · PROSPECTING AND APPOINTMENTS',
    h1: 'Appointment setting for contractors: delegate prospecting without hiring a sales rep',
    answerLabel: 'The short answer',
    answer: 'You can hand off prospecting without adding a salary. Prospecting breaks into three jobs: finding the homeowner, pinning down the project, then closing the sale. The first two can go to a service or an assistant; the third — the visit and the quote — stays with you until your volume justifies a salesperson. To compare your options, bring everything back to cost per appointment held and per new client.',
    cta: {
      label: 'I want qualified appointments now',
      hint: 'Clara drafts your message; you read it before sending. No sign-up needed to read or calculate.',
      draft: 'I’m a renovation contractor and I want qualified appointments now, without hiring a sales rep. How can UNPRO help?',
    },
    sections: [
      {
        h2: 'What a sales rep really costs',
        paragraphs: [
          'Salary and commission are only the first line. Then come employer contributions, vacation pay, a vehicle or mileage allowance, a phone and tools. And your own time: hiring, training, riding along on the first visits, reviewing quotes.',
          'A rep also costs you the slow months. Payroll goes out in February just as it does in June, whether the phone rings or not. It’s a fixed expense set against revenue that, in renovation, follows the seasons.',
        ],
      },
      {
        h2: 'Appointment setting: three ways to delegate',
        paragraphs: ['Between doing it all yourself and hiring, there’s a middle ground. Each option hands off a different part of the work.'],
        bullets: [
          'An appointment-setting service calls or follows up with contacts for you. Ask where those contacts come from and what happens when an appointment isn’t kept.',
          'A part-time person in-house answers requests and confirms visits. Useful if missed calls are your main problem.',
          'An assistant that talks with the homeowner and pins down the project, the area, the budget and the timing before suggesting a visit.',
        ],
      },
      {
        h2: 'Delegating prospecting without losing the sale',
        paragraphs: [
          'What’s hard to delegate is trust. The homeowner wants to meet the person who will stand behind the work. What delegates well is everything before that: answering fast, asking the right questions, screening out projects outside your area or budget, setting the time.',
          'Before handing prospecting to anyone, write down your criteria: services offered, cities served, minimum project value, possible start dates. Without that list you’ll get appointments, not the jobs you want. Keep in mind that door-to-door sales and telephone solicitation are regulated in Quebec and Canada (itinerant merchant permit, National Do Not Call List): check your obligations before launching a campaign.',
        ],
      },
      {
        h2: 'When a salesperson is still essential',
        paragraphs: ['Hiring a rep is the right call in several cases:'],
        bullets: [
          'Your projects are high-value and take several meetings before signing.',
          'You get more serious requests than you can visit.',
          'You sell from a showroom or to commercial clients who expect a dedicated contact.',
          'Your time earns more running jobs than on the road, and your cost per client confirms it.',
        ],
      },
    ],
    example: {
      h2: 'A worked example: a windows and doors company',
      intro: 'A hypothetical example to show the math. A windows and doors company in the Quebec City area looks at one month with a full-time rep.',
      rows: [
        ['Rep salary and commission', '$5,200'],
        ['Payroll costs, vehicle and phone', '$1,100'],
        ['Your coaching hours: 12 h at $75', '$900'],
        ['Other costs (tracking software, training)', '$300'],
        ['Total for the month', '$7,500'],
        ['Appointments held: 25', '$300 per appointment'],
        ['New clients: 6', '$1,250 per client'],
      ],
      outcome: [
        'In a slow month, the same rep signs 3 jobs instead of 6. The total is still $7,500; cost per client rises to $2,500.',
      ],
    },
    after: [
      {
        h2: 'Margin: what’s left after acquisition',
        paragraphs: [
          'In this example, say the average job is $9,000 at a 30% gross margin, or $2,700 per job. At $1,250 per client, $1,450 is left. At $2,500, it’s $200.',
          'A rep pays off when the calendar is full of good appointments. So the real question isn’t “rep or no rep” but “who fills the calendar, and at what cost.”',
        ],
      },
      {
        h2: 'A salesperson’s time, your most expensive resource',
        paragraphs: [
          'Of 25 appointments held, 19 didn’t become jobs. If some of those visits were out of budget or out of area, those are hours paid for nothing — by you.',
          'In the calculator below, enter only your own hours on the time line: the rep’s hours are already in the salary. That way the same hour isn’t counted twice.',
        ],
      },
      unproEn,
    ],
    faqTitle: 'Appointment setting and sales reps: common questions',
    faq: [
      { q: 'How do I get appointments without hiring a sales rep?', a: 'Hand off the first part of the work: fast replies and project qualification. An appointment-setting service, a part-time person or an assistant like Clara can handle it while you keep the visit and the quote.' },
      { q: 'How much does a sales rep cost a renovation company?', a: 'Add salary, commission, employer contributions, vehicle, phone, tools and your own coaching hours. Divide that monthly total by appointments held and by new clients to compare it with your other sources.' },
      { q: 'What is a qualified appointment?', a: 'An appointment where the type of work, the area, the timing, the budget and the decision-maker are known before you get in the truck. It’s what separates a useful visit from a quote that goes nowhere.' },
      { q: 'When is it better to hire a salesperson?', a: 'When serious requests exceed your capacity to visit them, when your projects need several meetings, or when your time is worth more on job sites. Check that your cost per client stays below your margin, even in a slow month.' },
      { q: 'What does Clara do for a contractor?', a: 'Clara talks with the homeowner, clarifies the project and recommends the most compatible company. Activating your profile is $350 + tax, paid once, with no appointments included by default. Exclusive appointments are a separate, quoted plan, with the quantity and the price shown before you pay.' },
    ],
  },
];

export const AD_ALTERNATIVE_PATHS = AD_ALTERNATIVES.map(page => page.path);
export const findAdAlternative = (pathname: string) => AD_ALTERNATIVES.find(page => page.path === pathname.replace(/\/+$/, ''));
/** The other guides in the same language, so each topic links to the four others. */
export const relatedAdAlternatives = (page: AdAlternativePage) => AD_ALTERNATIVES.filter(other => other.lang === page.lang && other.path !== page.path);
/** The trademark notice only belongs on the guides that name an advertising platform. */
export const namesAdPlatform = (page: AdAlternativePage) => page.channel === 'google-ads' || page.channel === 'meta-ads';
