import type { LocalizedText, Nutrition, Portion } from '@krokos/shared';

/**
 * Dish details for the opening menu, keyed by dish slug: serving size,
 * approximate nutrition per portion and a translated ingredient list.
 *
 * Nutrition values are kitchen estimates from standard food-composition data
 * for the stated portion, rounded to whole numbers — the menu labels them as
 * approximate. Ingredient lists match the declared allergens in seed-data.ts
 * (a unit test checks every dish has an entry that passes the admin schemas).
 */
export interface SeedMenuItemDetails {
  readonly portion: Portion;
  readonly nutrition: Nutrition;
  readonly ingredients: LocalizedText;
}

const g = (amount: number): Portion => ({ amount, unit: 'G' });
const ml = (amount: number): Portion => ({ amount, unit: 'ML' });
const n = (kcal: number, proteinG: number, carbsG: number, fatG: number): Nutrition => ({
  kcal,
  proteinG,
  carbsG,
  fatG,
});

export const SEED_MENU_DETAILS: Readonly<Record<string, SeedMenuItemDetails>> = {
  /* ------------------------------------------------------------ meze */
  'santorini-fava': {
    portion: g(200),
    nutrition: n(290, 14, 36, 10),
    ingredients: {
      tr: 'Santorini sarı bezelyesi (fava), karamelize kuru soğan, Santorini kaparisi, erken hasat zeytinyağı, limon, defne yaprağı, deniz tuzu',
      en: 'Santorini yellow split peas (fava), caramelised onion, Santorini capers, early-harvest olive oil, lemon, bay leaf, sea salt',
      el: 'Φάβα Σαντορίνης, καραμελωμένο κρεμμύδι, κάπαρη Σαντορίνης, αγουρέλαιο, λεμόνι, δάφνη, θαλασσινό αλάτι',
    },
  },
  domatokeftedes: {
    portion: g(220),
    nutrition: n(390, 7, 40, 22),
    ingredients: {
      tr: 'Santorini çeri domatesi, kuru soğan, taze nane, maydanoz, buğday unu, kabartma tozu, zeytinyağı (kızartma), deniz tuzu',
      en: 'Santorini cherry tomatoes, onion, fresh mint, parsley, wheat flour, baking powder, olive oil (for frying), sea salt',
      el: 'Ντοματάκια Σαντορίνης, κρεμμύδι, φρέσκος δυόσμος, μαϊντανός, αλεύρι σίτου, μπέικιν πάουντερ, ελαιόλαδο (τηγάνισμα), θαλασσινό αλάτι',
    },
  },
  melitzanosalata: {
    portion: g(180),
    nutrition: n(210, 3, 14, 16),
    ingredients: {
      tr: 'Közlenmiş patlıcan, sarımsak, kırmızı şarap sirkesi, maydanoz, zeytinyağı, limon, deniz tuzu',
      en: 'Fire-roasted aubergine, garlic, red wine vinegar, parsley, olive oil, lemon, sea salt',
      el: 'Ψητή μελιτζάνα, σκόρδο, ξίδι από κόκκινο κρασί, μαϊντανός, ελαιόλαδο, λεμόνι, θαλασσινό αλάτι',
    },
  },
  tirokafteri: {
    portion: g(150),
    nutrition: n(330, 14, 7, 27),
    ingredients: {
      tr: 'Beyaz peynir (feta), közlenmiş kırmızı biber, pul biber, zeytinyağı, süzme yoğurt, limon',
      en: 'Feta, roasted red pepper, chilli flakes, olive oil, strained yoghurt, lemon',
      el: 'Φέτα, ψητή κόκκινη πιπεριά, νιφάδες τσίλι, ελαιόλαδο, στραγγιστό γιαούρτι, λεμόνι',
    },
  },
  'white-taramosalata': {
    portion: g(150),
    nutrition: n(460, 7, 16, 41),
    ingredients: {
      tr: 'Beyaz balık yumurtası (tarama), bayat beyaz ekmek, kuru soğan, limon, zeytinyağı, ayçiçek yağı',
      en: 'White fish roe (tarama), day-old white bread, onion, lemon, olive oil, sunflower oil',
      el: 'Λευκός ταραμάς, μπαγιάτικο άσπρο ψωμί, κρεμμύδι, λεμόνι, ελαιόλαδο, ηλιέλαιο',
    },
  },
  'graviera-saganaki': {
    portion: g(150),
    nutrition: n(520, 28, 18, 37),
    ingredients: {
      tr: 'Girit graviera peyniri, buğday unu, Santorini kekik balı, susam, zeytinyağı, limon',
      en: 'Cretan graviera cheese, wheat flour, Santorini thyme honey, sesame seeds, olive oil, lemon',
      el: 'Γραβιέρα Κρήτης, αλεύρι σίτου, θυμαρίσιο μέλι Σαντορίνης, σουσάμι, ελαιόλαδο, λεμόνι',
    },
  },
  'chargrilled-octopus': {
    portion: g(280),
    nutrition: n(410, 44, 18, 17),
    ingredients: {
      tr: 'Ahtapot, fava kreması (sarı bezelye, zeytinyağı), kapari yaprağı, kırmızı şarap sirkesi, zeytinyağı, kekik, limon',
      en: 'Octopus, fava cream (yellow split peas, olive oil), caper leaves, red wine vinegar, olive oil, oregano, lemon',
      el: 'Χταπόδι, κρέμα φάβας (φάβα, ελαιόλαδο), καπαρόφυλλα, ξίδι από κόκκινο κρασί, ελαιόλαδο, ρίγανη, λεμόνι',
    },
  },

  /* ---------------------------------------------------------- salads */
  horiatiki: {
    portion: g(380),
    nutrition: n(420, 15, 14, 34),
    ingredients: {
      tr: 'Domates, salatalık, kırmızı soğan, yeşil biber, Kalamata zeytini, Santorini kaparisi, beyaz peynir (feta), zeytinyağı, kekik',
      en: 'Tomato, cucumber, red onion, green pepper, Kalamata olives, Santorini capers, feta, olive oil, oregano',
      el: 'Ντομάτα, αγγούρι, κόκκινο κρεμμύδι, πράσινη πιπεριά, ελιές Καλαμών, κάπαρη Σαντορίνης, φέτα, ελαιόλαδο, ρίγανη',
    },
  },
  'santorinian-salad': {
    portion: g(330),
    nutrition: n(440, 15, 42, 23),
    ingredients: {
      tr: 'Arpa peksimeti, çeri domates, chloro keçi peyniri, kapari, kritamo (deniz rezenesi), kırmızı soğan, zeytinyağı, kekik',
      en: 'Barley rusk, cherry tomatoes, chloro goat’s cheese, capers, kritamo (rock samphire), red onion, olive oil, oregano',
      el: 'Κριθαροκουλούρα, ντοματίνια, χλωρό τυρί, κάπαρη, κρίταμο, κόκκινο κρεμμύδι, ελαιόλαδο, ρίγανη',
    },
  },

  /* ---------------------------------------------------- from the sea */
  'saffron-seafood-kritharaki': {
    portion: g(450),
    nutrition: n(690, 42, 82, 19),
    ingredients: {
      tr: 'Arpa şehriye (kritharaki), Kozani safranı, karides, midye, kalamar, balık suyu, kereviz sapı, domates, beyaz şarap, tereyağı, zeytinyağı',
      en: 'Orzo (kritharaki), Kozani saffron, prawns, mussels, squid, fish stock, celery, tomato, white wine, butter, olive oil',
      el: 'Κριθαράκι, κρόκος Κοζάνης, γαρίδες, μύδια, καλαμάρι, ζωμός ψαριού, σέλινο, ντομάτα, λευκό κρασί, βούτυρο, ελαιόλαδο',
    },
  },
  'prawn-saganaki': {
    portion: g(350),
    nutrition: n(420, 36, 14, 24),
    ingredients: {
      tr: 'Karides, domates, beyaz peynir (feta), uzo, pul biber, sarımsak, kuru soğan, maydanoz, zeytinyağı',
      en: 'Prawns, tomato, feta, ouzo, chilli flakes, garlic, onion, parsley, olive oil',
      el: 'Γαρίδες, ντομάτα, φέτα, ούζο, νιφάδες τσίλι, σκόρδο, κρεμμύδι, μαϊντανός, ελαιόλαδο',
    },
  },
  'sea-bass-ladolemono': {
    portion: g(450),
    nutrition: n(480, 46, 6, 30),
    ingredients: {
      tr: 'Bütün levrek, zeytinyağı-limon sosu (ladolemono), mevsim yabani otları (horta), kekik, deniz tuzu',
      en: 'Whole sea bass, olive oil and lemon dressing (ladolemono), seasonal wild greens (horta), oregano, sea salt',
      el: 'Ολόκληρο λαβράκι, λαδολέμονο, εποχιακά χόρτα, ρίγανη, θαλασσινό αλάτι',
    },
  },

  /* --------------------------------------------------- from the fire */
  'lamb-kleftiko': {
    portion: g(500),
    nutrition: n(890, 55, 48, 52),
    ingredients: {
      tr: 'Kuzu but, safranlı patates, sarımsak, kefalotiri peyniri, domates, kekik, limon, zeytinyağı, defne yaprağı',
      en: 'Leg of lamb, saffron potatoes, garlic, kefalotyri cheese, tomato, oregano, lemon, olive oil, bay leaf',
      el: 'Μπούτι αρνιού, πατάτες με κρόκο, σκόρδο, κεφαλοτύρι, ντομάτα, ρίγανη, λεμόνι, ελαιόλαδο, δάφνη',
    },
  },
  moussaka: {
    portion: g(400),
    nutrition: n(680, 30, 40, 44),
    ingredients: {
      tr: 'Patlıcan, patates, dana kıyma, domates, kuru soğan, kırmızı şarap, tarçın, beşamel (süt, tereyağı, buğday unu, yumurta), kefalotiri peyniri',
      en: 'Aubergine, potato, minced beef, tomato, onion, red wine, cinnamon, béchamel (milk, butter, wheat flour, egg), kefalotyri cheese',
      el: 'Μελιτζάνα, πατάτα, μοσχαρίσιος κιμάς, ντομάτα, κρεμμύδι, κόκκινο κρασί, κανέλα, μπεσαμέλ (γάλα, βούτυρο, αλεύρι σίτου, αυγό), κεφαλοτύρι',
    },
  },
  'soutzoukakia-smyrneika': {
    portion: g(420),
    nutrition: n(720, 32, 68, 34),
    ingredients: {
      tr: 'Dana kıyma, kimyon, sarımsak, galeta unu, yumurta, domates sosu, kırmızı şarap, tereyağlı pirinç pilavı, maydanoz',
      en: 'Minced beef, cumin, garlic, breadcrumbs, egg, tomato sauce, red wine, buttered rice pilaf, parsley',
      el: 'Μοσχαρίσιος κιμάς, κύμινο, σκόρδο, φρυγανιά, αυγό, σάλτσα ντομάτας, κόκκινο κρασί, πιλάφι με βούτυρο, μαϊντανός',
    },
  },
  gemista: {
    portion: g(450),
    nutrition: n(520, 9, 78, 19),
    ingredients: {
      tr: 'Domates, yeşil biber, pirinç, kuş üzümü, taze nane, maydanoz, dereotu, kuru soğan, patates, zeytinyağı',
      en: 'Tomatoes, green peppers, rice, currants, fresh mint, parsley, dill, onion, potatoes, olive oil',
      el: 'Ντομάτες, πράσινες πιπεριές, ρύζι, σταφίδες κορινθιακές, φρέσκος δυόσμος, μαϊντανός, άνηθος, κρεμμύδι, πατάτες, ελαιόλαδο',
    },
  },

  /* --------------------------------------------------------- desserts */
  'krokos-zerde': {
    portion: g(200),
    nutrition: n(290, 4, 58, 5),
    ingredients: {
      tr: 'Pirinç, safran, şeker, nişasta, gül suyu, nar taneleri, Antep fıstığı',
      en: 'Rice, saffron, sugar, starch, rose water, pomegranate seeds, pistachios',
      el: 'Ρύζι, κρόκος, ζάχαρη, άμυλο, ροδόνερο, σπόροι ροδιού, φιστίκια Αιγίνης',
    },
  },
  loukoumades: {
    portion: g(180),
    nutrition: n(560, 8, 80, 23),
    ingredients: {
      tr: 'Buğday unu, maya, kekik balı, tarçın, ceviz, ayçiçek yağı (kızartma)',
      en: 'Wheat flour, yeast, thyme honey, cinnamon, walnuts, sunflower oil (for frying)',
      el: 'Αλεύρι σίτου, μαγιά, θυμαρίσιο μέλι, κανέλα, καρύδια, ηλιέλαιο (τηγάνισμα)',
    },
  },
  portokalopita: {
    portion: g(180),
    nutrition: n(520, 9, 66, 24),
    ingredients: {
      tr: 'Kurutulmuş yufka, portakal, yumurta, yoğurt, şeker, ayçiçek yağı, kabartma tozu, portakal şurubu; yanında süzme yoğurt',
      en: 'Dried filo pastry, orange, eggs, yoghurt, sugar, sunflower oil, baking powder, orange syrup; served with strained yoghurt',
      el: 'Αποξηραμένο φύλλο, πορτοκάλι, αυγά, γιαούρτι, ζάχαρη, ηλιέλαιο, μπέικιν πάουντερ, σιρόπι πορτοκαλιού· με στραγγιστό γιαούρτι',
    },
  },
  'yoghurt-honey-walnuts': {
    portion: g(220),
    nutrition: n(450, 14, 38, 28),
    ingredients: {
      tr: 'Süzme koyun yoğurdu, Santorini kekik balı, ceviz',
      en: 'Strained sheep’s yoghurt, Santorini thyme honey, walnuts',
      el: 'Στραγγιστό πρόβειο γιαούρτι, θυμαρίσιο μέλι Σαντορίνης, καρύδια',
    },
  },

  /* ------------------------------------------------------ soft drinks */
  'saffron-lemonade': {
    portion: ml(330),
    nutrition: n(130, 0, 33, 0),
    ingredients: {
      tr: 'Taze sıkılmış limon, safran şurubu (şeker, su, safran), taze nane, buz',
      en: 'Freshly squeezed lemon, saffron syrup (sugar, water, saffron), fresh mint, ice',
      el: 'Φρεσκοστυμμένο λεμόνι, σιρόπι κρόκου (ζάχαρη, νερό, κρόκος), φρέσκος δυόσμος, πάγος',
    },
  },
  vyssinada: {
    portion: ml(330),
    nutrition: n(120, 0, 30, 0),
    ingredients: {
      tr: 'Ev yapımı vişne şurubu (vişne, şeker), soğuk maden suyu, buz',
      en: 'House sour-cherry syrup (sour cherries, sugar), chilled sparkling water, ice',
      el: 'Σπιτικό σιρόπι βύσσινο (βύσσινα, ζάχαρη), παγωμένο ανθρακούχο νερό, πάγος',
    },
  },
  'greek-mountain-tea': {
    portion: ml(300),
    nutrition: n(65, 0, 17, 0),
    ingredients: {
      tr: 'Yunan dağ çayı (sideritis) demlemesi; yanında kekik balı',
      en: 'Greek mountain tea (sideritis) infusion; thyme honey on the side',
      el: 'Αφέψημα τσαγιού του βουνού (σιδερίτης)· θυμαρίσιο μέλι στο πλάι',
    },
  },
};
