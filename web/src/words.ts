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
    dayOfMonth: (iso: string) => (lang === 'es' ? `${Number(iso.slice(8))}` : when(iso, { day: 'numeric', month: 'short' })),
    list: (items: string[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(items),
    /** Keeps a number and its unit on the same line. */
    size: (s: string) => (lang === 'es' ? s : s.replace(/(\d),(\d)/, '$1.$2').replace('unidades', 'units').replace('saquitos', 'bags').replace('rollos', 'rolls').replace('cubos', 'cubes')).replaceAll(' ', nbsp),
  }
}
export type Writer = ReturnType<typeof writer>

const es = {
  title: '¿Cuánto se estiró tu ticket?',
  motto: 'Dónde te rinde más la plata',
  language: 'Idioma',
  region: 'Región',
  since: 'Desde',
  kind: 'Precio',
  shelf: 'Sin ofertas',
  promo: 'Con ofertas',
  /** `what` is the name of the product when there is only one, and `when` a past month. */
  range: (what: string | null, n: number, when: string | null, low: string, high: string) => {
    const goods = what ?? `estos ${n} productos`
    const cost = what ? (when ? 'costaba' : 'cuesta') : when ? 'costaban' : 'cuestan'
    const text = `${when ? `en ${when}, ` : ''}${goods} ${cost} de ${low} a ${high} según el supermercado.`
    return text[0]!.toUpperCase() + text.slice(1)
  },
  rangeThen: (month: string, low: string, high: string) => `En ${month}, de ${low} a ${high} en los mismos.`,
  /** Shops that were not reporting on the first month: they cannot be in a before and after. */
  newcomers: (shops: (readonly [string, string])[], month: string, past: boolean, list: (items: string[]) => string) =>
    `${list(shops.map(([name]) => name))} todavía no ${shops.length > 1 ? 'informaban' : 'informaba'} en ${month}: ${past ? 'pedía' : 'pide'}${shops.length > 1 ? 'n' : ''} ${list(shops.map(([, money]) => money))}.`,
  legendWhite: (month: string) => `En ${month}`,
  legendRed: 'Lo que subió después',
  legendLength: 'Cuanto más largo el ticket, más plata.',
  others: (n: number) => `${n} MÁS`,
  cheapest: 'El más barato',
  notYet: 'Todavía no informaba',
  noStart: (month: string) => `Sin precios de ${month}`,
  open: 'Ver el ticket:',
  compares: (n: number, all: number) => `Comparamos ${n} de tus ${all} productos.`,
  andMore: (n: number) => `${n} más`,
  leftOut: (n: number, names: string) => `${names} no ${n > 1 ? 'están' : 'está'} en todos estos supermercados.`,
  tooNew: (n: number, names: string, month: string) => `${names} no ${n > 1 ? 'tenían' : 'tenía'} precio en ${month}.`,
  compareSince: (month: string) => `Comparar desde ${month}`,
  lacks: 'Qué le falta a cada supermercado',
  gone: (n: number) =>
    n > 1
      ? `${n} productos de esta dirección ya no se venden en dos cadenas, así que no se pueden comparar.`
      : 'Un producto de esta dirección ya no se vende en dos cadenas, así que no se puede comparar.',
  shopsOut: (names: string, one: boolean) =>
    `${names} ${one ? 'queda afuera: le faltan' : 'quedan afuera: les faltan'} varios de estos productos.`,
  empty: 'Tu changuito está vacío.',
  emptyHelp: 'Elegí productos en la góndola, o volvé a la compra con la que empieza la página.',
  noCompare: 'Ningún supermercado de esta región informa esos productos en las dos fechas.',
  reset: 'Volver a la compra inicial',
  replay: 'Repetir el recorrido',
  timeline: 'Mes',
  dayOf: (day: string) => `precios del día ${day}`,
  dearer: (shop: string, money: string) => `${shop}, ${money} más`,
  gap: 'sin datos',
  build: 'Armá tu compra',
  compared: (products: string, prices: string) =>
    `Son ${products} productos y ${prices} precios. Cada producto se vende en dos cadenas o más con el mismo código de barras.`,
  buildHelp: 'Tocá uno para sumarlo. El precio es el del supermercado del ticket.',
  search: 'Buscar un producto',
  type: 'Tipo',
  allTypes: (n: string) => `Todos (${n})`,
  searching: 'Buscando en todo el catálogo…',
  found: (n: string, count: number) => (count === 1 ? 'Un producto' : `${n} productos`),
  guessed: (q: string, count: number) =>
    `No hay nada escrito «${q}». ${count === 1 ? 'Esto es' : 'Estos son'} lo más parecido.`,
  elsewhere: (q: string, places: string) => `«${q}» no se puede comparar en esta región, pero sí en ${places}.`,
  onlyAt: (shop: string) => `En ${shop}`,
  showMore: 'Ver más',
  shown: (n: string, all: string) => `${n} de ${all}`,
  yours: 'Tu compra',
  aisles: {
    pantry: 'Almacén',
    fresh: 'Frescos',
    frozen: 'Congelados',
    sweets: 'Dulces y snacks',
    drinks: 'Bebidas',
    alcohol: 'Con alcohol',
    cleaning: 'Limpieza',
    care: 'Perfumería',
    baby: 'Bebés',
    pets: 'Mascotas',
    home: 'Hogar',
  } satisfies Record<Aisle, string>,
  nothing: (q: string) => `No encontramos «${q}» entre los productos que se venden en dos cadenas o más.`,
  per: { kg: 'el kilo', l: 'el litro', u: 'cada uno' },
  notHere: 'No lo informa',
  add: 'Sumar',
  one: (name: string) => `Uno menos de ${name}`,
  more: (name: string) => `Uno más de ${name}`,
  full: (n: number) => `El changuito lleva hasta ${n} productos distintos.`,
  shop: 'Supermercado',
  middle: (n: string, region: string, day: string) =>
    `Precio mediano entre sus ${n} sucursales de ${region}, informado el ${day}.`,
  before: (month: string) => `En ${month}`,
  now: 'Total',
  same: 'igual',
  borrowed: 'Sin precio de ese mes: usamos otro cercano.',
  borrowedFirst: (month: string) => `Sin precio de ${month}: comparamos con uno posterior.`,
  missingHere: 'Este supermercado no lo informa. No suma al total.',
  noBefore: (month: string) => `No hay precio de ${month} para comparar.`,
  stretched: (money: string, pct: string) => `Pagás ${money} más. El ticket se estiró ${pct}.`,
  shrank: (money: string, pct: string) => `Pagás ${money} menos. El ticket se achicó ${pct}.`,
  notMoved: 'Este ticket cuesta lo mismo que al principio.',
  partial: (n: number, all: number) => `La suba se mide en ${n} de ${all} productos: los que tienen precio en las dos fechas.`,
  whereTitle: '¿Dónde cuesta menos?',
  where: (n: string, day: string) =>
    `Tu compra en ${n} sucursales, con los precios del ${day}. Cada punto es una sucursal. Cuanto más amarillo, más barata.`,
  town: 'Tu localidad o barrio',
  townHint: 'Por ejemplo, Morón',
  unknownTown: 'No hay sucursales con ese nombre. Elegí una localidad de la lista.',
  bestIn: (place: string) => `La sucursal más barata de cada cadena, ${place}`,
  bestNear: (place: string, km: string) => `La sucursal más cercana de cada cadena, a menos de ${km}${nbsp}km de ${place}`,
  bestAll: 'La sucursal más barata de cada cadena en el país',
  wholeCountry: 'Todo el país',
  backTo: (region: string) => `Ver ${region}`,
  scale: 'Colores del mapa',
  orLess: (money: string) => `${money} o menos`,
  orMore: (money: string) => `${money} o más`,
  unlisted: 'Informa menos del 60 % de tu compra',
  most: (n: string, low: string, high: string) =>
    `De las ${n} sucursales de esta vista que tienen la compra completa, 8 de cada 10 piden entre ${low} y ${high}.`,
  extremes: (low: string, high: string) => `La más barata pide ${low} y la más cara, ${high}.`,
  estimated: (n: number, all: number) => `Estimado: tiene ${n} de los ${all} productos`,
  pricesOf: (day: string) => `Precios del ${day}`,
  mapEmpty: 'Sumá productos a tu compra para ver dónde cuesta menos.',
  km: (v: string) => `a ${v}${nbsp}km`,
  onMap: 'Ver calle',
  mapLabel: 'Mapa de sucursales. La lista de al lado tiene los mismos datos.',
  believeTitle: '¿Le creemos?',
  believe: (n: number, gap: string, near: string) =>
    `INDEC publica cada mes el precio promedio de algunos productos en el Gran Buenos Aires. Calculamos el mismo promedio de ${n} de ellos con nuestros datos. La diferencia típica de un producto en un mes es de ${gap}, y el ${near} de las veces es menor al 10${nbsp}%.`,
  chart: (a: string, b: string) => `Cuánto subió cada producto entre ${a} y ${b}`,
  official: 'INDEC',
  ours: 'Rinde',
  product: 'Producto',
  test: (ours: string, alike: string, repeats: string) =>
    `También probamos algo más difícil: acertar cuánto cambió cada alimento en tres meses. Nos equivocamos por ${ours} puntos en promedio. Suponer que todo sube parejo falla por ${alike}, y repetir la última suba, por ${repeats}.`,
  weakTitle: 'Lo que no sale bien',
  weakGoods: (others: string, othersAlike: string, month: string, monthAlike: string) =>
    `Con limpieza, perfumería y bebidas con alcohol no hay ventaja: erramos por ${others} puntos en tres meses, y suponer que suben como los alimentos, por ${othersAlike}. En un solo mes tampoco: ${month} contra ${monthAlike}.`,
  weak: (ours: string, repeat: string) =>
    `Con estos datos no se puede calcular la inflación. Probamos un índice mensual de alimentos envasados y erró por ${ours} puntos por mes. Repetir el dato del mes anterior erra menos: ${repeat}. Por eso acá vas a ver productos, supermercados y compras, y no un índice.`,
  promise: (month: string, day: string) => `Nuestra apuesta para ${month}, escrita el ${day}, antes de que INDEC publique`,
  promiseColumns: { product: 'Producto', price: 'Precio promedio esperado', change: 'Cambio en el mes' },
  small: 'Letra chica',
  source: (days: string, prices: string, day: string) =>
    `Los precios son los que cada cadena informa todos los días al Estado (SEPA, Secretaría de Comercio, licencia CC BY 4.0). El Estado publica sólo la última semana, así que un programa la guarda a diario: ya son ${days} días y ${prices} precios. El último es del ${day}.`,
  gapNote:
    'De abril a junio de 2026 no hay datos en ninguna copia pública que conozcamos. Ese hueco queda vacío. Los días anteriores a nuestro archivo vienen de las copias públicas de catdevnull.',
  rules:
    'La compra es siempre la misma: los mismos códigos de barras, en las mismas cantidades. Si a un supermercado le falta un producto un mes, usamos su último precio y lo marcamos. Los tickets comparan hasta diez cadenas por región, las que tienen más sucursales. El mapa las tiene a todas.',
  notOfficial: 'Esto no es el índice de precios oficial ni lo reemplaza. El precio en la caja puede ser otro.',
  mapNote: 'El contorno del mapa es de Natural Earth (dominio público) y los nombres de localidades, de Georef.',
  offers:
    '«Con ofertas» usa el precio promocional cuando vale llevando una sola unidad. Varias cadenas no informan sus ofertas.',
  oneDay:
    'Cada mes muestra los precios de un solo día, el que figura abajo de la fecha, y no un promedio del mes.',
  meaning: 'Rinde viene de rendir: que la plata alcance para más.',
  made: 'Un proyecto de Tomás Vicente, hecho con Claude Code.',
  code: 'Código y método',
  failed: 'No pudimos cargar los precios. Revisá tu conexión y probá otra vez.',
  regionFailed: (place: string) => `No pudimos cargar los precios de ${place}.`,
  retry: 'Probar otra vez',
  loading: 'Cargando precios',
}

const en: typeof es = {
  title: 'How long did your receipt get?',
  motto: 'Rendir: to make money go further',
  language: 'Language',
  region: 'Region',
  since: 'Since',
  kind: 'Price',
  shelf: 'Without offers',
  promo: 'With offers',
  range: (what, n, when, low, high) => {
    const goods = what ?? `these ${n} products`
    const text = `${when ? `in ${when}, ` : ''}${goods} ${what && !when ? 'costs' : 'cost'} from ${low} to ${high} depending on the supermarket.`
    return text[0]!.toUpperCase() + text.slice(1)
  },
  rangeThen: (month, low, high) => `In ${month}, from ${low} to ${high} at the same ones.`,
  newcomers: (shops, month, past, list) =>
    `${list(shops.map(([name]) => name))} ${shops.length > 1 ? 'were' : 'was'} not reporting yet in ${month}: ${past ? 'the price was' : 'the price is'} ${list(shops.map(([, money]) => money))}.`,
  legendWhite: (month) => `In ${month}`,
  legendRed: 'Added since then',
  legendLength: 'The longer the receipt, the more money.',
  others: (n) => `${n} MORE`,
  cheapest: 'Cheapest',
  notYet: 'Not reporting yet',
  noStart: (month) => `No prices from ${month}`,
  open: 'See the receipt:',
  compares: (n, all) => `We compare ${n} of your ${all} products.`,
  andMore: (n) => `${n} more`,
  leftOut: (_, names) => `Not all of these supermarkets list ${names}.`,
  tooNew: (_, names, month) => `${names} had no price in ${month}.`,
  compareSince: (month) => `Compare since ${month}`,
  lacks: 'What each supermarket is missing',
  gone: (n) =>
    n > 1
      ? `${n} products of this link are no longer sold by two chains, so they cannot be compared.`
      : 'One product of this link is no longer sold by two chains, so it cannot be compared.',
  shopsOut: (names, one) => `${names} ${one ? 'is' : 'are'} left out: several of these products are missing there.`,
  empty: 'Your cart is empty.',
  emptyHelp: 'Pick products from the shelf, or go back to the groceries this page opens with.',
  noCompare: 'No supermarket in this region lists those products on both dates.',
  reset: 'Back to the first groceries',
  replay: 'Play it again',
  timeline: 'Month',
  dayOf: (day) => `prices of ${day}`,
  dearer: (shop, money) => `${shop}, ${money} more`,
  gap: 'no data',
  build: 'Fill your cart',
  compared: (products, prices) =>
    `There are ${products} products and ${prices} prices. Two chains or more sell each product, under the same barcode.`,
  buildHelp: 'Tap one to add it. The price is that of the supermarket on the receipt.',
  search: 'Search for a product',
  type: 'Type',
  allTypes: (n) => `All (${n})`,
  searching: 'Searching the whole catalogue…',
  found: (n, count) => (count === 1 ? 'One product' : `${n} products`),
  guessed: (q, count) => `Nothing is written “${q}”. ${count === 1 ? 'This is' : 'These are'} the closest.`,
  elsewhere: (q, places) => `“${q}” cannot be compared in this region, but it can in ${places}.`,
  onlyAt: (shop) => `At ${shop}`,
  showMore: 'Show more',
  shown: (n, all) => `${n} of ${all}`,
  yours: 'Your cart',
  aisles: {
    pantry: 'Pantry',
    fresh: 'Fridge',
    frozen: 'Frozen',
    sweets: 'Sweets and snacks',
    drinks: 'Drinks',
    alcohol: 'Alcohol',
    cleaning: 'Cleaning',
    care: 'Personal care',
    baby: 'Baby',
    pets: 'Pets',
    home: 'Home',
  },
  nothing: (q) => `“${q}” is not among the products that two chains or more sell.`,
  per: { kg: 'per kilo', l: 'per liter', u: 'each' },
  notHere: 'Not listed',
  add: 'Add',
  one: (name) => `One less ${name}`,
  more: (name) => `One more ${name}`,
  full: (n) => `The cart takes up to ${n} different products.`,
  shop: 'Supermarket',
  middle: (n, region, day) => `Median price of its ${n} branches in ${region}, reported on ${day}.`,
  before: (month) => `In ${month}`,
  now: 'Total',
  same: 'same',
  borrowed: 'No price that month: we use a nearby one.',
  borrowedFirst: (month) => `No price in ${month}: we compare with a later one.`,
  missingHere: 'This supermarket does not list it. It is not in the total.',
  noBefore: (month) => `There is no price from ${month} to compare.`,
  stretched: (money, pct) => `You pay ${money} more. The receipt grew ${pct}.`,
  shrank: (money, pct) => `You pay ${money} less. The receipt shrank ${pct}.`,
  notMoved: 'This receipt costs the same as at the start.',
  partial: (n, all) => `The rise covers ${n} of ${all} products: those with a price on both dates.`,
  whereTitle: 'Where does it cost less?',
  where: (n, day) =>
    `Your groceries in ${n} branches, at the prices of ${day}. Each dot is a branch. The yellower, the cheaper.`,
  town: 'Town or neighborhood',
  townHint: 'For example, Palermo',
  unknownTown: 'No branches under that name. Pick a town from the list.',
  bestIn: (place) => `The cheapest branch of each chain, ${place}`,
  bestNear: (place, km) => `The nearest branch of each chain, within ${km}${nbsp}km of ${place}`,
  bestAll: 'The cheapest branch of each chain in the country',
  wholeCountry: 'Whole country',
  backTo: (region) => `See ${region}`,
  scale: 'Colors of the map',
  orLess: (money) => `${money} or less`,
  orMore: (money) => `${money} or more`,
  unlisted: 'Lists under 60% of your cart',
  most: (n, low, high) =>
    `Of the ${n} branches in this view that list the whole cart, 8 in 10 ask between ${low} and ${high}.`,
  extremes: (low, high) => `The cheapest asks ${low} and the most expensive, ${high}.`,
  estimated: (n, all) => `Estimate: it lists ${n} of the ${all} products`,
  pricesOf: (day) => `Prices of ${day}`,
  mapEmpty: 'Add products to your cart to see where it costs less.',
  km: (v) => `${v}${nbsp}km away`,
  onMap: 'See street',
  mapLabel: 'Map of branches. The list beside it holds the same data.',
  believeTitle: 'Can you trust it?',
  believe: (n, gap, near) =>
    `INDEC, the statistics office, publishes the average price of some products in Greater Buenos Aires every month. We work out the same average for ${n} of them from our data. The typical gap of one product in one month is ${gap}, and it is under 10% in ${near} of the cases.`,
  chart: (a, b) => `How much each product rose between ${a} and ${b}`,
  official: 'INDEC',
  ours: 'Rinde',
  product: 'Product',
  test: (ours, alike, repeats) =>
    `We also tried something harder: how much each food changed in three months. We miss by ${ours} points on average. Assuming that everything rises alike misses by ${alike}, and repeating the last rise, by ${repeats}.`,
  weakTitle: 'What does not work',
  weakGoods: (others, othersAlike, month, monthAlike) =>
    `Cleaning, personal care and alcohol show no advantage: we miss by ${others} points in three months, and assuming that they rise like food misses by ${othersAlike}. Neither does a single month: ${month} against ${monthAlike}.`,
  weak: (ours, repeat) =>
    `This data cannot measure inflation. We tried a monthly index of packaged food and it missed by ${ours} points a month. Repeating last month’s figure misses by less: ${repeat}. That is why this page shows products, supermarkets and carts, and no index.`,
  promise: (month, day) => `Our bet for ${month}, written on ${day}, before INDEC publishes`,
  promiseColumns: { product: 'Product', price: 'Expected average price', change: 'Change in the month' },
  small: 'Fine print',
  source: (days, prices, day) =>
    `Prices are those that each chain reports to the Argentine government every day (SEPA, CC BY 4.0). The government publishes only the last week, so a program saves it daily: ${days} days and ${prices} prices so far. The last one is from ${day}.`,
  gapNote:
    'No public copy we know of has the data from April to June 2026. That gap stays empty. The days before our own archive come from the public copies kept by catdevnull.',
  rules:
    'The cart is always the same: the same barcodes, in the same quantities. If a supermarket misses a product one month, we use its last price and mark it. The receipts compare up to ten chains per region, those with most branches. The map holds them all.',
  notOfficial: 'This is not the official price index and does not replace it. The price at the checkout may differ.',
  mapNote: 'The outline of the map is from Natural Earth (public domain) and the names of towns, from Georef.',
  offers:
    '“With offers” uses the promotional price when it applies to a single unit. Several chains do not report their offers.',
  oneDay:
    'Each month shows the prices of a single day, the one written under the date, and not an average of the month.',
  meaning: 'Rinde comes from the Spanish verb rendir: to make money go further.',
  made: 'A project by Tomás Vicente, made with Claude Code.',
  code: 'Code and method',
  failed: 'The prices did not load. Check your connection and try again.',
  regionFailed: (place) => `The prices of ${place} did not load.`,
  retry: 'Try again',
  loading: 'Loading prices',
}

export const WORDS: Record<Lang, typeof es> = { es, en }
export type Words = typeof es
