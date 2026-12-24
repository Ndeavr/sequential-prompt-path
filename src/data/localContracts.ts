/**
 * Local guides under the /plus-de-contrats and /en/more-contracts hubs, for
 * renovation businesses looking for work now. Each trade × area pair is written
 * separately in French (Quebec) and English (Canada). Examples are fictional
 * and labelled as such; no demand, price or result is stated.
 */
export type LocalLang = 'fr' | 'en';
export type LocalTrade = 'painting' | 'attic' | 'plumbing' | 'roofing';
export type LocalArea = 'montreal' | 'laval' | 'south-shore' | 'north-shore';
export type LocalUrgency = 'this-week' | 'next-week' | 'now';

export const LOCAL_CONTRACTS_PUBLISHED = '2026-12-21';
export const LOCAL_HUB = { fr: '/plus-de-contrats', en: '/en/more-contracts' } as const;

const TRADES = {
  painting: { fr: { slug: 'peinture-interieure', label: 'Peinture intérieure', of: 'de peinture intérieure', draft: 'peinture intérieure' }, en: { slug: 'interior-painting', label: 'Interior painting', draft: 'an interior painting' } },
  attic: { fr: { slug: 'isolation-entretoit', label: 'Isolation d’entretoit', of: 'd’isolation d’entretoit', draft: 'isolation d’entretoit' }, en: { slug: 'attic-insulation', label: 'Attic insulation', draft: 'an attic insulation' } },
  plumbing: { fr: { slug: 'plomberie', label: 'Plomberie', of: 'de plomberie', draft: 'plomberie' }, en: { slug: 'plumbing', label: 'Plumbing', draft: 'a plumbing' } },
  roofing: { fr: { slug: 'toiture', label: 'Toiture', of: 'de toiture', draft: 'toiture' }, en: { slug: 'roofing', label: 'Roofing', draft: 'a roofing' } },
} as const;
const AREAS = {
  montreal: { fr: { slug: 'montreal', at: 'à Montréal' }, en: { slug: 'montreal', at: 'in Montreal' } },
  laval: { fr: { slug: 'laval', at: 'à Laval' }, en: { slug: 'laval', at: 'in Laval' } },
  'south-shore': { fr: { slug: 'rive-sud', at: 'sur la Rive-Sud' }, en: { slug: 'south-shore', at: 'on the South Shore' } },
  'north-shore': { fr: { slug: 'rive-nord', at: 'sur la Rive-Nord' }, en: { slug: 'north-shore', at: 'on the North Shore' } },
} as const;

interface Body {
  h1: string; description: string; answer: string; plan: string[];
  example: { h2: string; paragraphs: string[] }; questions: string[]; faq: Array<{ q: string; a: string }>;
}
export interface LocalContractGuide extends Body {
  lang: LocalLang; trade: LocalTrade; area: LocalArea; path: string; alternate: string; title: string; navLabel: string;
}

const CONTENT: Array<{ trade: LocalTrade; area: LocalArea; fr: Body; en: Body }> = [
  {
    trade: 'painting', area: 'montreal',
    fr: {
      h1: 'Contrats de peinture intérieure à Montréal : par où commencer cette semaine',
      description: 'Pour les entreprises de peinture qui veulent des contrats à Montréal : plan de 48 heures, tournée par quartier et questions à poser avant de se déplacer.',
      answer: 'À Montréal, les contrats de peinture intérieure se gagnent sur la logistique autant que sur le pinceau : plex à étages, murs de plâtre, stationnement rare. L’entreprise qui précise ces points avant la visite se déplace moins et arrive avec une proposition juste. Regroupez vos visites par quartier et faites-vous connaître là où vous travaillez déjà.',
      plan: [
        'Aujourd’hui : écrivez en trois lignes ce que vous prenez vraiment — logements occupés ou vides, plafonds hauts, boiseries, réparation de plâtre — et les quartiers où vous acceptez de vous garer.',
        'Aujourd’hui : rappelez vos clients des deux dernières années dans le même arrondissement; une cage d’escalier ou un logement voisin se décide souvent par le bouche-à-oreille de l’immeuble.',
        'Demain matin : mettez à jour votre fiche d’entreprise et vos photos avec des projets montréalais reconnaissables (plex, condo, cottage), en indiquant le quartier.',
        'Demain après-midi : bloquez deux demi-journées de visites par secteur — le Plateau et Rosemont ensemble, Verdun et le Sud-Ouest ensemble — plutôt que de traverser l’île pour une seule estimation.',
      ],
      example: { h2: 'Exemple fictif : une tournée Plateau–Rosemont', paragraphs: [
        'Une entreprise de deux peintres reçoit trois demandes : un 5 ½ au troisième étage sur le Plateau, un condo à Rosemont et un rez-de-chaussée à Villeray. Avant de bouger, elle demande des photos des murs, l’étage, la présence d’un ascenseur et l’endroit où décharger. Les trois visites tiennent ensuite dans une seule matinée, dans l’ordre du trajet.',
        'Elle remplace trois déplacements isolés par une matinée, et son estimation tient déjà compte des escaliers et du plâtre à réparer.',
      ] },
      questions: [
        'À quel étage est le logement, et y a-t-il un ascenseur ou seulement un escalier extérieur?',
        'Les murs sont-ils en plâtre ou en gypse, et y a-t-il des fissures à réparer?',
        'Le logement sera-t-il occupé et meublé pendant les travaux?',
        'Où peut-on stationner et décharger le matériel, et faut-il une vignette ou un permis?',
      ],
      faq: [
        { q: 'Faut-il couvrir toute l’île de Montréal pour trouver assez de contrats?', a: 'Non. Deux ou trois secteurs voisins bien desservis valent mieux qu’une île entière couverte à moitié : moins de route, plus de visites tenues et des clients qui vous voient dans leur rue.' },
        { q: 'Comment traiter une demande pour un logement locatif?', a: 'Demandez d’abord qui décide et qui paie : le propriétaire ou le locataire. Confirmez l’accès au logement et la date de libération avant de réserver une visite.' },
        { q: 'Comment Clara peut-elle m’aider à Montréal?', a: 'Clara précise le projet avec le propriétaire — pièces, état des murs, étage, échéancier — puis cherche l’entrepreneur le plus compatible. Dites-lui vos quartiers et vos disponibilités pour qu’elle en tienne compte.' },
      ],
    },
    en: {
      h1: 'Interior painting contracts in Montreal: where to start this week',
      description: 'For painting businesses that want contracts in Montreal: a 48-hour plan, a route by neighbourhood and the questions to ask before you drive anywhere.',
      answer: 'In Montreal, interior painting contracts are won on logistics as much as on brushwork: walk-up plexes, plaster walls, scarce parking. The business that settles those points before the visit drives less and arrives with a proposal that fits. Group your visits by neighbourhood and get known where you already work.',
      plan: [
        'Today: write in three lines what you really take on — occupied or empty units, high ceilings, trim, plaster repair — and the neighbourhoods where you are willing to park.',
        'Today: call back your clients from the past two years in the same borough; a stairwell or a neighbour’s unit is often decided by word of mouth inside the building.',
        'Tomorrow morning: update your business listing and photos with recognizable Montreal projects (plex, condo, cottage) and name the neighbourhood.',
        'Tomorrow afternoon: block two half-days of visits by sector — the Plateau with Rosemont, Verdun with the Sud-Ouest — instead of crossing the island for one estimate.',
      ],
      example: { h2: 'Fictional example: a Plateau–Rosemont route', paragraphs: [
        'A two-painter business gets three requests: a third-floor 5½ on the Plateau, a condo in Rosemont and a ground-floor unit in Villeray. Before moving, it asks for photos of the walls, the floor level, whether there is an elevator and where to unload. The three visits then fit into one morning, in driving order.',
        'One morning replaces three separate trips, and the estimate already accounts for the stairs and the plaster repairs.',
      ] },
      questions: [
        'Which floor is the unit on, and is there an elevator or only an outdoor staircase?',
        'Are the walls plaster or drywall, and are there cracks to repair?',
        'Will the unit be lived in and furnished during the work?',
        'Where can we park and unload, and is a permit or sticker needed?',
      ],
      faq: [
        { q: 'Do I need to cover the whole island of Montreal to find enough contracts?', a: 'No. Two or three neighbouring sectors served well beat a whole island served halfway: less driving, more visits kept and clients who see you on their street.' },
        { q: 'How should I handle a request for a rental unit?', a: 'Ask first who decides and who pays: the owner or the tenant. Confirm access to the unit and the move-out date before booking a visit.' },
        { q: 'How can Clara help me in Montreal?', a: 'Clara clarifies the project with the homeowner — rooms, wall condition, floor level, timeline — then looks for the most compatible contractor. Tell her your neighbourhoods and availability so she can factor them in.' },
      ],
    },
  },
  {
    trade: 'painting', area: 'laval',
    fr: {
      h1: 'Contrats de peinture intérieure à Laval : remplir votre agenda sans courir',
      description: 'Entreprises de peinture : comment trouver des contrats à Laval. Plan de 48 heures, qualification d’une demande avant la visite et questions à poser.',
      answer: 'À Laval, la peinture intérieure se fait surtout dans des maisons unifamiliales et des condos récents : aires ouvertes, cages d’escalier, sous-sols finis. Les propriétaires veulent une date et un chantier propre pendant qu’ils habitent la maison. Les contrats vont à l’entreprise qui confirme vite les surfaces et propose un calendrier clair.',
      plan: [
        'Aujourd’hui : décidez de votre zone — tout Laval, ou un seul côté de l’autoroute 15 — et écrivez-la partout où votre entreprise est présentée.',
        'Aujourd’hui : préparez un court message de relance pour vos anciens clients lavallois, avec vos prochaines dates libres.',
        'Demain matin : rassemblez des photos de maisons comparables à celles de Chomedey, Sainte-Rose, Vimont ou Duvernay : aires ouvertes, escaliers, sous-sols.',
        'Demain après-midi : fixez des plages de visite en fin de journée et le samedi matin, quand les propriétaires sont à la maison.',
      ],
      example: { h2: 'Exemple fictif : qualifier avant de traverser Laval', paragraphs: [
        'Une demande arrive de Sainte-Dorothée pour « peinturer le rez-de-chaussée ». Avant la visite, l’entreprise demande le nombre de pièces, la hauteur du plafond dans l’entrée, si les plafonds et les boiseries sont inclus et si la couleur change. Elle apprend que l’entrée est à double hauteur : elle prévoit un échafaudage et réserve une plage plus longue.',
        'La visite sert alors à confirmer et à conclure, pas à découvrir le chantier.',
      ] },
      questions: [
        'Combien de pièces, et y a-t-il un plafond cathédrale ou une entrée à double hauteur?',
        'Les plafonds, les portes et les boiseries sont-ils à peindre aussi?',
        'Passe-t-on d’une couleur foncée à une couleur pâle, ou l’inverse?',
        'La famille reste-t-elle dans la maison pendant les travaux, et quelles pièces doivent rester utilisables?',
      ],
      faq: [
        { q: 'Laval suffit-elle à remplir mon agenda, ou dois-je ajouter la Rive-Nord?', a: 'Regardez d’abord vos déplacements réels. Si vos chantiers sont déjà près des ponts du nord, ajouter Rosemère ou Boisbriand coûte peu de route; sinon, concentrez-vous sur un côté de l’île.' },
        { q: 'Les condos neufs valent-ils le déplacement?', a: 'Oui, si vous confirmez d’abord les règles de l’immeuble : heures permises, réservation de l’ascenseur et protection des aires communes.' },
        { q: 'Que dois-je dire à Clara pour commencer?', a: 'Votre métier, les secteurs de Laval que vous couvrez et le moment où vous pouvez commencer. Elle se sert de ces informations pour chercher des projets compatibles.' },
      ],
    },
    en: {
      h1: 'Interior painting contracts in Laval: fill your schedule without the chase',
      description: 'Painting businesses: how to find contracts in Laval. A 48-hour plan, how to qualify a request before the visit and the questions to ask.',
      answer: 'In Laval, interior painting mostly happens in single-family homes and recent condos: open floor plans, stairwells, finished basements. Homeowners want a date and a clean job while they live in the house. Contracts go to the business that confirms the surfaces quickly and offers a clear schedule.',
      plan: [
        'Today: decide on your zone — all of Laval, or one side of Highway 15 — and state it everywhere your business is presented.',
        'Today: prepare a short follow-up message for your past Laval clients, with your next open dates.',
        'Tomorrow morning: gather photos of homes like those in Chomedey, Sainte-Rose, Vimont or Duvernay: open areas, staircases, basements.',
        'Tomorrow afternoon: set visit slots late in the day and on Saturday morning, when homeowners are in.',
      ],
      example: { h2: 'Fictional example: qualify before crossing Laval', paragraphs: [
        'A request comes in from Sainte-Dorothée to “paint the main floor.” Before the visit, the business asks how many rooms, how high the entrance ceiling is, whether ceilings and trim are included and whether the colour changes. It learns the entrance is double height: it plans for scaffolding and books a longer slot.',
        'The visit then confirms and closes, rather than discovers the job.',
      ] },
      questions: [
        'How many rooms, and is there a cathedral ceiling or a double-height entrance?',
        'Are ceilings, doors and trim to be painted too?',
        'Are you going from a dark colour to a light one, or the reverse?',
        'Will the family stay in the house during the work, and which rooms must remain usable?',
      ],
      faq: [
        { q: 'Is Laval enough to fill my schedule, or should I add the North Shore?', a: 'Look at your actual driving first. If your jobs are already near the northern bridges, adding Rosemère or Boisbriand costs little road time; otherwise, focus on one side of the island.' },
        { q: 'Are new condos worth the trip?', a: 'Yes, if you first confirm the building’s rules: permitted hours, elevator booking and protection of common areas.' },
        { q: 'What should I tell Clara to get started?', a: 'Your trade, the parts of Laval you cover and when you can start. She uses that information to look for compatible projects.' },
      ],
    },
  },
  {
    trade: 'painting', area: 'south-shore',
    fr: {
      h1: 'Contrats de peinture intérieure sur la Rive-Sud : choisir son corridor',
      description: 'Entreprises de peinture de la Rive-Sud : plan de 48 heures pour trouver des contrats, tournée par corridor et questions à poser avant de prendre la route.',
      answer: 'Sur la Rive-Sud, le territoire est vaste et les ponts dictent l’horaire. Une entreprise de peinture intérieure y trouve des contrats en choisissant un corridor — Longueuil et Saint-Lambert, Brossard et La Prairie, ou Boucherville et Sainte-Julie — et en y regroupant visites et chantiers. Annoncer « toute la Rive-Sud » attire des demandes que vous ne pourrez pas visiter rapidement.',
      plan: [
        'Aujourd’hui : tracez votre corridor sur une carte à partir de votre point de départ et fixez la limite que vous ne dépassez pas pour une simple estimation.',
        'Aujourd’hui : relancez les clients et les voisins de vos derniers chantiers dans ce corridor.',
        'Demain matin : nommez vos villes desservies une par une dans votre fiche d’entreprise, plutôt que « Rive-Sud ».',
        'Demain après-midi : réservez vos visites hors des heures de pointe des ponts et du tunnel, en milieu de journée ou le samedi.',
      ],
      example: { h2: 'Exemple fictif : une tournée Brossard–La Prairie', paragraphs: [
        'Une entreprise établie à Saint-Hubert reçoit des demandes de Brossard, de La Prairie et de Varennes. Elle regroupe les deux premières le même après-midi et propose à Varennes une estimation préliminaire à partir de photos et de mesures, avec une visite lors de son prochain passage à Boucherville.',
        'Elle garde ainsi la demande éloignée sans y consacrer une demi-journée.',
      ] },
      questions: [
        'Dans quelle ville et près de quel axe routier se trouve la maison?',
        'Pouvez-vous envoyer des photos de chaque pièce et les dimensions approximatives?',
        'D’autres travaux sont-ils en cours, et la peinture vient-elle avant ou après les planchers?',
        'Quelle date visez-vous, et êtes-vous disponible pour une visite en journée?',
      ],
      faq: [
        { q: 'Dois-je accepter les demandes de Montréal?', a: 'Seulement si le chantier justifie de traverser un pont chaque jour. Pour une petite surface, restez dans votre corridor.' },
        { q: 'Comment répondre vite sans me déplacer?', a: 'Demandez des photos, les dimensions et la date souhaitée, puis proposez une plage de visite précise. Une réponse claire le jour même pèse souvent plus qu’une visite tardive.' },
        { q: 'Clara tient-elle compte de mon territoire?', a: 'Oui. Le territoire et la distance font partie de la compatibilité; indiquez-lui vos villes et votre limite de déplacement.' },
      ],
    },
    en: {
      h1: 'Interior painting contracts on the South Shore: pick your corridor',
      description: 'South Shore painting businesses: a 48-hour plan to find contracts, a route by corridor and the questions to ask before you get on the road.',
      answer: 'On the South Shore, the territory is wide and the bridges set the schedule. An interior painting business finds contracts there by choosing a corridor — Longueuil and Saint-Lambert, Brossard and La Prairie, or Boucherville and Sainte-Julie — and grouping visits and jobs inside it. Advertising “the whole South Shore” draws requests you cannot visit quickly.',
      plan: [
        'Today: draw your corridor on a map from your starting point and set the limit you will not cross for a simple estimate.',
        'Today: follow up with clients and neighbours of your latest jobs in that corridor.',
        'Tomorrow morning: name the towns you serve one by one in your business listing, rather than “South Shore.”',
        'Tomorrow afternoon: book your visits outside bridge and tunnel rush hours, at midday or on Saturday.',
      ],
      example: { h2: 'Fictional example: a Brossard–La Prairie route', paragraphs: [
        'A business based in Saint-Hubert gets requests from Brossard, La Prairie and Varennes. It groups the first two on the same afternoon and offers Varennes a preliminary estimate from photos and measurements, with a visit the next time it is in Boucherville.',
        'It keeps the distant request alive without giving it half a day.',
      ] },
      questions: [
        'Which town is the house in, and which main road is it near?',
        'Can you send photos of each room and approximate dimensions?',
        'Is other work under way, and does the painting come before or after the floors?',
        'What date are you aiming for, and are you available for a daytime visit?',
      ],
      faq: [
        { q: 'Should I accept requests from Montreal?', a: 'Only if the job justifies crossing a bridge every day. For a small surface, stay in your corridor.' },
        { q: 'How do I answer fast without driving out?', a: 'Ask for photos, dimensions and the desired date, then offer a specific visit slot. A clear same-day answer often counts for more than a late visit.' },
        { q: 'Does Clara take my territory into account?', a: 'Yes. Territory and distance are part of compatibility; tell her your towns and your travel limit.' },
      ],
    },
  },
  {
    trade: 'attic', area: 'montreal',
    fr: {
      h1: 'Contrats d’isolation d’entretoit à Montréal : toit plat ou en pente d’abord',
      description: 'Entreprises d’isolation : comment obtenir des contrats d’entretoit à Montréal. Plan de 48 heures, plex à toit plat, isolants anciens et questions avant la visite.',
      answer: 'À Montréal, une demande d’isolation d’entretoit cache deux réalités : les maisons à toit en pente avec un comble accessible, et les plex à toit plat où l’espace sous la toiture est bas et souvent sans trappe. Demandez le type de toit et l’accès avant tout déplacement. L’entreprise qui explique clairement ce qu’elle fait — et ce qu’elle ne fait pas — obtient les visites utiles.',
      plan: [
        'Aujourd’hui : écrivez noir sur blanc les situations que vous prenez : combles accessibles, toits plats, ajout d’isolant, retrait, ventilation.',
        'Aujourd’hui : préparez votre réponse type pour un isolant ancien d’apparence granuleuse : ne pas y toucher, faire analyser, et dire si votre entreprise est équipée pour la suite.',
        'Demain matin : ajoutez à votre fiche des photos de combles montréalais avant et après, avec le type de bâtiment.',
        'Demain après-midi : regroupez vos inspections par secteur — Ahuntsic et Villeray, Notre-Dame-de-Grâce et Côte-Saint-Luc, l’est de l’île — et prévoyez le temps de stationnement.',
      ],
      example: { h2: 'Exemple fictif : deux demandes, deux bâtiments', paragraphs: [
        'Un propriétaire d’Ahuntsic a un cottage à toit en pente avec une trappe dans le garde-robe de l’étage; une propriétaire de Rosemont a un triplex à toit plat sans accès intérieur. L’entreprise demande à chacun une photo de la trappe ou du plafond du dernier étage et l’année approximative de construction.',
        'Elle planifie une inspection pour le cottage et, pour le triplex, explique d’abord comment l’accès devra se faire. Chaque visite est préparée pour le bon type de bâtiment.',
      ] },
      questions: [
        'Le toit est-il en pente ou plat, et y a-t-il une trappe d’accès à l’intérieur?',
        'En quelle année environ le bâtiment a-t-il été construit, et l’isolant en place a-t-il déjà été identifié?',
        'Qu’est-ce qui vous amène : pièces froides, glace au bord du toit, condensation, chauffage?',
        'Êtes-vous propriétaire de tout l’immeuble ou d’un seul logement?',
      ],
      faq: [
        { q: 'Que faire si le client mentionne de la vermiculite?', a: 'Ne manipulez rien et recommandez une analyse en laboratoire. Le retrait d’un matériau dangereux relève d’une expertise particulière, distincte de la pose d’isolant; dites clairement si vous l’offrez.' },
        { q: 'Les toits plats des plex sont-ils de bons projets?', a: 'Oui, pour les entreprises équipées pour cet accès. Si ce n’est pas votre cas, dites-le dès le premier appel : vous économisez un déplacement et le propriétaire, une attente.' },
        { q: 'Dois-je parler des subventions?', a: 'Dirigez le propriétaire vers le programme officiel Rénoclimat et son évaluation énergétique. L’admissibilité et les montants sont déterminés par le programme.' },
      ],
    },
    en: {
      h1: 'Attic insulation contracts in Montreal: flat roof or pitched roof first',
      description: 'Insulation businesses: how to win attic contracts in Montreal. A 48-hour plan, flat-roof plexes, older insulation and the questions to ask before the visit.',
      answer: 'In Montreal, an attic insulation request hides two realities: pitched-roof houses with an accessible attic, and flat-roof plexes where the space under the roof is shallow and often has no hatch. Ask about the roof type and the access before any trip. The business that states clearly what it does — and what it does not — gets the visits worth making.',
      plan: [
        'Today: write down plainly the situations you take on: accessible attics, flat roofs, topping up, removal, ventilation.',
        'Today: prepare your standard answer for older, granular-looking insulation: do not disturb it, have it tested, and say whether your business is equipped for what follows.',
        'Tomorrow morning: add before-and-after photos of Montreal attics to your listing, with the building type.',
        'Tomorrow afternoon: group your inspections by sector — Ahuntsic with Villeray, Notre-Dame-de-Grâce with Côte-Saint-Luc, the east end — and allow time for parking.',
      ],
      example: { h2: 'Fictional example: two requests, two buildings', paragraphs: [
        'An Ahuntsic homeowner has a pitched-roof cottage with a hatch in the upstairs closet; a Rosemont owner has a flat-roof triplex with no indoor access. The business asks each for a photo of the hatch or of the top-floor ceiling and the approximate year of construction.',
        'It schedules an inspection for the cottage and, for the triplex, first explains how access will have to be made. Each visit is prepared for the right kind of building.',
      ] },
      questions: [
        'Is the roof pitched or flat, and is there an access hatch indoors?',
        'Roughly what year was the building built, and has the existing insulation ever been identified?',
        'What brings you here: cold rooms, ice at the roof edge, condensation, heating?',
        'Do you own the whole building or a single unit?',
      ],
      faq: [
        { q: 'What if the client mentions vermiculite?', a: 'Do not handle anything and recommend a laboratory test. Removing a hazardous material is a specific expertise, separate from installing insulation; say clearly whether you offer it.' },
        { q: 'Are flat-roof plexes good projects?', a: 'Yes, for businesses equipped for that access. If you are not, say so on the first call: you save a trip and the owner saves a wait.' },
        { q: 'Should I bring up grants?', a: 'Point the homeowner to the official Rénoclimat program and its energy evaluation. Eligibility and amounts are determined by the program.' },
      ],
    },
  },
  {
    trade: 'attic', area: 'laval',
    fr: {
      h1: 'Contrats d’isolation d’entretoit à Laval : vendre le diagnostic, pas le sac d’isolant',
      description: 'Entreprises d’isolation : trouver des contrats d’entretoit à Laval. Plan de 48 heures, demi-journée d’inspections par quartier et questions à poser d’abord.',
      answer: 'À Laval, beaucoup de bungalows et de maisons à paliers ont un comble accessible par une trappe, ce qui rend l’inspection rapide. La valeur se trouve dans le diagnostic : épaisseur d’isolant, ventilation par les soffites, ventilateur de salle de bain qui se vide dans le comble. Les contrats vont à l’entreprise qui montre ce qu’elle a vu, photos à l’appui.',
      plan: [
        'Aujourd’hui : préparez une fiche d’inspection d’une page — isolant en place, ventilation, fuites d’air, humidité — que vous remettrez au propriétaire.',
        'Aujourd’hui : relancez vos clients lavallois des dernières saisons pour une vérification avant l’hiver ou après un redoux.',
        'Demain matin : publiez deux exemples d’inspection avec photos, en nommant le type de maison et le quartier.',
        'Demain après-midi : planifiez vos inspections par quartier — Fabreville et Sainte-Rose, Auteuil et Vimont, Duvernay et Saint-François — pour en enchaîner plusieurs sans reprendre l’autoroute.',
      ],
      example: { h2: 'Exemple fictif : une demi-journée à Vimont et Auteuil', paragraphs: [
        'Trois propriétaires de bungalows écrivent la même semaine. L’entreprise leur demande où se trouve la trappe, si elle est dégagée et s’ils ont vu de la glace au bord du toit. Elle visite les trois maisons dans la même demi-journée et remet à chacun des photos de son comble avec ses constats.',
        'Le propriétaire décide sur ce qu’il voit, pas sur une promesse.',
      ] },
      questions: [
        'Où est la trappe d’accès, et peut-on y accéder sans déplacer de meubles?',
        'Avez-vous remarqué de la glace au bord du toit ou des taches au plafond?',
        'Où s’évacue le ventilateur de la salle de bain?',
        'Des travaux de toiture sont-ils prévus bientôt?',
      ],
      faq: [
        { q: 'Quelle est la meilleure période pour chercher des contrats d’entretoit à Laval?', a: 'Les demandes suivent le confort : premiers froids, redoux avec glace au bord du toit, canicules. Restez visible toute l’année et gardez des plages d’inspection pour ces moments.' },
        { q: 'Faut-il facturer l’inspection?', a: 'C’est votre décision d’affaires. Annoncez-la avant la visite, quelle qu’elle soit, pour éviter un déplacement chez quelqu’un qui attendait autre chose.' },
        { q: 'Comment me distinguer d’une entreprise qui propose seulement d’ajouter de l’isolant?', a: 'Expliquez l’ordre des travaux : étanchéité à l’air et ventilation d’abord, isolant ensuite. Un propriétaire qui comprend le pourquoi compare autre chose que le prix.' },
      ],
    },
    en: {
      h1: 'Attic insulation contracts in Laval: sell the diagnosis, not the bag of insulation',
      description: 'Insulation businesses: find attic contracts in Laval. A 48-hour plan, a half-day of inspections by neighbourhood and the questions to ask first.',
      answer: 'In Laval, many bungalows and split-levels have an attic reached through a hatch, which makes inspection quick. The value is in the diagnosis: insulation depth, soffit ventilation, a bathroom fan venting into the attic. Contracts go to the business that shows what it saw, with photos.',
      plan: [
        'Today: prepare a one-page inspection sheet — existing insulation, ventilation, air leaks, moisture — to hand to the homeowner.',
        'Today: follow up with your Laval clients from recent seasons for a check before winter or after a thaw.',
        'Tomorrow morning: publish two inspection examples with photos, naming the type of house and the neighbourhood.',
        'Tomorrow afternoon: plan your inspections by neighbourhood — Fabreville with Sainte-Rose, Auteuil with Vimont, Duvernay with Saint-François — to chain several without getting back on the highway.',
      ],
      example: { h2: 'Fictional example: a half-day in Vimont and Auteuil', paragraphs: [
        'Three bungalow owners write in the same week. The business asks each where the hatch is, whether it is clear and whether they have seen ice at the roof edge. It visits all three homes in the same half-day and gives each owner photos of their attic with its findings.',
        'The homeowner decides on what they see, not on a promise.',
      ] },
      questions: [
        'Where is the access hatch, and can we reach it without moving furniture?',
        'Have you noticed ice at the roof edge or stains on the ceiling?',
        'Where does the bathroom fan vent to?',
        'Is roofing work planned soon?',
      ],
      faq: [
        { q: 'When is the best time to look for attic contracts in Laval?', a: 'Requests follow comfort: the first cold days, thaws with ice at the roof edge, heat waves. Stay visible all year and keep inspection slots for those moments.' },
        { q: 'Should I charge for the inspection?', a: 'That is your business decision. Whatever it is, say it before the visit, to avoid a trip to someone who expected something else.' },
        { q: 'How do I stand apart from a business that only offers to add insulation?', a: 'Explain the order of work: air sealing and ventilation first, insulation second. A homeowner who understands why compares more than price.' },
      ],
    },
  },
  {
    trade: 'attic', area: 'north-shore',
    fr: {
      h1: 'Contrats d’isolation d’entretoit sur la Rive-Nord : pièces froides et grandes maisons',
      description: 'Entreprises d’isolation de la Rive-Nord : plan de 48 heures pour trouver des contrats d’entretoit, cas de la pièce au-dessus du garage et questions à poser.',
      answer: 'Sur la Rive-Nord, les maisons sont souvent plus récentes et plus grandes, avec des plafonds cathédrale, des garages attachés et des pièces au-dessus du garage. Les demandes parlent de pièces froides et de barrages de glace plus que d’isolant. Pour décrocher ces contrats, couvrez un axe précis — l’autoroute 15 de Boisbriand à Saint-Jérôme, ou la 640 et la 25 vers Terrebonne et Mascouche — et arrivez préparé à ces configurations.',
      plan: [
        'Aujourd’hui : choisissez votre axe et fixez la distance au-delà de laquelle vous demandez des photos avant de vous déplacer.',
        'Aujourd’hui : dressez la liste des cas que vous traitez : plafond cathédrale, pièce au-dessus du garage, comble habitable, toit à plusieurs versants.',
        'Demain matin : montrez dans votre fiche un projet de ce type réalisé sur la Rive-Nord, avec la ville.',
        'Demain après-midi : regroupez les inspections par ville — Blainville et Sainte-Thérèse, Terrebonne et Mascouche, Mirabel et Saint-Jérôme — sur une même journée.',
      ],
      example: { h2: 'Exemple fictif : la pièce au-dessus du garage à Blainville', paragraphs: [
        'Un propriétaire signale une chambre glaciale au-dessus du garage. Avant la visite, l’entreprise demande si le plafond du garage est fini, s’il y a un accès au comble de cette section et depuis quand le problème existe. Elle apprend que le garage est fini en gypse : elle apporte une caméra thermique et prévoit d’expliquer que l’accès se fera par le garage.',
        'La même journée, elle visite une maison de Sainte-Thérèse située sur son trajet.',
      ] },
      questions: [
        'Quelles pièces sont inconfortables, et sont-elles au-dessus du garage ou sous un plafond cathédrale?',
        'Y a-t-il une trappe pour chaque section du toit?',
        'Voyez-vous de la glace épaisse au bord du toit, et à quel endroit?',
        'La maison a-t-elle été agrandie ou rénovée depuis sa construction?',
      ],
      faq: [
        { q: 'Jusqu’où aller vers le nord?', a: 'Aussi loin que vos journées restent rentables une fois la route comptée. Fixez une limite claire et traitez le reste au cas par cas, photos d’abord.' },
        { q: 'Les maisons récentes ont-elles vraiment besoin de travaux?', a: 'Certaines, oui : une maison récente peut avoir des sections difficiles à isoler ou à ventiler. Seule l’inspection le dit.' },
        { q: 'Puis-je regrouper Laval et la Rive-Nord?', a: 'Oui, si vos axes le permettent. Dites à Clara lesquels vous couvrez réellement; elle en tient compte dans la compatibilité.' },
      ],
    },
    en: {
      h1: 'Attic insulation contracts on the North Shore: cold rooms and larger homes',
      description: 'North Shore insulation businesses: a 48-hour plan to find attic contracts, the room-over-the-garage case and the questions to ask.',
      answer: 'On the North Shore, homes are often newer and larger, with cathedral ceilings, attached garages and rooms over the garage. Requests talk about cold rooms and ice dams more than insulation. To land these contracts, cover a specific axis — Highway 15 from Boisbriand to Saint-Jérôme, or the 640 and the 25 toward Terrebonne and Mascouche — and arrive ready for those layouts.',
      plan: [
        'Today: choose your axis and set the distance beyond which you ask for photos before driving out.',
        'Today: list the cases you handle: cathedral ceiling, room over the garage, finished attic, multi-slope roof.',
        'Tomorrow morning: show a project of that kind completed on the North Shore in your listing, with the town.',
        'Tomorrow afternoon: group inspections by town — Blainville with Sainte-Thérèse, Terrebonne with Mascouche, Mirabel with Saint-Jérôme — on the same day.',
      ],
      example: { h2: 'Fictional example: the room over the garage in Blainville', paragraphs: [
        'A homeowner reports a freezing bedroom over the garage. Before the visit, the business asks whether the garage ceiling is finished, whether that section of the attic has an access and how long the problem has existed. It learns the garage is finished in drywall: it brings a thermal camera and plans to explain that access will be through the garage.',
        'The same day, it visits a house in Sainte-Thérèse that is on its way.',
      ] },
      questions: [
        'Which rooms are uncomfortable, and are they over the garage or under a cathedral ceiling?',
        'Is there a hatch for each section of the roof?',
        'Do you see thick ice at the roof edge, and where?',
        'Has the house been extended or renovated since it was built?',
      ],
      faq: [
        { q: 'How far north should I go?', a: 'As far as your days stay profitable once the driving is counted. Set a clear limit and handle the rest case by case, photos first.' },
        { q: 'Do newer homes really need work?', a: 'Some do: a newer home can have sections that are hard to insulate or ventilate. Only the inspection tells.' },
        { q: 'Can I combine Laval and the North Shore?', a: 'Yes, if your axes allow it. Tell Clara which ones you really cover; she factors that into compatibility.' },
      ],
    },
  },
  {
    trade: 'plumbing', area: 'montreal',
    fr: {
      h1: 'Contrats de plomberie à Montréal : plus de travaux planifiés, moins d’appels perdus',
      description: 'Entreprises de plomberie : comment obtenir des contrats résidentiels à Montréal. Plan de 48 heures, qualification d’un appel en plex et questions avant de partir.',
      answer: 'À Montréal, la plomberie résidentielle mêle urgences et travaux planifiés dans des bâtiments anciens : colonnes partagées entre logements, drains en fonte, entrées d’eau d’origine. Pour obtenir des contrats — et pas seulement des appels —, séparez clairement vos deux offres et qualifiez l’accès avant de partir. Votre licence RBQ et votre appartenance à la CMMTQ doivent être visibles partout où un client vous cherche.',
      plan: [
        'Aujourd’hui : décidez de ce que vous prenez cette semaine — urgences, remplacements planifiés (chauffe-eau, robinetterie, salle de bain) ou les deux — et à quelles heures.',
        'Aujourd’hui : vérifiez que votre numéro de licence RBQ et votre statut de membre de la CMMTQ sont à jour et affichés sur votre fiche d’entreprise.',
        'Demain matin : décrivez trois interventions typiques dans des plex ou des condos montréalais, en expliquant ce que le client doit préparer.',
        'Demain après-midi : découpez l’île en deux ou trois zones d’intervention et annoncez un délai réaliste pour chacune.',
      ],
      example: { h2: 'Exemple fictif : qualifier un appel de Verdun', paragraphs: [
        'Le locataire d’un duplex de Verdun signale un drain de cuisine lent. Avant de se déplacer, l’entreprise demande s’il a l’accord du propriétaire, si le logement du dessous est touché, où se trouve la valve d’arrêt principale et si le sous-sol est accessible. Elle apprend que les deux logements sont touchés : c’est la colonne commune, et le propriétaire doit autoriser les travaux.',
        'Elle parle au bon décideur avant d’arriver, avec l’équipement adapté.',
      ] },
      questions: [
        'Êtes-vous propriétaire ou locataire, et qui autorise les travaux?',
        'Y a-t-il de l’eau qui coule en ce moment, et savez-vous où fermer l’eau?',
        'D’autres logements de l’immeuble sont-ils touchés?',
        'A-t-on accès au sous-sol ou à la salle mécanique, et où peut-on stationner le camion?',
      ],
      faq: [
        { q: 'Comment obtenir plus de travaux planifiés et moins d’appels de nuit?', a: 'Présentez séparément vos services planifiés, avec des plages de visite en journée, et rappelez vos clients d’urgence quelques semaines plus tard pour les travaux qu’ils avaient remis.' },
        { q: 'Que répondre à une demande sur une entrée d’eau en plomb?', a: 'Dirigez le propriétaire vers l’information de la Ville de Montréal sur les entrées de service en plomb, et précisez ce qui relève de votre entreprise du côté privé.' },
        { q: 'UNPRO vérifie-t-elle ma licence?', a: 'Oui. Pour un métier réglementé, une licence active et vérifiable est une condition pour être recommandé à un propriétaire.' },
      ],
    },
    en: {
      h1: 'Plumbing contracts in Montreal: more planned work, fewer wasted calls',
      description: 'Plumbing businesses: how to win residential contracts in Montreal. A 48-hour plan, how to qualify a call in a plex and the questions to ask before leaving.',
      answer: 'In Montreal, residential plumbing mixes emergencies and planned work in older buildings: stacks shared between units, cast-iron drains, original water service lines. To win contracts — not just calls — separate your two offers clearly and qualify the access before you leave. Your RBQ licence and your CMMTQ membership should be visible wherever a client looks for you.',
      plan: [
        'Today: decide what you take on this week — emergencies, planned replacements (water heater, fixtures, bathroom) or both — and at what hours.',
        'Today: check that your RBQ licence number and CMMTQ membership status are current and shown on your business listing.',
        'Tomorrow morning: describe three typical jobs in Montreal plexes or condos, explaining what the client should prepare.',
        'Tomorrow afternoon: split the island into two or three service zones and state a realistic response time for each.',
      ],
      example: { h2: 'Fictional example: qualifying a call from Verdun', paragraphs: [
        'The tenant of a Verdun duplex reports a slow kitchen drain. Before driving out, the business asks whether the owner has agreed, whether the unit below is affected, where the main shut-off valve is and whether the basement is accessible. It learns both units are affected: it is the shared stack, and the owner has to authorize the work.',
        'It speaks to the right decision-maker before arriving, with the right equipment.',
      ] },
      questions: [
        'Are you the owner or the tenant, and who authorizes the work?',
        'Is water running right now, and do you know where to shut it off?',
        'Are other units in the building affected?',
        'Can we reach the basement or mechanical room, and where can the truck park?',
      ],
      faq: [
        { q: 'How do I get more planned work and fewer night calls?', a: 'Present your planned services separately, with daytime visit slots, and call your emergency clients back a few weeks later about the work they postponed.' },
        { q: 'What do I say about a lead water service line?', a: 'Point the owner to the City of Montreal’s information on lead service lines, and state what your business handles on the private side.' },
        { q: 'Does UNPRO verify my licence?', a: 'Yes. For a regulated trade, an active, verifiable licence is a condition for being recommended to a homeowner.' },
      ],
    },
  },
  {
    trade: 'roofing', area: 'north-shore',
    fr: {
      h1: 'Contrats de toiture sur la Rive-Nord : arriver avant la saison et après le vent',
      description: 'Entreprises de toiture de la Rive-Nord : plan de 48 heures pour trouver des contrats, tournée après un épisode de vent et questions à poser avant de monter.',
      answer: 'Sur la Rive-Nord, la toiture résidentielle est surtout faite de toits en pente recouverts de bardeaux, soumis à la neige, à la glace et au vent. Les propriétaires comparent tôt au printemps et après chaque épisode de grands vents. L’entreprise qui documente l’état du toit avec des photos et propose une date ferme prend l’avance sur celle qui laisse seulement un prix.',
      plan: [
        'Aujourd’hui : fixez votre territoire le long d’un axe — Terrebonne, Mascouche et Repentigny, ou Blainville, Mirabel et Saint-Jérôme — et votre calendrier des prochaines semaines.',
        'Aujourd’hui : rappelez les propriétaires chez qui vous avez fait une réparation ponctuelle; plusieurs devront un jour refaire la couverture au complet.',
        'Demain matin : affichez votre numéro de licence RBQ et des photos de toitures terminées, avec la ville et le type de revêtement.',
        'Demain après-midi : préparez un gabarit de rapport photo — pente, solins, évents, état des bardeaux — à remettre après chaque inspection.',
      ],
      example: { h2: 'Exemple fictif : après un épisode de vent à Terrebonne', paragraphs: [
        'Quatre propriétaires de Terrebonne et de Mascouche écrivent en deux jours pour des bardeaux arrachés. L’entreprise demande à chacun une photo prise du sol, l’âge approximatif de la toiture et s’il y a une infiltration active. Elle passe d’abord chez celui qui a de l’eau à l’intérieur, puis enchaîne les trois autres dans l’ordre du trajet.',
        'Chacun reçoit des photos de son toit et la distinction entre une réparation et une réfection.',
      ] },
      questions: [
        'Y a-t-il une infiltration d’eau en ce moment, et à quel endroit dans la maison?',
        'Quel âge a la toiture, et de quel revêtement s’agit-il?',
        'Combien d’étages compte la maison, et la pente est-elle forte?',
        'Une réclamation d’assurance est-elle en cours?',
      ],
      faq: [
        { q: 'Que faire des demandes hivernales?', a: 'Répondez-y : une réparation d’urgence ou un déneigement de toiture ouvre souvent la porte à une réfection au printemps. Dites clairement ce qui peut se faire en hiver et ce qui doit attendre.' },
        { q: 'Comment éviter les visites pour de simples comparaisons de prix?', a: 'Demandez l’échéancier et la raison de la demande avant de monter sur le toit. Un propriétaire qui a une date et un problème précis est plus avancé dans sa décision.' },
        { q: 'Clara peut-elle distinguer une réparation d’une réfection?', a: 'Clara recueille ce que le propriétaire décrit et montre — âge du toit, infiltration, photos. Le diagnostic reste le vôtre, sur place.' },
      ],
    },
    en: {
      h1: 'Roofing contracts on the North Shore: be there before the season and after the wind',
      description: 'North Shore roofing businesses: a 48-hour plan to find contracts, a route after a wind event and the questions to ask before climbing.',
      answer: 'On the North Shore, residential roofing is mostly pitched, shingled roofs exposed to snow, ice and wind. Homeowners compare early in spring and after every wind event. The business that documents the roof’s condition with photos and offers a firm date gets ahead of the one that only leaves a price.',
      plan: [
        'Today: set your territory along one axis — Terrebonne, Mascouche and Repentigny, or Blainville, Mirabel and Saint-Jérôme — and your schedule for the coming weeks.',
        'Today: call back the homeowners you did a spot repair for; several will one day need the whole roof redone.',
        'Tomorrow morning: show your RBQ licence number and photos of finished roofs, with the town and the type of covering.',
        'Tomorrow afternoon: prepare a photo-report template — slope, flashing, vents, shingle condition — to hand over after each inspection.',
      ],
      example: { h2: 'Fictional example: after a wind event in Terrebonne', paragraphs: [
        'Four homeowners in Terrebonne and Mascouche write within two days about torn-off shingles. The business asks each for a photo taken from the ground, the approximate age of the roof and whether there is an active leak. It goes first to the one with water indoors, then does the other three in driving order.',
        'Each receives photos of their roof and the difference between a repair and a full replacement.',
      ] },
      questions: [
        'Is water coming in right now, and where in the house?',
        'How old is the roof, and what is it covered with?',
        'How many storeys does the house have, and is the slope steep?',
        'Is an insurance claim under way?',
      ],
      faq: [
        { q: 'What about winter requests?', a: 'Answer them: an emergency repair or roof snow removal often opens the door to a replacement in spring. Say clearly what can be done in winter and what has to wait.' },
        { q: 'How do I avoid visits that are only price comparisons?', a: 'Ask about the timeline and the reason for the request before climbing on the roof. A homeowner with a date and a specific problem is further along in the decision.' },
        { q: 'Can Clara tell a repair from a replacement?', a: 'Clara gathers what the homeowner describes and shows — roof age, leak, photos. The diagnosis remains yours, on site.' },
      ],
    },
  },
];

const pathOf = (lang: LocalLang, trade: LocalTrade, area: LocalArea) => `${LOCAL_HUB[lang]}/${TRADES[trade][lang].slug}/${AREAS[area][lang].slug}`;

export const LOCAL_CONTRACT_GUIDES: LocalContractGuide[] = CONTENT.flatMap(({ trade, area, fr, en }) => [
  { ...fr, lang: 'fr' as const, trade, area, path: pathOf('fr', trade, area), alternate: pathOf('en', trade, area),
    title: `Contrats ${TRADES[trade].fr.of} ${AREAS[area].fr.at} pour entrepreneurs`, navLabel: `${TRADES[trade].fr.label} ${AREAS[area].fr.at}` },
  { ...en, lang: 'en' as const, trade, area, path: pathOf('en', trade, area), alternate: pathOf('fr', trade, area),
    title: `Find ${TRADES[trade].en.label.toLowerCase()} jobs ${AREAS[area].en.at} | Contractor guide`, navLabel: `${TRADES[trade].en.label} ${AREAS[area].en.at}` },
]);

export const findLocalContractGuide = (pathname: string) => {
  const path = pathname.replace(/\/+$/, '');
  return LOCAL_CONTRACT_GUIDES.find(guide => guide.path === path);
};
export const localContractGuidesFor = (lang: LocalLang) => LOCAL_CONTRACT_GUIDES.filter(guide => guide.lang === lang);

export const LOCAL_COPY = {
  fr: {
    eyebrow: 'Guide local pour entrepreneurs', hub: 'Plus de contrats',
    audience: 'Ce guide s’adresse aux entreprises de rénovation qui cherchent des clients, pas aux personnes qui cherchent un emploi.',
    answerLabel: 'Réponse directe', cta: 'Je cherche des contrats maintenant',
    hint: 'Clara s’ouvre avec un brouillon que vous pouvez modifier. Rien n’est envoyé sans vous, et aucune inscription n’est demandée pour lire.',
    urgencyLegend: 'Quand pouvez-vous commencer? (facultatif)',
    urgency: { 'this-week': 'Cette semaine', 'next-week': 'La semaine prochaine', now: 'Disponibilité immédiate' },
    planH2: 'Votre plan pour les 48 prochaines heures', questionsH2: 'Questions à poser avant de vous déplacer',
    claraH2: 'Ce que Clara fait pour vous',
    clara: 'Clara précise le projet avec le propriétaire, puis cherche l’entrepreneur le plus compatible selon le métier, le territoire, la capacité et la façon de travailler. Les rendez-vous sont exclusifs, jamais partagés, selon votre offre; les modalités sont affichées avant tout achat et UNPRO ne garantit aucun contrat.',
    faqH2: 'Questions fréquentes', relatedH2: 'Autres guides locaux', hubLink: 'Plus de contrats : comment ça fonctionne',
    leadsLink: 'Trouver des contrats sans acheter de leads', leadsPath: '/alternatives/achat-de-leads', space: 'Espace entrepreneurs',
    other: 'English', otherFull: 'Read this guide in English', claraHeading: 'Discutez avec Clara', loading: 'Clara arrive…',
  },
  en: {
    eyebrow: 'Local guide for contractors', hub: 'More contracts',
    audience: 'This guide is for renovation businesses looking for clients, not for people looking for employment.',
    answerLabel: 'Direct answer', cta: 'I need jobs now',
    hint: 'Clara opens with a draft you can edit. Nothing is sent without you, and no sign-up is needed to read.',
    urgencyLegend: 'When can you start? (optional)',
    urgency: { 'this-week': 'This week', 'next-week': 'Next week', now: 'Available immediately' },
    planH2: 'Your plan for the next 48 hours', questionsH2: 'Questions to ask before you drive out',
    claraH2: 'What Clara does for you',
    clara: 'Clara clarifies the project with the homeowner, then looks for the most compatible contractor based on trade, territory, capacity and way of working. Appointments are exclusive, never shared, according to your offer; terms are shown before any purchase and UNPRO guarantees no contract.',
    faqH2: 'Frequently asked questions', relatedH2: 'Other local guides', hubLink: 'More contracts: how it works',
    leadsLink: 'Get jobs without buying leads', leadsPath: '/en/alternatives/buying-leads', space: 'Contractor space',
    other: 'Français', otherFull: 'Lire ce guide en français', claraHeading: 'Talk to Clara', loading: 'Clara is on her way…',
  },
} as const;

/** Editable draft for Clara: trade, area and, when chosen, availability. The contractor decides to send it. */
export function buildLocalContractDraft(guide: Pick<LocalContractGuide, 'lang' | 'trade' | 'area'>, urgency: LocalUrgency | null): string {
  if (guide.lang === 'fr') {
    const when = { 'this-week': ' Je peux commencer cette semaine.', 'next-week': ' Je peux commencer la semaine prochaine.', now: ' Je suis disponible immédiatement.' };
    return `Je suis entrepreneur en ${TRADES[guide.trade].fr.draft} ${AREAS[guide.area].fr.at}. Je cherche des contrats maintenant.${urgency ? when[urgency] : ''}`;
  }
  const when = { 'this-week': ' I can start this week.', 'next-week': ' I can start next week.', now: ' I’m available immediately.' };
  return `I run ${TRADES[guide.trade].en.draft} business ${AREAS[guide.area].en.at}. I need jobs now.${urgency ? when[urgency] : ''}`;
}
