/**
 * Handcrafted square studio-style SVG product visuals encoded as reliable data URIs.
 * Designed to harmonize seamlessly with our studio grocery photography on warm alabaster stone backdrops,
 * ensuring zero broken external image links while staying lightweight and offline-capable.
 */

function encodeSvg(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

interface StudioArtConfig {
  bgTop: string;
  bgBottom: string;
  accent: string;
  titleEn: string;
  subtitle: string;
  illustration: string;
}

function makeStudioProductSvg(cfg: StudioArtConfig): string {
  return encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${cfg.bgTop}"/>
          <stop offset="100%" stop-color="${cfg.bgBottom}"/>
        </linearGradient>
        <radialGradient id="shadow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#292524" stop-opacity="0.14"/>
          <stop offset="100%" stop-color="#292524" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="400" height="400" fill="url(#bg)"/>
      <!-- Soft tabletop horizon -->
      <rect x="0" y="292" width="400" height="108" fill="#EAE6DC" fill-opacity="0.55"/>
      <line x1="0" y1="292" x2="400" y2="292" stroke="#D6D1C4" stroke-width="1"/>
      <!-- Soft grounded shadow -->
      <ellipse cx="200" cy="306" rx="115" ry="20" fill="url(#shadow)"/>
      ${cfg.illustration}
      <!-- Subtle retail stamp at bottom -->
      <text x="200" y="356" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="700" letter-spacing="1.2" fill="#44403C">${cfg.titleEn.toUpperCase()}</text>
      <text x="200" y="376" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="500" fill="#78716C">${cfg.subtitle}</text>
    </svg>
  `);
}

function bowlArt(fillMain: string, fillDark: string, grainDots: string): string {
  return `
    <!-- Ceramic bowl with mound of staple -->
    <ellipse cx="200" cy="186" rx="102" ry="44" fill="${fillMain}"/>
    <path d="M104 186 Q200 105 296 186 Z" fill="${fillMain}"/>
    <path d="M118 184 Q200 124 282 184 Z" fill="${fillDark}" fill-opacity="0.28"/>
    ${grainDots}
    <!-- Matte white ceramic bowl body -->
    <path d="M94 184 C94 268, 134 300, 200 300 C266 300, 306 268, 306 184 Z" fill="#FFFFFF" stroke="#E7E5E4" stroke-width="3"/>
    <path d="M112 222 C136 276, 264 276, 288 222 C264 290, 136 290, 112 222 Z" fill="#F5F5F4"/>
    <ellipse cx="200" cy="184" rx="106" ry="18" fill="none" stroke="#E7E5E4" stroke-width="3"/>
    <!-- Wooden scoop handle -->
    <path d="M254 156 L306 112 C312 107, 322 115, 316 122 L264 166 Z" fill="#A16207" stroke="#713F12" stroke-width="2"/>
  `;
}

function pouchArt(bagColor: string, labelBg: string, stripeColor: string, badgeText: string): string {
  return `
    <!-- Standing kirana retail pouch -->
    <path d="M126 88 L274 88 L286 294 C286 302, 278 308, 268 308 L132 308 C122 308, 114 302, 114 294 Z" fill="${bagColor}" stroke="#D6D3D1" stroke-width="2"/>
    <!-- Top crimp seal -->
    <rect x="124" y="76" width="152" height="18" rx="4" fill="${stripeColor}"/>
    <line x1="126" y1="85" x2="274" y2="85" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="6 4"/>
    <!-- Front label card -->
    <rect x="136" y="132" width="128" height="122" rx="10" fill="${labelBg}"/>
    <rect x="136" y="132" width="128" height="24" rx="10" fill="${stripeColor}"/>
    <rect x="136" y="146" width="128" height="10" fill="${stripeColor}"/>
    <text x="200" y="198" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" font-weight="800" fill="#1C1917">${badgeText}</text>
    <rect x="164" y="214" width="72" height="5" rx="2.5" fill="${stripeColor}" fill-opacity="0.65"/>
    <rect x="176" y="228" width="48" height="4" rx="2" fill="#A8A29E"/>
    <!-- Subtle highlight fold -->
    <path d="M132 98 L142 296" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="6" stroke-linecap="round"/>
  `;
}

function bottleArt(liquidColor: string, capColor: string, labelText: string): string {
  return `
    <!-- Clean retail glass/PET bottle -->
    <rect x="176" y="64" width="48" height="24" rx="5" fill="${capColor}"/>
    <path d="M180 88 L220 88 L226 124 C244 134, 254 152, 254 176 L254 292 C254 302, 246 308, 236 308 L164 308 C154 308, 146 302, 146 292 L146 176 C146 152, 156 134, 174 124 Z" fill="${liquidColor}" stroke="#D6D3D1" stroke-width="2.5"/>
    <!-- Glass specular highlight -->
    <rect x="158" y="164" width="12" height="122" rx="6" fill="#FFFFFF" fill-opacity="0.45"/>
    <!-- Crisp cream label -->
    <rect x="150" y="176" width="100" height="84" rx="6" fill="#FFFBEB" stroke="#E7E5E4" stroke-width="1.5"/>
    <rect x="150" y="176" width="100" height="16" rx="6" fill="${capColor}"/>
    <text x="200" y="222" text-anchor="middle" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="#1C1917">${labelText}</text>
    <rect x="172" y="236" width="56" height="4" rx="2" fill="#D97706" fill-opacity="0.5"/>
  `;
}

export const PRODUCT_ART = {
  basmatiRice: makeStudioProductSvg({
    bgTop: '#FAF8F3',
    bgBottom: '#F0ECE2',
    accent: '#B45309',
    titleEn: 'Aged Basmati',
    subtitle: 'Long Grain Aromatic Rice',
    illustration: pouchArt('#F5EFE4', '#FFFFFF', '#15803D', 'BASMATI'),
  }),
  sugar: makeStudioProductSvg({
    bgTop: '#F8FAFC',
    bgBottom: '#EEF2F0',
    accent: '#0F766E',
    titleEn: 'Crystal Sugar',
    subtitle: 'Fine White Cane Sugar',
    illustration: bowlArt(
      '#FFFFFF',
      '#CBD5E1',
      `<g fill="#E2E8F0"><rect x="158" y="150" width="8" height="8" rx="1" transform="rotate(15 162 154)"/><rect x="194" y="138" width="9" height="9" rx="1" transform="rotate(-12 198 142)"/><rect x="228" y="156" width="8" height="8" rx="1" transform="rotate(24 232 160)"/><rect x="176" y="166" width="7" height="7" rx="1"/><rect x="212" y="164" width="8" height="8" rx="1" transform="rotate(35 216 168)"/></g>`
    ),
  }),
  wheatFlour: makeStudioProductSvg({
    bgTop: '#FBF8F1',
    bgBottom: '#EFE8DA',
    accent: '#B45309',
    titleEn: 'Chakki Atta',
    subtitle: '100% Whole Wheat Flour',
    illustration: pouchArt('#F3E5CE', '#FFFDF8', '#92400E', 'ATTA'),
  }),
  jaggery: makeStudioProductSvg({
    bgTop: '#FCF8F2',
    bgBottom: '#F1E6D4',
    accent: '#92400E',
    titleEn: 'Pure Jaggery',
    subtitle: 'Natural Unrefined Bellam',
    illustration: `
      <!-- Rustic golden-brown jaggery blocks -->
      <path d="M126 218 L186 196 L246 218 L246 286 L186 306 L126 286 Z" fill="#B45309"/>
      <path d="M126 218 L186 196 L246 218 L186 240 Z" fill="#D97706"/>
      <path d="M186 240 L246 218 L246 286 L186 306 Z" fill="#92400E"/>
      <!-- Second stacked block -->
      <path d="M196 166 L248 148 L292 166 L292 222 L248 238 L196 222 Z" fill="#C26D1F"/>
      <path d="M196 166 L248 148 L292 166 L248 184 Z" fill="#E59A38"/>
      <path d="M248 184 L292 166 L292 222 L248 238 Z" fill="#9A4D0D"/>
      <!-- Small crumbled pieces -->
      <circle cx="114" cy="292" r="9" fill="#B45309"/>
      <circle cx="272" cy="290" r="7" fill="#D97706"/>
    `,
  }),
  poha: makeStudioProductSvg({
    bgTop: '#FAF9F5',
    bgBottom: '#EDE9DF',
    accent: '#A16207',
    titleEn: 'Thick Poha',
    subtitle: 'Cleaned Flattened Rice',
    illustration: bowlArt(
      '#F5F1E6',
      '#D6CFC0',
      `<g fill="#FFFDF7" stroke="#E5DFD2" stroke-width="1"><ellipse cx="165" cy="156" rx="10" ry="5" transform="rotate(-18 165 156)"/><ellipse cx="202" cy="144" rx="11" ry="5" transform="rotate(12 202 144)"/><ellipse cx="236" cy="160" rx="10" ry="5" transform="rotate(-8 236 160)"/><ellipse cx="184" cy="170" rx="10" ry="5" transform="rotate(20 184 170)"/><ellipse cx="218" cy="172" rx="9" ry="5" transform="rotate(-14 218 172)"/></g>`
    ),
  }),
  uradDal: makeStudioProductSvg({
    bgTop: '#FAF9F5',
    bgBottom: '#EEEDE7',
    accent: '#44403C',
    titleEn: 'Urad Dal Gota',
    subtitle: 'Premium Idli & Dosa Dal',
    illustration: bowlArt(
      '#F5F2EA',
      '#D6D3C9',
      `<g fill="#FEFDF9" stroke="#D6D3C9" stroke-width="1"><ellipse cx="166" cy="158" rx="8" ry="5"/><ellipse cx="192" cy="145" rx="8" ry="5"/><ellipse cx="218" cy="152" rx="8" ry="5"/><ellipse cx="240" cy="164" rx="8" ry="5"/><ellipse cx="180" cy="170" rx="8" ry="5"/><ellipse cx="208" cy="168" rx="8" ry="5"/></g>`
    ),
  }),
  moongDal: makeStudioProductSvg({
    bgTop: '#FCFBF4',
    bgBottom: '#F3EFE0',
    accent: '#CA8A04',
    titleEn: 'Moong Dal',
    subtitle: 'Split Yellow Pesara Pappu',
    illustration: bowlArt(
      '#FACC15',
      '#CA8A04',
      `<g fill="#FEF08A"><circle cx="162" cy="162" r="4.5"/><circle cx="182" cy="150" r="4.5"/><circle cx="204" cy="144" r="4.5"/><circle cx="226" cy="154" r="4.5"/><circle cx="244" cy="166" r="4.5"/><circle cx="176" cy="172" r="4.5"/><circle cx="198" cy="166" r="4.5"/><circle cx="220" cy="172" r="4.5"/></g>`
    ),
  }),
  chanaDal: makeStudioProductSvg({
    bgTop: '#FCF9F0',
    bgBottom: '#F2E9D5',
    accent: '#D97706',
    titleEn: 'Chana Dal',
    subtitle: 'Split Bengal Gram',
    illustration: bowlArt(
      '#F59E0B',
      '#B45309',
      `<g fill="#FDE68A"><ellipse cx="164" cy="160" rx="6.5" ry="5"/><ellipse cx="190" cy="146" rx="6.5" ry="5"/><ellipse cx="216" cy="150" rx="6.5" ry="5"/><ellipse cx="238" cy="164" rx="6.5" ry="5"/><ellipse cx="182" cy="172" rx="6.5" ry="5"/><ellipse cx="210" cy="170" rx="6.5" ry="5"/></g>`
    ),
  }),
  peanuts: makeStudioProductSvg({
    bgTop: '#FBF7F2',
    bgBottom: '#EFE5D8',
    accent: '#9A3412',
    titleEn: 'Raw Peanuts',
    subtitle: 'Bold Andhra Groundnuts',
    illustration: bowlArt(
      '#C26D4A',
      '#7C2D12',
      `<g fill="#DBA085"><ellipse cx="165" cy="158" rx="9" ry="5.5" transform="rotate(-20 165 158)"/><ellipse cx="198" cy="146" rx="9" ry="5.5" transform="rotate(14 198 146)"/><ellipse cx="230" cy="158" rx="9" ry="5.5" transform="rotate(-12 230 158)"/><ellipse cx="184" cy="170" rx="9" ry="5.5" transform="rotate(24 184 170)"/><ellipse cx="216" cy="170" rx="9" ry="5.5" transform="rotate(-16 216 170)"/></g>`
    ),
  }),
  groundnutOil: makeStudioProductSvg({
    bgTop: '#FCF9F2',
    bgBottom: '#F2EAD9',
    accent: '#B45309',
    titleEn: 'Groundnut Oil',
    subtitle: 'Pure Cold-Pressed 1L',
    illustration: bottleArt('#F59E0B', '#B45309', 'PEANUT OIL'),
  }),
  cowGhee: makeStudioProductSvg({
    bgTop: '#FDFBF3',
    bgBottom: '#F5EED8',
    accent: '#CA8A04',
    titleEn: 'Pure Cow Ghee',
    subtitle: 'Rich Aromatic Desi Ghee',
    illustration: `
      <!-- Wide-mouth glass ghee jar -->
      <rect x="136" y="106" width="128" height="24" rx="6" fill="#B45309"/>
      <rect x="142" y="130" width="116" height="10" fill="#D97706"/>
      <rect x="122" y="140" width="156" height="164" rx="22" fill="#FACC15" stroke="#EAB308" stroke-width="3"/>
      <rect x="134" y="156" width="14" height="130" rx="7" fill="#FFFFFF" fill-opacity="0.45"/>
      <!-- Jar label -->
      <rect x="132" y="182" width="136" height="78" rx="8" fill="#FFFDF5" stroke="#E5D5A8" stroke-width="2"/>
      <text x="200" y="218" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" font-weight="800" fill="#713F12">COW GHEE</text>
      <text x="200" y="240" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="#A16207">PURE DESI A2</text>
    `,
  }),
  sesameOil: makeStudioProductSvg({
    bgTop: '#FBF7F0',
    bgBottom: '#EFE4D2',
    accent: '#92400E',
    titleEn: 'Sesame Oil',
    subtitle: 'Traditional Gingelly Oil',
    illustration: bottleArt('#D97706', '#78350F', 'GINGELLY'),
  }),
  turmeric: makeStudioProductSvg({
    bgTop: '#FDFBF0',
    bgBottom: '#F5EED4',
    accent: '#CA8A04',
    titleEn: 'Turmeric Powder',
    subtitle: 'Pure Duggirala Pasupu',
    illustration: bowlArt(
      '#EAB308',
      '#A16207',
      `<path d="M138 176 Q200 112 262 176 Z" fill="#FACC15" fill-opacity="0.65"/>`
    ),
  }),
  tamarind: makeStudioProductSvg({
    bgTop: '#FAF6F2',
    bgBottom: '#ECE3DA',
    accent: '#7C2D12',
    titleEn: 'Fresh Tamarind',
    subtitle: 'Seedless Chintapandu',
    illustration: bowlArt(
      '#6B2D16',
      '#431407',
      `<path d="M142 172 C156 142, 198 136, 224 156 C244 146, 260 164, 252 178 Z" fill="#7C341A"/>`
    ),
  }),
  salt: makeStudioProductSvg({
    bgTop: '#F4F8FB',
    bgBottom: '#E6EFF5',
    accent: '#0369A1',
    titleEn: 'Iodized Salt',
    subtitle: 'Free-Flowing Cooking Salt',
    illustration: pouchArt('#EFF6FF', '#FFFFFF', '#0284C7', 'SALT 1KG'),
  }),
  masalaPack: makeStudioProductSvg({
    bgTop: '#FBF7F2',
    bgBottom: '#F0E6D8',
    accent: '#991B1B',
    titleEn: 'Masala Combo',
    subtitle: 'Coriander & Garam Masala',
    illustration: pouchArt('#FEF2F2', '#FFFDFB', '#B91C1C', 'MASALA'),
  }),
  filterCoffee: makeStudioProductSvg({
    bgTop: '#FBF6F1',
    bgBottom: '#EDE3D7',
    accent: '#78350F',
    titleEn: 'Filter Coffee',
    subtitle: '80:20 Roast & Chicory',
    illustration: pouchArt('#5C341E', '#FFFBEB', '#92400E', 'COFFEE'),
  }),
  biscuits: makeStudioProductSvg({
    bgTop: '#FCF9F2',
    bgBottom: '#F2E9D8',
    accent: '#B45309',
    titleEn: 'Tea Biscuits',
    subtitle: 'Crisp Golden Marie Pack',
    illustration: `
      <!-- Stack of golden round biscuits -->
      <ellipse cx="200" cy="272" rx="76" ry="24" fill="#B45309"/>
      <ellipse cx="200" cy="262" rx="76" ry="24" fill="#D97706"/>
      <ellipse cx="200" cy="244" rx="76" ry="24" fill="#B45309"/>
      <ellipse cx="200" cy="234" rx="76" ry="24" fill="#E59A38"/>
      <ellipse cx="200" cy="214" rx="76" ry="24" fill="#C26D1F"/>
      <ellipse cx="200" cy="204" rx="76" ry="24" fill="#F5B951" stroke="#D97706" stroke-width="2"/>
      <!-- Biscuit docker pinholes -->
      <g fill="#92400E" fill-opacity="0.65">
        <circle cx="172" cy="204" r="3"/><circle cx="200" cy="196" r="3"/><circle cx="228" cy="204" r="3"/>
        <circle cx="186" cy="212" r="3"/><circle cx="214" cy="212" r="3"/>
      </g>
    `,
  }),
  detergent: makeStudioProductSvg({
    bgTop: '#F2F9F6',
    bgBottom: '#E3F0EA',
    accent: '#047857',
    titleEn: 'Detergent Powder',
    subtitle: 'Stain Removal Laundry Wash',
    illustration: pouchArt('#ECFDF5', '#FFFFFF', '#15803D', 'WASH'),
  }),
  dishwashGel: makeStudioProductSvg({
    bgTop: '#FAFCF2',
    bgBottom: '#EDF3DC',
    accent: '#65A30D',
    titleEn: 'Dishwash Gel',
    subtitle: 'Fresh Lemon Grease Cutter',
    illustration: bottleArt('#A3E635', '#15803D', 'LEMON GEL'),
  }),
} as const;
