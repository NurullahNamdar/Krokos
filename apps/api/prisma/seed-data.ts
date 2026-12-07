import type { Allergen, DietaryTag, LocalizedText } from '@krokos/shared';

/**
 * KROKOS opening menu (TR / EN / EL).
 *
 * Santorini's volcanic-soil kitchen — fava, domatokeftedes, chloro, kritamo —
 * cooked with Anatolian early-harvest olive oil and spice, plus the recipes both
 * Aegean shores claim as their own (soutzoukakia from Smyrna, zerde, vyssinada).
 * Saffron (κρόκος) runs through the signatures, after the saffron gatherers of
 * the Akrotiri frescoes.
 *
 * Prices are kuruş and include VAT. Allergens follow the 14 declarable
 * allergens of EU 1169/2011 / Türk Gıda Kodeksi. This file is pure data: the
 * unit tests validate every entry against the same Zod schemas the admin API
 * uses, so the seed can never insert something the API would reject.
 */

export interface SeedMenuItem {
  readonly slug: string;
  readonly name: LocalizedText;
  readonly description: LocalizedText;
  readonly priceMinor: number;
  readonly allergens: readonly Allergen[];
  readonly dietaryTags: readonly DietaryTag[];
  readonly isSignature?: boolean;
}

/**
 * Every dish ships with a photo: `apps/web/public/images/menu/<slug>.webp`
 * (sources and licences in that folder's credits.html).
 */
export function seedMenuImageUrl(slug: string): string {
  return `/images/menu/${slug}.webp`;
}

export interface SeedMenuCategory {
  readonly slug: string;
  readonly name: LocalizedText;
  readonly description: LocalizedText | null;
  readonly items: readonly SeedMenuItem[];
}

export const SEED_MENU: readonly SeedMenuCategory[] = [
  {
    slug: 'meze',
    name: { tr: 'Mezeler', en: 'Meze', el: 'Μεζέδες' },
    description: {
      tr: 'Paylaşmak için soğuk ve sıcak mezeler; Anadolu’nun erken hasat zeytinyağıyla.',
      en: 'Cold and warm plates to share, finished with early-harvest Anatolian olive oil.',
      el: 'Κρύοι και ζεστοί μεζέδες για μοίρασμα, με αγουρέλαιο από την Ανατολία.',
    },
    items: [
      {
        slug: 'santorini-fava',
        name: { tr: 'Santorini Favası', en: 'Santorini Fava', el: 'Φάβα Σαντορίνης' },
        description: {
          tr: 'Santorini’nin volkanik toprağında yetişen sarı bezelye püresi; karamelize soğan, kapari ve erken hasat zeytinyağı.',
          en: 'Purée of yellow split peas grown in Santorini’s volcanic soil, with caramelised onion, capers and early-harvest olive oil.',
          el: 'Βελούδινη φάβα από το ηφαιστειακό χώμα της Σαντορίνης, με καραμελωμένα κρεμμύδια, κάπαρη και αγουρέλαιο.',
        },
        priceMinor: 38_000,
        allergens: [],
        dietaryTags: ['VEGAN', 'GLUTEN_FREE'],
        isSignature: true,
      },
      {
        slug: 'domatokeftedes',
        name: { tr: 'Domates Köftesi', en: 'Santorini Tomato Fritters', el: 'Ντοματοκεφτέδες' },
        description: {
          tr: 'Santorini’nin küçük ve tatlı domatesleri; nane ve soğanla yoğrulup kızartılan çıtır köfteler.',
          en: 'Crisp fritters of Santorini’s small, sweet tomatoes with mint and onion.',
          el: 'Τραγανοί ντοματοκεφτέδες με τα μικρά γλυκά ντοματάκια της Σαντορίνης, δυόσμο και κρεμμύδι.',
        },
        priceMinor: 36_000,
        allergens: ['GLUTEN'],
        dietaryTags: ['VEGAN'],
      },
      {
        slug: 'melitzanosalata',
        name: { tr: 'Közlenmiş Patlıcan', en: 'Smoked Aubergine', el: 'Μελιτζανοσαλάτα' },
        description: {
          tr: 'Közde isli patlıcan, sarımsak, kırmızı şarap sirkesi ve maydanoz.',
          en: 'Fire-smoked aubergine with garlic, red wine vinegar and parsley.',
          el: 'Καπνιστή μελιτζάνα στα κάρβουνα με σκόρδο, κόκκινο ξίδι και μαϊντανό.',
        },
        priceMinor: 32_000,
        allergens: ['SULPHITES'],
        dietaryTags: ['VEGAN', 'GLUTEN_FREE'],
      },
      {
        slug: 'tirokafteri',
        name: { tr: 'Tirokafteri', en: 'Spicy Feta Dip', el: 'Τυροκαυτερή' },
        description: {
          tr: 'Közlenmiş kırmızı biber ve pul biberle çırpılmış beyaz peynir.',
          en: 'Whipped feta with roasted red pepper and chilli flakes.',
          el: 'Χτυπητή φέτα με ψητή κόκκινη πιπεριά και καυτερό πιπέρι.',
        },
        priceMinor: 34_000,
        allergens: ['MILK'],
        dietaryTags: ['VEGETARIAN', 'GLUTEN_FREE', 'SPICY'],
      },
      {
        slug: 'white-taramosalata',
        name: { tr: 'Beyaz Tarama', en: 'White Taramosalata', el: 'Λευκή ταραμοσαλάτα' },
        description: {
          tr: 'Beyaz balık yumurtası, limon ve zeytinyağıyla çırpılmış hafif tarama.',
          en: 'Light, whipped white fish roe with lemon and olive oil.',
          el: 'Αφράτη λευκή ταραμοσαλάτα με λεμόνι και ελαιόλαδο.',
        },
        priceMinor: 36_000,
        allergens: ['FISH', 'GLUTEN'],
        dietaryTags: [],
      },
      {
        slug: 'graviera-saganaki',
        name: { tr: 'Graviera Saganaki', en: 'Graviera Saganaki', el: 'Σαγανάκι γραβιέρας' },
        description: {
          tr: 'Tavada kızartılmış Girit graviera peyniri, Santorini kekik balı ve susam.',
          en: 'Pan-fried Cretan graviera with Santorini thyme honey and sesame.',
          el: 'Γραβιέρα Κρήτης στο τηγάνι με θυμαρίσιο μέλι Σαντορίνης και σουσάμι.',
        },
        priceMinor: 42_000,
        allergens: ['MILK', 'GLUTEN', 'SESAME'],
        dietaryTags: ['VEGETARIAN'],
      },
      {
        slug: 'chargrilled-octopus',
        name: {
          tr: 'Kömür Ateşinde Ahtapot',
          en: 'Chargrilled Octopus',
          el: 'Χταπόδι στα κάρβουνα',
        },
        description: {
          tr: 'Kömür ateşinde ahtapot, fava kreması, kapari yaprağı ve kırmızı şarap sirkesi.',
          en: 'Octopus over charcoal with fava cream, caper leaves and red wine vinegar.',
          el: 'Χταπόδι στα κάρβουνα με κρέμα φάβας, καπαρόφυλλα και κόκκινο ξίδι.',
        },
        priceMinor: 78_000,
        allergens: ['MOLLUSCS', 'SULPHITES'],
        dietaryTags: ['GLUTEN_FREE'],
      },
    ],
  },
  {
    slug: 'salads',
    name: { tr: 'Salatalar', en: 'Salads', el: 'Σαλάτες' },
    description: null,
    items: [
      {
        slug: 'horiatiki',
        name: { tr: 'Köy Salatası', en: 'Horiatiki', el: 'Χωριάτικη' },
        description: {
          tr: 'Domates, salatalık, kırmızı soğan, Kalamata zeytini, Santorini kaparisi ve kalın dilim beyaz peynir.',
          en: 'Tomato, cucumber, red onion, Kalamata olives, Santorini capers and a thick slab of feta.',
          el: 'Ντομάτα, αγγούρι, κόκκινο κρεμμύδι, ελιές Καλαμών, κάπαρη Σαντορίνης και μια γενναία φέτα.',
        },
        priceMinor: 42_000,
        allergens: ['MILK'],
        dietaryTags: ['VEGETARIAN', 'GLUTEN_FREE'],
      },
      {
        slug: 'santorinian-salad',
        name: { tr: 'Santorini Salatası', en: 'Santorinian Salad', el: 'Σαντορινιά σαλάτα' },
        description: {
          tr: 'Arpa peksimeti, çeri domates, chloro keçi peyniri, kapari ve kritamo (deniz rezenesi).',
          en: 'Barley rusk, cherry tomatoes, chloro goat’s cheese, capers and kritamo (rock samphire).',
          el: 'Κριθαροκουλούρα, ντοματίνια, χλωρό τυρί, κάπαρη και κρίταμο.',
        },
        priceMinor: 46_000,
        allergens: ['GLUTEN', 'MILK'],
        dietaryTags: ['VEGETARIAN'],
      },
    ],
  },
  {
    slug: 'from-the-sea',
    name: { tr: 'Denizden', en: 'From the Sea', el: 'Θαλασσινά' },
    description: {
      tr: 'Ege kıyılarından günün avına göre değişir.',
      en: 'Changes with the day’s catch from the Aegean shores.',
      el: 'Αλλάζει με την ψαριά της ημέρας από τις ακτές του Αιγαίου.',
    },
    items: [
      {
        slug: 'saffron-seafood-kritharaki',
        name: {
          tr: 'Safranlı Deniz Mahsullü Kritharaki',
          en: 'Saffron Seafood Kritharaki',
          el: 'Κριθαράκι θαλασσινών με κρόκο',
        },
        description: {
          tr: 'Kozani safranıyla demlenmiş arpa şehriye; karides, midye ve kalamar. Adımızı aldığımız yemek.',
          en: 'Orzo steeped in Kozani saffron with prawns, mussels and squid. The dish our name comes from.',
          el: 'Κριθαράκι με κρόκο Κοζάνης, γαρίδες, μύδια και καλαμάρι. Το πιάτο που μας έδωσε το όνομα.',
        },
        priceMinor: 112_000,
        allergens: ['GLUTEN', 'CRUSTACEANS', 'MOLLUSCS', 'FISH', 'CELERY', 'MILK', 'SULPHITES'],
        dietaryTags: [],
        isSignature: true,
      },
      {
        slug: 'prawn-saganaki',
        name: { tr: 'Karides Saganaki', en: 'Prawn Saganaki', el: 'Γαρίδες σαγανάκι' },
        description: {
          tr: 'Domates, beyaz peynir, uzo ve pul biberle tavada karides.',
          en: 'Prawns cooked with tomato, feta, ouzo and chilli.',
          el: 'Γαρίδες στο τηγάνι με ντομάτα, φέτα, ούζο και καυτερή πιπεριά.',
        },
        priceMinor: 89_000,
        allergens: ['CRUSTACEANS', 'MILK'],
        dietaryTags: ['GLUTEN_FREE', 'SPICY'],
      },
      {
        slug: 'sea-bass-ladolemono',
        name: {
          tr: 'Izgara Levrek, Ladolemono',
          en: 'Grilled Sea Bass, Ladolemono',
          el: 'Λαβράκι σχάρας με λαδολέμονο',
        },
        description: {
          tr: 'Bütün levrek, zeytinyağı-limon sosu ve mevsimin yabani otları.',
          en: 'Whole sea bass with an olive oil and lemon dressing and wild seasonal greens.',
          el: 'Ολόκληρο λαβράκι με λαδολέμονο και χόρτα εποχής.',
        },
        priceMinor: 98_000,
        allergens: ['FISH'],
        dietaryTags: ['GLUTEN_FREE'],
      },
    ],
  },
  {
    slug: 'from-the-fire',
    name: { tr: 'Ateşten', en: 'From the Fire', el: 'Από τη φωτιά' },
    description: {
      tr: 'Ağır ateşte, sabırla.',
      en: 'Slow fire and patience.',
      el: 'Σιγανή φωτιά και υπομονή.',
    },
    items: [
      {
        slug: 'lamb-kleftiko',
        name: { tr: 'Kuzu Kleftiko', en: 'Lamb Kleftiko', el: 'Αρνί κλέφτικο' },
        description: {
          tr: 'Yağlı kâğıtta yedi saat ağır ateşte pişen kuzu; safranlı patates, sarımsak ve kefalotiri.',
          en: 'Lamb slow-cooked in parchment for seven hours with saffron potatoes, garlic and kefalotyri.',
          el: 'Αρνί σιγοψημένο σε λαδόκολλα για επτά ώρες, με πατάτες με κρόκο, σκόρδο και κεφαλοτύρι.',
        },
        priceMinor: 125_000,
        allergens: ['MILK'],
        dietaryTags: ['GLUTEN_FREE'],
        isSignature: true,
      },
      {
        slug: 'moussaka',
        name: { tr: 'Musakka', en: 'Moussaka', el: 'Μουσακάς' },
        description: {
          tr: 'Patlıcan, patates, tarçınlı dana kıyma ve fırınlanmış beşamel.',
          en: 'Aubergine, potato, cinnamon-spiced beef and baked béchamel.',
          el: 'Μελιτζάνα, πατάτα, κιμάς με κανέλα και ψημένη μπεσαμέλ.',
        },
        priceMinor: 72_000,
        allergens: ['GLUTEN', 'MILK', 'EGGS', 'SULPHITES'],
        dietaryTags: [],
      },
      {
        slug: 'soutzoukakia-smyrneika',
        name: { tr: 'İzmir Köfte', en: 'Soutzoukakia Smyrneika', el: 'Σουτζουκάκια σμυρνέικα' },
        description: {
          tr: 'Kimyonlu köfteler, domates sosu ve tereyağlı pilav; Ege’nin iki yakasının ortak tarifi.',
          en: 'Cumin meatballs in tomato sauce with buttered rice — a Smyrna recipe loved on both Aegean shores.',
          el: 'Σουτζουκάκια με κύμινο σε σάλτσα ντομάτας με βουτυρένιο πιλάφι — συνταγή της Σμύρνης.',
        },
        priceMinor: 68_000,
        allergens: ['GLUTEN', 'EGGS', 'MILK', 'SULPHITES'],
        dietaryTags: [],
      },
      {
        slug: 'gemista',
        name: { tr: 'Gemista', en: 'Gemista', el: 'Γεμιστά' },
        description: {
          tr: 'Pirinç, taze otlar ve kuş üzümüyle doldurulmuş domates ve biber; fırında patatesle.',
          en: 'Tomatoes and peppers stuffed with rice, fresh herbs and currants, baked with potatoes.',
          el: 'Ντομάτες και πιπεριές γεμιστές με ρύζι, μυρωδικά και σταφίδα, με πατάτες στον φούρνο.',
        },
        priceMinor: 56_000,
        allergens: [],
        dietaryTags: ['VEGAN', 'GLUTEN_FREE'],
      },
    ],
  },
  {
    slug: 'desserts',
    name: { tr: 'Tatlılar', en: 'Desserts', el: 'Γλυκά' },
    description: null,
    items: [
      {
        slug: 'krokos-zerde',
        name: { tr: 'Krokos Zerde', en: 'Krokos Saffron Pudding', el: 'Ζερντές με κρόκο' },
        description: {
          tr: 'Safranlı pirinç tatlısı, nar taneleri ve Antep fıstığı; Anadolu’nun zerdesi Akrotiri’nin freskleriyle buluşuyor.',
          en: 'Saffron rice pudding with pomegranate and pistachio — Anatolian zerde meets the frescoes of Akrotiri.',
          el: 'Γλυκό ρυζιού με κρόκο, ρόδι και φιστίκι — το ανατολίτικο ζερντέ συναντά τις τοιχογραφίες του Ακρωτηρίου.',
        },
        priceMinor: 34_000,
        allergens: ['TREE_NUTS'],
        dietaryTags: ['VEGAN', 'GLUTEN_FREE'],
        isSignature: true,
      },
      {
        slug: 'loukoumades',
        name: { tr: 'Lokma', en: 'Loukoumades', el: 'Λουκουμάδες' },
        description: {
          tr: 'Sıcak lokmalar, kekik balı, tarçın ve ceviz.',
          en: 'Hot honey puffs with thyme honey, cinnamon and walnuts.',
          el: 'Ζεστοί λουκουμάδες με θυμαρίσιο μέλι, κανέλα και καρύδι.',
        },
        priceMinor: 32_000,
        allergens: ['GLUTEN', 'TREE_NUTS'],
        dietaryTags: ['VEGETARIAN'],
      },
      {
        slug: 'portokalopita',
        name: { tr: 'Portakallı Yufka Keki', en: 'Portokalopita', el: 'Πορτοκαλόπιτα' },
        description: {
          tr: 'Kurutulmuş yufkayla yapılan şerbetli portakal keki, süzme yoğurtla.',
          en: 'Syrup-soaked orange filo cake with strained yoghurt.',
          el: 'Σιροπιαστή πορτοκαλόπιτα με στραγγιστό γιαούρτι.',
        },
        priceMinor: 36_000,
        allergens: ['GLUTEN', 'EGGS', 'MILK'],
        dietaryTags: ['VEGETARIAN'],
      },
      {
        slug: 'yoghurt-honey-walnuts',
        name: {
          tr: 'Ballı Cevizli Yoğurt',
          en: 'Yoghurt, Honey & Walnuts',
          el: 'Γιαούρτι με μέλι και καρύδια',
        },
        description: {
          tr: 'Süzme koyun yoğurdu, Santorini kekik balı ve ceviz.',
          en: 'Strained sheep’s yoghurt, Santorini thyme honey and walnuts.',
          el: 'Στραγγιστό πρόβειο γιαούρτι, θυμαρίσιο μέλι Σαντορίνης και καρύδια.',
        },
        priceMinor: 29_000,
        allergens: ['MILK', 'TREE_NUTS'],
        dietaryTags: ['VEGETARIAN', 'GLUTEN_FREE'],
      },
    ],
  },
  {
    slug: 'soft-drinks',
    name: { tr: 'Alkolsüz İçecekler', en: 'Soft Drinks', el: 'Αναψυκτικά' },
    description: null,
    items: [
      {
        slug: 'saffron-lemonade',
        name: { tr: 'Safranlı Limonata', en: 'Saffron Lemonade', el: 'Λεμονάδα με κρόκο' },
        description: {
          tr: 'Taze sıkılmış limon, safran şurubu ve nane.',
          en: 'Freshly squeezed lemon, saffron syrup and mint.',
          el: 'Φρεσκοστυμμένο λεμόνι, σιρόπι κρόκου και δυόσμος.',
        },
        priceMinor: 16_000,
        allergens: [],
        dietaryTags: ['VEGAN', 'GLUTEN_FREE'],
        isSignature: true,
      },
      {
        slug: 'vyssinada',
        name: { tr: 'Vişne Şerbeti', en: 'Sour Cherry Vyssinada', el: 'Βυσσινάδα' },
        description: {
          tr: 'Ev yapımı vişne şurubu, soğuk maden suyuyla.',
          en: 'House sour-cherry syrup topped with chilled sparkling water.',
          el: 'Σπιτική βυσσινάδα με παγωμένο ανθρακούχο νερό.',
        },
        priceMinor: 15_000,
        allergens: [],
        dietaryTags: ['VEGAN', 'GLUTEN_FREE'],
      },
      {
        slug: 'greek-mountain-tea',
        name: { tr: 'Dağ Çayı', en: 'Greek Mountain Tea', el: 'Τσάι του βουνού' },
        description: {
          tr: 'Yunan dağ çayı (sideritis), kekik balıyla.',
          en: 'Greek mountain tea (sideritis), served with thyme honey.',
          el: 'Τσάι του βουνού (σιδερίτης), με θυμαρίσιο μέλι.',
        },
        priceMinor: 14_000,
        allergens: [],
        dietaryTags: ['VEGETARIAN', 'GLUTEN_FREE'],
      },
    ],
  },
];
