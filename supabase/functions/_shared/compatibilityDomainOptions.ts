/** Domain questions are options, never assertions of services actually offered. */
export const DOMAIN_OPTIONS = {
  peinture_interieure: {
    label: "Peinture intérieure",
    services: [["peinture_interieure","Peinture intérieure"],["peinture_murs","Peinture des murs"],["peinture_plafonds","Peinture des plafonds"],["peinture_boiseries","Boiseries, portes et moulures"],["preparation_surfaces","Préparation des surfaces"],["reparation_mineure_murs","Réparations mineures des surfaces"]],
    projects: [["peinture","occupied","Logement occupé"],["peinture","vacant","Logement vide"],["peinture","high_ceiling","Plafonds hauts ou cages d’escalier"],["peinture","furniture","Meubles à protéger"],["peinture","surface_repair","Surfaces nécessitant une préparation"]],
    prequal: [["rooms_count","Nombre de pièces"],["approx_surface","Superficie approximative"],["surfaces_condition","État des surfaces"],["occupancy","Logement occupé ou vide"]]
  },
  plomberie: {
    label: "Plomberie",
    services: [["plomberie","Plomberie"],["reparation_fuite","Réparation de fuites"],["tuyauterie","Tuyauterie"],["chauffe_eau","Chauffe-eau"],["robinetterie","Robinetterie et appareils sanitaires"]],
    projects: [["plomberie","emergency","Intervention urgente"],["plomberie","occupied","Logement occupé"],["plomberie","replacement","Remplacement d’équipement"]],
    prequal: [["leak_active","Fuite active ou non"],["equipment_type","Type d’équipement"]]
  },
  toiture: {
    label: "Toiture",
    services: [["toiture","Toiture"],["bardeaux","Bardeaux"],["toiture_plate","Toiture plate"],["reparation_toiture","Réparation de toiture"],["inspection_toiture","Inspection de toiture"]],
    projects: [["toiture","steep","Toit en pente"],["toiture","flat","Toit plat"],["toiture","repair","Réparation localisée"],["toiture","replacement","Remplacement complet"]],
    prequal: [["roof_type","Type de toiture"],["approx_surface","Superficie approximative"],["roof_age","Âge de la toiture"]]
  },
  electricite: {
    label: "Électricité",
    services: [["electricite","Électricité"],["panneau_electrique","Panneau électrique"],["prises_eclairage","Prises et éclairage"],["borne_recharge","Borne de recharge"],["diagnostic_electrique","Diagnostic électrique"]],
    projects: [["electricite","renovation","Rénovation électrique"],["electricite","emergency","Intervention urgente"],["electricite","new_install","Nouvelle installation"]],
    prequal: [["equipment_type","Type d'équipement"],["panel_capacity","Capacité du panneau, si connue"]]
  },
} as const;
