/** Every sentence of the page, in both languages. */

import type { Aisle } from './data.ts'
import type { Lang } from './state.ts'

const nbsp = '\u00a0'

export function writer(lang: Lang) {
  const locale = lang === 'es' ? 'es-AR' : 'en-US'
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const one = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const two = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const when = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${iso.length === 7 ? `${iso}-15` : iso}T12:00:00`).toLocaleDateString(locale, options)
  const percent = (v: number, digits = 0) =>
    `${(digits ? one : whole).format(v)}${lang === 'es' ? `${nbsp}%` : '%'}`
  return {
    count: (v: number) => whole.format(v),
    decimal: (v: number) => one.format(v),
    fine: (v: number) => two.format(v),
    plain: (v: number) => whole.format(v),
    money: (v: number) => `${lang === 'es' ? '$' : 'AR$'}${whole.format(v)}`,
    /** Letters that a big price needs, counting the capitals of AR$ as wider. */
    wide: (v: number) => whole.format(v).length + (lang === 'es' ? 1 : 4),
    percent,
    signed: (v: number, digits = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${percent(Math.abs(v), digits)}`,
    month: (iso: string) => when(iso, { month: 'long', year: 'numeric' }),
    shortMonth: (iso: string) => when(iso, { month: 'short', year: 'numeric' }).replace('.', ''),
    day: (iso: string) => when(iso, { day: 'numeric', month: 'long', year: 'numeric' }),
    list: (items: string[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(items),
    /** Keeps a number and its unit on the same line. */
    size: (s: string) => (lang === 'es' ? s : s.replace(/(\d),(\d)/, '$1.$2').replace('unidades', 'units').replace('saquitos', 'bags').replace('rollos', 'rolls').replace('cubos', 'cubes')).replaceAll(' ', nbsp),
  }
}
export type Writer = ReturnType<typeof writer>

const es = {
  title: '¿Cuánto se estiró tu ticket?',
  language: 'Idioma',
  region: 'Región',
  since: 'Desde',
  kind: 'Precio',
  shelf: 'Góndola',
  promo: 'Con ofertas',
  range: (n: number, low: string, high: string) =>
    n === 1
      ? `Este producto cuesta de ${low} a ${high} según el supermercado.`
      : `Estos ${n} productos cuestan de ${low} a ${high} según el supermercado.`,
  rangeThen: (month: string, low: string, high: string) => `En ${month} costaban de ${low} a ${high}.`,
  rangeOnly: (n: number, month: string, low: string, high: string) =>
    `En ${month}, estos ${n} productos costaban de ${low} a ${high} según el supermercado.`,
  legendWhite: (month: string) => `En ${month}`,
  legendRed: 'Lo que se agregó después',
  legendLength: 'El largo de cada ticket son pesos.',
  still: 'Nada cambió de precio entre las dos fechas.',
  cheapest: 'El más barato',
  notYet: 'Todavía no informaba',
  sinceStart: (p: string, month: string) => `${p} desde ${month}`,
  noStart: (month: string) => `Sin precios de ${month}`,
  open: 'Ver el ticket:',
  leftOut: (n: number, all: number, names: string) =>
    n === all - 1
      ? `Comparamos ${n} de tus ${all} productos. ${names} no está en todos estos supermercados.`
      : `Comparamos ${n} de tus ${all} productos. ${names} no están en todos estos supermercados.`,
  shopsOut: (names: string, one: boolean) =>
    `${names} ${one ? 'queda afuera: le faltan' : 'quedan afuera: les faltan'} varios de estos productos.`,
  empty: 'Tu changuito está vacío.',
  emptyHelp: 'Elegí productos en la góndola, o volvé a la compra con la que empieza la página.',
  noCompare: 'Ningún supermercado de esta región informa esos productos en las dos fechas.',
  reset: 'Volver a la compra inicial',
  replay: 'Repetir el recorrido',
  timeline: 'Mes',
  gap: 'sin datos',
  build: 'Armá tu compra',
  buildHelp: 'Tocá un producto para sumarlo. Los precios son los del supermercado del ticket.',
  search: 'Buscar un producto',
  yours: 'Tu compra',
  aisles: {
    pantry: 'Almacén',
    fresh: 'Frescos',
    sweets: 'Dulces y snacks',
    drinks: 'Bebidas',
    cleaning: 'Limpieza',
    care: 'Perfumería',
  } satisfies Record<Aisle, string>,
  nothing: (q: string) => `No encontramos «${q}» entre los productos que seguimos.`,
  per: { kg: 'el kilo', l: 'el litro', u: 'cada uno' },
  notHere: 'No lo informa',
  add: 'Sumar',
  one: (name: string) => `Uno menos de ${name}`,
  more: (name: string) => `Uno más de ${name}`,
  full: (n: number) => `El changuito lleva hasta ${n} productos distintos.`,
  shop: 'Supermercado',
  middle: (n: string, region: string, day: string) =>
    `Precio de la sucursal del medio, entre ${n} de ${region}. Informado el ${day}.`,
  before: (month: string) => `En ${month}`,
  now: 'Total',
  nowIn: (month: string) => `En ${month}`,
  was: 'antes',
  same: 'igual',
  borrowed: 'Sin precio de ese mes: usamos otro cercano.',
  missingHere: 'Este supermercado no lo informa. No suma al total.',
  noBefore: (month: string) => `No hay precio de ${month} para comparar.`,
  stretched: (money: string, pct: string) => `Pagás ${money} más. El ticket se estiró ${pct}.`,
  shrank: (money: string, pct: string) => `Pagás ${money} menos. El ticket se achicó ${pct}.`,
  notMoved: 'Este ticket cuesta lo mismo que al principio.',
  partial: (n: number, all: number) => `La suba se mide en ${n} de ${all} productos: los que tienen precio en las dos fechas.`,
  whereTitle: '¿Dónde cuesta menos?',
  where: (n: string, day: string) =>
    `Tu compra en ${n} sucursales, con los precios del ${day}. Cada punto es una. Cuanto más amarillo, más barata.`,
  town: 'Tu localidad o barrio',
  townHint: 'Por ejemplo, Morón',
  unknownTown: 'No hay sucursales con ese nombre. Elegí una localidad de la lista.',
  bestIn: (place: string) => `Las más baratas de ${place}`,
  bestNear: (place: string, km: string) => `Las más baratas a menos de ${km}${nbsp}km de ${place}`,
  bestAll: 'Las más baratas del país',
  wholeCountry: 'Todo el país',
  backTo: (region: string) => `Ver ${region}`,
  cheap: 'Más barata',
  dear: 'Más cara',
  unlisted: 'Informa menos del 60 % de tu compra',
  spread: (p: string) => `La diferencia entre las más baratas y las más caras de esta vista es de ${p}.`,
  estimated: (n: number, all: number) => `${n} de ${all} productos`,
  mapEmpty: 'Sumá productos a tu compra para ver dónde cuesta menos.',
  km: (v: string) => `a ${v}${nbsp}km`,
  onMap: 'Ver calle',
  mapLabel: 'Mapa de sucursales. La lista de al lado tiene los mismos datos.',
  believeTitle: '¿Le creemos?',
  believe: (gap: string, near: number, all: number) =>
    `INDEC publica el precio promedio de algunos productos en el Gran Buenos Aires. Para ${all} de ellos calculamos el mismo promedio con nuestros datos: la diferencia típica es de ${gap}, y en ${near} de los ${all} es menor al 10${nbsp}%.`,
  chart: (a: string, b: string) => `Cuánto subió cada producto entre ${a} y ${b}`,
  official: 'INDEC',
  ours: 'Ticket Largo',
  product: 'Producto',
  test: (ours: string, alike: string, repeats: string) =>
    `También probamos algo más difícil: acertar cuánto cambió cada producto en tres meses. Nos equivocamos por ${ours} puntos en promedio. Suponer que todo sube parejo falla por ${alike}, y repetir la última suba, por ${repeats}.`,
  weakTitle: 'Lo que no sale bien',
  weak: (ours: string, repeat: string) =>
    `Con estos datos no se puede calcular la inflación. Probamos un índice mensual de alimentos envasados y erró por ${ours} puntos por mes. Repetir el dato del mes anterior erra menos: ${repeat}. Por eso acá vas a ver productos, supermercados y compras, y no un índice.`,
  promise: (month: string, day: string) => `Nuestra apuesta para ${month}, escrita el ${day}, antes de que INDEC publique`,
  promiseColumns: { product: 'Producto', price: 'Precio promedio esperado', change: 'Cambio en el mes' },
  small: 'Letra chica',
  source: (days: string, prices: string, day: string) =>
    `Los precios son los que cada cadena informa todos los días al Estado (SEPA, Secretaría de Comercio, licencia CC BY 4.0). El Estado publica sólo la última semana, así que un programa la guarda a diario: ya son ${days} días y ${prices} precios. El último es del ${day}.`,
  gapNote:
    'De abril a junio de 2026 nadie guardó los datos. Ese hueco queda vacío. Los días anteriores a nuestro archivo vienen de las copias públicas de catdevnull.',
  rules:
    'La compra es siempre la misma: los mismos códigos de barras, en las mismas cantidades. Si a un supermercado le falta un producto un mes, usamos su último precio y lo marcamos.',
  notOfficial: 'Esto no es el índice de precios oficial ni lo reemplaza. El precio en la caja puede ser otro.',
  mapNote: 'El contorno del mapa es de Natural Earth (dominio público) y los nombres de localidades, de Georef.',
  made: 'Hecho con Claude Code.',
  code: 'Código y método',
  failed: 'No pudimos cargar los precios. Revisá tu conexión y probá otra vez.',
  retry: 'Probar otra vez',
  loading: 'Cargando precios',
}

const en: typeof es = {
  title: 'How long did your receipt get?',
  language: 'Language',
  region: 'Region',
  since: 'Since',
  kind: 'Price',
  shelf: 'Shelf',
  promo: 'With offers',
  range: (n, low, high) =>
    n === 1
      ? `This product costs from ${low} to ${high} depending on the supermarket.`
      : `These ${n} products cost from ${low} to ${high} depending on the supermarket.`,
  rangeThen: (month, low, high) => `In ${month} they cost from ${low} to ${high}.`,
  rangeOnly: (n, month, low, high) =>
    `In ${month}, these ${n} products cost from ${low} to ${high} depending on the supermarket.`,
  legendWhite: (month) => `In ${month}`,
  legendRed: 'Added since then',
  legendLength: 'Each receipt is as long as its price.',
  still: 'No price changed between the two dates.',
  cheapest: 'Cheapest',
  notYet: 'Not reporting yet',
  sinceStart: (p, month) => `${p} since ${month}`,
  noStart: (month) => `No prices from ${month}`,
  open: 'See the receipt:',
  leftOut: (n, all, names) => `We compare ${n} of your ${all} products. Not all of these supermarkets list ${names}.`,
  shopsOut: (names, one) => `${names} ${one ? 'is' : 'are'} left out: several of these products are missing there.`,
  empty: 'Your cart is empty.',
  emptyHelp: 'Pick products from the shelf, or go back to the groceries this page opens with.',
  noCompare: 'No supermarket in this region lists those products on both dates.',
  reset: 'Back to the first groceries',
  replay: 'Play it again',
  timeline: 'Month',
  gap: 'no data',
  build: 'Fill your cart',
  buildHelp: 'Tap a product to add it. Prices are those of the supermarket on the receipt.',
  search: 'Search for a product',
  yours: 'Your cart',
  aisles: {
    pantry: 'Pantry',
    fresh: 'Fridge',
    sweets: 'Sweets and snacks',
    drinks: 'Drinks',
    cleaning: 'Cleaning',
    care: 'Personal care',
  },
  nothing: (q) => `“${q}” is not among the products we follow.`,
  per: { kg: 'per kilo', l: 'per litre', u: 'each' },
  notHere: 'Not listed',
  add: 'Add',
  one: (name) => `One less ${name}`,
  more: (name) => `One more ${name}`,
  full: (n) => `The cart takes up to ${n} different products.`,
  shop: 'Supermarket',
  middle: (n, region, day) => `Price at the middle branch of ${n} in ${region}. Reported on ${day}.`,
  before: (month) => `In ${month}`,
  now: 'Total',
  nowIn: (month) => `In ${month}`,
  was: 'was',
  same: 'same',
  borrowed: 'No price that month: we use a nearby one.',
  missingHere: 'This supermarket does not list it. It is not in the total.',
  noBefore: (month) => `There is no price from ${month} to compare.`,
  stretched: (money, pct) => `You pay ${money} more. The receipt grew ${pct}.`,
  shrank: (money, pct) => `You pay ${money} less. The receipt shrank ${pct}.`,
  notMoved: 'This receipt costs the same as at the start.',
  partial: (n, all) => `The rise covers ${n} of ${all} products: those with a price on both dates.`,
  whereTitle: 'Where does it cost less?',
  where: (n, day) =>
    `Your groceries in ${n} branches, at the prices of ${day}. Each dot is one. The yellower, the cheaper.`,
  town: 'Town or neighbourhood',
  townHint: 'For example, Palermo',
  unknownTown: 'No branches under that name. Pick a town from the list.',
  bestIn: (place) => `Cheapest in ${place}`,
  bestNear: (place, km) => `Cheapest within ${km}${nbsp}km of ${place}`,
  bestAll: 'Cheapest in the country',
  wholeCountry: 'Whole country',
  backTo: (region) => `See ${region}`,
  cheap: 'Cheaper',
  dear: 'Dearer',
  unlisted: 'Lists under 60% of your cart',
  spread: (p) => `In this view, the dearest branches ask ${p} more than the cheapest.`,
  estimated: (n, all) => `${n} of ${all} products`,
  mapEmpty: 'Add products to your cart to see where it costs less.',
  km: (v) => `${v}${nbsp}km away`,
  onMap: 'See street',
  mapLabel: 'Map of branches. The list beside it holds the same data.',
  believeTitle: 'Can you trust it?',
  believe: (gap, near, all) =>
    `INDEC, the statistics office, publishes the average price of some products in Greater Buenos Aires. We work out the same average for ${all} of them from our data: the typical gap is ${gap}, and in ${near} of the ${all} it is under 10%.`,
  chart: (a, b) => `How much each product rose between ${a} and ${b}`,
  official: 'INDEC',
  ours: 'Ticket Largo',
  product: 'Product',
  test: (ours, alike, repeats) =>
    `We also tried something harder: how much each product changed in three months. We miss by ${ours} points on average. Assuming that everything rises alike misses by ${alike}, and repeating the last rise, by ${repeats}.`,
  weakTitle: 'What does not work',
  weak: (ours, repeat) =>
    `This data cannot measure inflation. We tried a monthly index of packaged food and it missed by ${ours} points a month. Repeating last month’s figure misses by less: ${repeat}. That is why this page shows products, supermarkets and carts, and no index.`,
  promise: (month, day) => `Our bet for ${month}, written on ${day}, before INDEC publishes`,
  promiseColumns: { product: 'Product', price: 'Expected average price', change: 'Change in the month' },
  small: 'Fine print',
  source: (days, prices, day) =>
    `Prices are those that each chain reports to the Argentine government every day (SEPA, CC BY 4.0). The government publishes only the last week, so a program saves it daily: ${days} days and ${prices} prices so far. The last one is from ${day}.`,
  gapNote:
    'Nobody saved the data from April to June 2026. That gap stays empty. The days before our own archive come from the public copies kept by catdevnull.',
  rules:
    'The cart is always the same: the same barcodes, in the same quantities. If a supermarket misses a product one month, we use its last price and mark it.',
  notOfficial: 'This is not the official price index and does not replace it. The price at the till may differ.',
  mapNote: 'The outline of the map is from Natural Earth (public domain) and the names of towns, from Georef.',
  made: 'Made with Claude Code.',
  code: 'Code and method',
  failed: 'The prices did not load. Check your connection and try again.',
  retry: 'Try again',
  loading: 'Loading prices',
}

export const WORDS: Record<Lang, typeof es> = { es, en }
export type Words = typeof es
