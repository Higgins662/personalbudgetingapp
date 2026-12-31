/**
 * The banks, cards and credit unions people can pick when importing, with
 * each one's own website and how to download a CSV there.
 *
 * Addresses: a wrong link on a banking screen could send someone to a
 * look-alike site, so an address only goes in if a named source ties it to
 * the institution — the FDIC's bank list, the institution's own help pages,
 * OpenStreetMap's brand index, the 2FA Directory, or DuckDuckGo's Tracker
 * Radar owner list. Checked December 2026. Link to the front page, not a
 * sign-in page: those move, and the front page always has the sign-in box.
 *
 * Steps: only written for banks whose steps were found in a published guide.
 * Everyone else gets GENERIC_STEPS, which says what to look for without
 * pretending to know the exact buttons. {dates} becomes the dates to download
 * and **text** is a label on the bank's page.
 *
 *   aka    other names for the institution; also used to recognise an
 *          account from its name ("Chase Checking" → Chase)
 *   find   product names people may search for ("Sapphire"); search only
 *   as     what to call a new account, when it isn't just the name
 *   phone  true if the download works on a phone too
 *   noCsv  true if the bank only gives out PDFs
 */

export const STEPS_CHECKED = 'December 2026'

export const GENERIC_STEPS = [
  'Open the account or card you want.',
  'Look near the list of transactions for **Download**, **Export** or a down-arrow icon. It may be inside a **More** or **Statements** menu.',
  'Set the dates to {dates}.',
  'If you can choose the file type, choose **CSV**, not PDF. Some banks call it “Spreadsheet”.',
]

const bank   = (name, site, more) => ({ name, site, kind: 'bank',   ...more })
const card   = (name, site, more) => ({ name, site, kind: 'card',   ...more })
const union  = (name, site, more) => ({ name, site, kind: 'union',  ...more })
const wallet = (name, site, more) => ({ name, site, kind: 'wallet', ...more })

const LIST = [
  // ── Shown first, in this order ────────────────────────────────────────────
  bank('Chase', 'www.chase.com', {
    aka: ['JPMorgan', 'JP Morgan'], find: ['Sapphire', 'Freedom', 'Amazon Prime Visa', 'Southwest card', 'United card'],
    steps: [
      'Open the account or card.',
      'Above the transactions, click the down arrow (**Download account activity**).',
      'For the file type, choose **Spreadsheet (Excel, CSV)**.',
      'Set the dates to {dates} and click **Download**.',
    ],
    note: 'One download holds up to 1,000 transactions.',
  }),
  bank('Bank of America', 'www.bankofamerica.com', {
    aka: ['BofA', 'BoA'], find: ['Alaska card', 'Customized Cash'],
    steps: [
      'Open the account or card.',
      'Above the transactions, click **Download**.',
      'Set the dates to {dates}.',
      'For the file type, choose **Microsoft Excel Format**. Despite the name, that one is the CSV.',
      'Click **Download transactions**.',
    ],
  }),
  bank('Wells Fargo', 'www.wellsfargo.com', {
    aka: ['WF'], find: ['Active Cash', 'Autograph'],
    steps: [
      'Open the account or card.',
      'Click **Download Account Activity**.',
      'Set the dates to {dates}. It starts on the last 90 days.',
      'For the file format, choose **Comma Delimited (ASCII, Spreadsheet)** and click **Download**.',
    ],
  }),
  bank('Capital One', 'www.capitalone.com', {
    aka: ['CapOne', 'Capital One 360'], find: ['Venture', 'Quicksilver', 'Savor', 'Discover'],
    steps: [
      'Open the account or card.',
      'Click **Download Transactions** near the transaction list.',
      'For the file type, choose **CSV**.',
      'Choose **Custom Date Range**, set it to {dates}, and export.',
    ],
  }),
  bank('Citi', 'www.citi.com', {
    aka: ['Citibank'], find: ['Double Cash', 'Costco Visa', 'Best Buy card', 'Home Depot card'],
    steps: [
      'Open the card or account.',
      'At the transactions, change the time period to {dates}. On a card, the menu may say **Activity Since Last Statement**.',
      'Click **Export**, or **Download** on a bank account.',
      'Choose **CSV**.',
    ],
  }),
  card('American Express', 'www.americanexpress.com', {
    aka: ['Amex'], find: ['Blue Cash', 'Gold Card', 'Platinum', 'Delta SkyMiles', 'Hilton Honors'],
    steps: [
      'Pick the card, then open **Statements & Activity**.',
      'Choose **Custom Date Range**, set it to {dates}, and click **Search**.',
      'Click **Download**.',
      'Choose **CSV**.',
    ],
  }),
  bank('U.S. Bank', 'www.usbank.com', {
    aka: ['US Bank', 'Union Bank'], find: ['Altitude', 'Cash+'],
    steps: [
      'Open the account or card.',
      'At the top right of the transactions, click the download icon.',
      'Set the dates to {dates}. It goes back up to three years.',
      'Choose **Spreadsheet (.CSV)** and click **Download**.',
    ],
  }),
  bank('PNC', 'www.pnc.com', {
    aka: ['PNC Bank', 'BBVA USA', 'Virtual Wallet'],
    steps: [
      'Open the account or card, then its full account activity.',
      'Set the dates to {dates}.',
      'Click the export or download option.',
      'Choose **CSV**.',
    ],
    note: 'PNC’s CSV may only go back about 90 days, so don’t leave it too long between imports.',
  }),
  bank('Truist', 'www.truist.com', {
    aka: ['BB&T', 'SunTrust'],
    steps: [
      'Open the account or card.',
      'Above the transactions, choose the export or download option.',
      'Set the dates to {dates}. It goes back about 18 months.',
      'Choose **CSV** and download it.',
    ],
    note: 'Each account is a separate download.',
  }),
  card('Discover', 'www.discover.com', {
    note: 'Discover cards are moving to Capital One through early 2027. If yours has moved, pick Capital One instead.',
  }),
  bank('TD Bank', 'www.td.com', {
    path: '/us/en/personal-banking',
    steps: [
      'Open the account, then its transaction history.',
      'Set the dates to {dates}.',
      'Under **Download Format**, choose the CSV or spreadsheet option.',
      'Click **Download**.',
    ],
  }),
  union('Navy Federal', 'www.navyfederal.org', {
    aka: ['Navy Federal Credit Union', 'NFCU'],
    steps: [
      'Open the account or card.',
      'At the transactions, set the dates to {dates}.',
      'Use the download option and choose **CSV**.',
    ],
  }),

  // ── Everyone else, A to Z on screen ───────────────────────────────────────
  card('Apple Card', 'card.apple.com', {
    phone: true,
    steps: [
      'On the website, click **Statements**, then **Export Transactions**.',
      'Or on your iPhone, open **Wallet**, tap **Apple Card**, then **Card Balance**, then **Export Transactions**.',
      'Set the dates to {dates}.',
      'Choose **CSV**.',
    ],
  }),
  bank('Ally Bank', 'www.ally.com', {
    aka: ['Ally'],
    steps: [
      'Open the account.',
      'Scroll to **Transactions History** and click the download icon.',
      'Set the dates to {dates}. It goes back 18 months.',
      'Choose **Comma Separated Value (CSV)**.',
    ],
  }),
  bank('USAA', 'www.usaa.com', {
    note: 'USAA lets you download a CSV from its website.',
  }),
  bank('SoFi', 'www.sofi.com', {
    steps: [
      'Open your checking and savings transactions.',
      'Set the dates to {dates}.',
      'Click **Export**. The file is already a CSV.',
    ],
  }),
  wallet('Venmo', 'venmo.com', {
    phone: true,
    steps: [
      'Click **Statements** in the side menu.',
      'Choose the month.',
      'Click **Download CSV**.',
      'Repeat for each month in {dates}. Venmo gives one month at a time.',
    ],
  }),
  wallet('PayPal', 'www.paypal.com', {
    steps: [
      'Open **Activity** and click the download icon.',
      'Choose **See more reports**, then **Activity Report**.',
      'Set the dates to {dates} and the format to CSV.',
      'Click **Create Report**. When it’s ready, click **Download**.',
    ],
  }),
  wallet('Cash App', 'cash.app', {
    path: '/account',
    steps: [
      'Open **Activity**, then **Statements**.',
      'Click **Export** to download your history as a CSV.',
    ],
    note: 'Cash App may give you everything at once. Anything already saved is skipped.',
  }),
  wallet('Chime', 'www.chime.com', {
    noCsv: true,
    note: 'As far as we can tell, Chime only gives out PDF statements, and Veravo can’t read PDFs yet. If you find a CSV there, it will work here.',
  }),

  bank('Abound Credit Union', 'www.aboundcu.com', { kind: 'union' }),
  bank('Amegy Bank', 'www.amegybank.com'),
  bank('Ameris Bank', 'www.amerisbank.com'),
  bank('Apple Bank', 'www.applebank.com'),
  bank('Arvest Bank', 'www.arvest.com'),
  bank('Associated Bank', 'www.associatedbank.com'),
  bank('Atlantic Union Bank', 'www.atlanticunionbank.com'),
  bank('Axos Bank', 'www.axosbank.com'),
  bank('Banc of California', 'www.bancofcal.com'),
  bank('Bangor Savings Bank', 'www.bangor.com'),
  bank('Bank of Hawaii', 'www.boh.com'),
  bank('Bank of Oklahoma', 'www.bankofoklahoma.com'),
  bank('Bank of Texas', 'www.bankoftexas.com'),
  bank('Bank OZK', 'www.ozk.com', { aka: ['Bank of the Ozarks'] }),
  bank('BankUnited', 'www.bankunited.com'),
  bank('Banner Bank', 'www.bannerbank.com'),
  bank('Beacon Bank', 'www.beaconbank.com', { aka: ['Berkshire Bank', 'Brookline Bank'] }),
  bank('BMO', 'www.bmo.com', { path: '/en-us/main/personal/', aka: ['BMO Harris', 'Bank of the West'] }),
  bank('BOK Financial', 'www.bokfinancial.com'),
  bank('Busey Bank', 'www.busey.com'),
  bank('Camden National Bank', 'www.camdennational.bank'),
  bank('Cathay Bank', 'www.cathaybank.com'),
  bank('Centennial Bank', 'www.my100bank.com'),
  bank('Central Bank (Midwest)', 'www.centralbank.net'),
  bank('CIBC Bank USA', 'us.cibc.com', { aka: ['CIBC'] }),
  bank('Citizens Bank', 'www.citizensbank.com', {
    aka: ['Citizens'],
    steps: [
      'On the account summary, click **Export**. Or open the account’s history and click **Download Account Data**.',
      'Set the dates to {dates}.',
      'Choose CSV or spreadsheet if it’s offered.',
    ],
  }),
  bank('City National Bank (California)', 'www.cnb.com'),
  bank('Columbia Bank (West)', 'www.columbiabank.com', { aka: ['Umpqua Bank', 'Umpqua'] }),
  bank('Columbia Bank (New Jersey)', 'www.columbiabankonline.com'),
  bank('Commerce Bank', 'www.commercebank.com'),
  bank('Community Bank, N.A.', 'cbna.com', { aka: ['Community Bank NA', 'CBNA'] }),
  bank('Customers Bank', 'www.customersbank.com'),
  bank('Dollar Bank', 'www.dollar.bank'),
  bank('East West Bank', 'www.eastwestbank.com'),
  bank('Eastern Bank', 'www.easternbank.com'),
  bank('Enterprise Bank & Trust', 'www.enterprisebank.com'),
  bank('EverBank', 'www.everbank.com', { aka: ['TIAA Bank'] }),
  bank('Fifth Third Bank', 'www.53.com', { aka: ['Fifth Third'], find: ['53'] }),
  bank('First Citizens Bank', 'www.firstcitizens.com', { aka: ['First Citizens'] }),
  bank('First Commonwealth Bank', 'www.fcbanking.com'),
  bank('First Financial Bank (Ohio)', 'www.bankatfirst.com'),
  bank('First Hawaiian Bank', 'www.fhb.com'),
  bank('First Horizon', 'www.firsthorizon.com', { aka: ['First Tennessee'] }),
  bank('First Interstate Bank', 'www.firstinterstatebank.com', { aka: ['First Interstate'] }),
  bank('First National Bank (Pennsylvania)', 'www.fnb-online.com', { aka: ['FNB'] }),
  bank('First National Bank of Omaha', 'www.fnbo.com', { aka: ['FNBO'] }),
  bank('Flagstar Bank', 'www.flagstar.com', { aka: ['Flagstar', 'New York Community Bank'] }),
  bank('Frost Bank', 'www.frostbank.com', { aka: ['Frost'] }),
  bank('Fulton Bank', 'www.fultonbank.com'),
  bank('German American', 'germanamerican.com'),
  bank('Glacier Bank', 'www.glacierbank.com'),
  bank('Hancock Whitney', 'www.hancockwhitney.com'),
  bank('Hanmi Bank', 'www.hanmi.com'),
  bank('Heritage Bank (Northwest)', 'www.heritagebanknw.com'),
  bank('HSBC (US)', 'www.us.hsbc.com', { aka: ['HSBC'], as: 'HSBC' }),
  bank('Huntington Bank', 'www.huntington.com', { aka: ['Huntington', 'TCF Bank'] }),
  bank('IBC Bank', 'www.ibc.com'),
  bank('KeyBank', 'www.key.com', { aka: ['Key Bank'] }),
  bank('LendingClub', 'www.lendingclub.com'),
  bank('Liberty Bank (Connecticut)', 'www.liberty-bank.com'),
  bank('M&T Bank', 'www.mtb.com', { aka: ['M&T', 'M and T Bank', 'People’s United'] }),
  bank('Marcus by Goldman Sachs', 'www.marcus.com', { aka: ['Marcus', 'Goldman Sachs'] }),
  bank('MidFirst Bank', 'www.midfirst.com', { aka: ['MidFirst'] }),
  bank('NBT Bank', 'www.nbtbank.com'),
  bank('Northern Trust', 'www.northerntrust.com'),
  bank('Northwest Bank', 'www.northwest.bank'),
  bank('Old National Bank', 'www.oldnational.com', { aka: ['Old National'] }),
  bank('Origin Bank', 'www.origin.bank'),
  bank('Pinnacle Bank (Southeast)', 'www.pnfp.com', { aka: ['Pinnacle Financial'] }),
  bank('Popular Bank', 'www.popular.com', { aka: ['Banco Popular'] }),
  bank('Prosperity Bank', 'www.prosperitybankusa.com'),
  bank('Provident Bank (New Jersey)', 'www.provident.bank'),
  bank('Raymond James Bank', 'www.raymondjamesbank.com'),
  bank('Regions Bank', 'www.regions.com', { aka: ['Regions'] }),
  bank('Renasant Bank', 'www.renasant.com', { aka: ['Renasant'] }),
  bank('Republic Bank (Kentucky)', 'www.republicbank.com'),
  bank('Rockland Trust', 'www.rocklandtrust.com'),
  bank('S&T Bank', 'www.stbank.com'),
  bank('Sallie Mae', 'www.salliemae.com'),
  bank('Santander Bank', 'www.santanderbank.com', { aka: ['Santander'] }),
  bank('Seacoast Bank', 'www.seacoastbank.com'),
  bank('Simmons Bank', 'www.simmonsbank.com'),
  bank('SouthState Bank', 'www.southstatebank.com', { aka: ['SouthState', 'South State'] }),
  bank('Synchrony Bank (savings)', 'www.synchronybank.com', { as: 'Synchrony Bank savings' }),
  bank('Texas Capital Bank', 'www.texascapitalbank.com'),
  bank('TowneBank', 'www.townebank.com', { aka: ['Towne Bank'] }),
  bank('Trustmark Bank', 'www.trustmark.com', { aka: ['Trustmark'] }),
  bank('UMB Bank', 'www.umb.com', { aka: ['UMB'] }),
  bank('United Bank (Mid-Atlantic)', 'www.bankwithunited.com'),
  bank('United Community Bank', 'www.ucbi.com', { aka: ['United Community'] }),
  bank('Valley Bank', 'www.valley.com', { aka: ['Valley National Bank'] }),
  bank('WaFd Bank', 'www.wafdbank.com', { aka: ['Washington Federal'] }),
  bank('WesBanco', 'www.wesbanco.com'),
  bank('Woodforest National Bank', 'www.woodforest.com', { aka: ['Woodforest'] }),
  bank('WSFS Bank', 'www.wsfsbank.com', { aka: ['WSFS'] }),
  bank('Zions Bank', 'www.zionsbank.com'),

  card('Barclays (US cards)', 'cards.barclaycardus.com', { aka: ['Barclays', 'Barclaycard'], as: 'Barclays card' }),
  card('Bread Financial', 'www.breadfinancial.com', { aka: ['Comenity', 'Comenity Bank'] }),
  card('Credit One Bank', 'www.creditonebank.com', { aka: ['Credit One'] }),
  card('First PREMIER Bank cards', 'www.mypremiercreditcard.com', { aka: ['First Premier', 'Premier Bankcard'], as: 'First Premier card' }),
  card('Synchrony (store cards)', 'www.synchrony.com', {
    aka: ['Synchrony'], as: 'Synchrony card', find: ['Amazon Store Card', 'Sam’s Club', 'Lowe’s', 'CareCredit'],
    note: 'Some store cards only offer PDF statements, which Veravo can’t read yet.',
  }),
  card('Target Circle Card', 'www.target.com', { aka: ['Target RedCard', 'RedCard', 'Target Card'] }),

  union('Affinity Federal Credit Union', 'www.affinityfcu.com', { aka: ['Affinity FCU'] }),
  union('Alliant Credit Union', 'www.alliantcreditunion.org', { aka: ['Alliant'] }),
  union('Altra Federal Credit Union', 'www.altra.org'),
  union('America First Credit Union', 'www.americafirst.com', { aka: ['America First'] }),
  union('American Eagle Financial Credit Union', 'americaneagle.org'),
  union('Andrews Federal Credit Union', 'www.andrewsfcu.org'),
  union('BECU', 'www.becu.org', { aka: ['Boeing Employees Credit Union'] }),
  union('Black Hills Federal Credit Union', 'www.bhfcu.com'),
  union('Blue Federal Credit Union', 'bluefcu.com'),
  union('California Coast Credit Union', 'www.calcoastcu.org', { aka: ['Cal Coast'] }),
  union('Citadel Credit Union', 'www.citadelbanking.com', { aka: ['Citadel'] }),
  union('CommunityAmerica Credit Union', 'www.communityamerica.com', { aka: ['CommunityAmerica'] }),
  union('Consumers Credit Union (Illinois)', 'www.myconsumers.org'),
  union('Consumers Credit Union (Michigan)', 'www.consumerscu.org'),
  union('Credit Union of Texas', 'www.cutx.org'),
  union('Desert Financial Credit Union', 'www.desertfinancial.com', { aka: ['Desert Financial'] }),
  union('Digital Federal Credit Union', 'www.dcu.org', { aka: ['DCU'] }),
  union('Educators Credit Union (Wisconsin)', 'www.ecu.com'),
  union('Ent Credit Union (now Wings)', 'www.ent.com', {
    aka: ['Ent Credit Union'], as: 'Ent Credit Union',
    note: 'Ent and Wings are now one credit union. If you joined through Wings, pick Wings Credit Union instead.',
  }),
  union('ESL Federal Credit Union', 'www.esl.org'),
  union('Fairwinds Credit Union', 'www.fairwinds.org', { aka: ['Fairwinds'] }),
  union('First Community Credit Union', 'www.firstcommunity.com'),
  union('First Tech Federal Credit Union', 'www.firsttechfed.com', { aka: ['First Tech'] }),
  union('Global Credit Union', 'www.globalcu.org', { aka: ['Alaska USA'] }),
  union('Golden 1 Credit Union', 'www.golden1.com', { aka: ['Golden 1'] }),
  union('GreenState Credit Union', 'www.greenstate.org', { aka: ['GreenState'] }),
  union('GTE Financial', 'www.gtefinancial.org'),
  union('Horizon Credit Union', 'www.hzcu.org'),
  union('Jovia Financial', 'www.jovia.org', { aka: ['Jovia'] }),
  union('Lake Michigan Credit Union', 'www.lmcu.org', { aka: ['LMCU'] }),
  union('Landmark Credit Union (Wisconsin)', 'www.landmarkcu.com'),
  union('LGE Community Credit Union', 'www.lgeccu.org'),
  union('Mission Federal Credit Union', 'www.missionfed.com', { aka: ['Mission Fed'] }),
  union('Mountain America Credit Union', 'www.macu.com', { aka: ['Mountain America', 'MACU'] }),
  union('NASA Federal Credit Union', 'www.nasafcu.com'),
  union('OnPoint Community Credit Union', 'www.onpointcu.com', { aka: ['OnPoint'] }),
  union('Oregon State Credit Union', 'www.oregonstatecu.com'),
  union('Partners Federal Credit Union', 'www.partnersfcu.org'),
  union('Patelco Credit Union', 'www.patelco.org', { aka: ['Patelco'] }),
  union('PenFed Credit Union', 'www.penfed.org', { aka: ['PenFed', 'Pentagon Federal'] }),
  union('PSECU', 'www.psecu.com', { aka: ['Pennsylvania State Employees Credit Union'] }),
  union('Randolph-Brooks Federal Credit Union', 'www.rbfcu.org', { aka: ['RBFCU'] }),
  union('Redwood Credit Union', 'www.redwoodcu.org'),
  union('Rogue Credit Union', 'www.roguecu.org'),
  union('SAFE Credit Union', 'www.safecu.org'),
  union('San Diego County Credit Union', 'www.sdccu.com', { aka: ['SDCCU'] }),
  union('San Francisco Fire Credit Union', 'www.sffirecu.org'),
  union('SchoolsFirst Federal Credit Union', 'www.schoolsfirstfcu.org', { aka: ['SchoolsFirst'] }),
  union('Security Service Federal Credit Union', 'www.ssfcu.org', { aka: ['Security Service', 'SSFCU'] }),
  union('Service Credit Union', 'servicecu.org'),
  union('Space Coast Credit Union', 'www.sccu.com', { aka: ['SCCU'] }),
  union('Star One Credit Union', 'www.starone.org', { aka: ['Star One'] }),
  union('State Department Federal Credit Union', 'www.sdfcu.org', { aka: ['SDFCU'] }),
  union('State Employees’ Credit Union (NC)', 'www.ncsecu.org', { find: ['SECU'] }),
  union('Summit Credit Union (Wisconsin)', 'www.summitcreditunion.com'),
  union('Suncoast Credit Union', 'www.suncoastcreditunion.com', { aka: ['Suncoast'] }),
  union('Tower Federal Credit Union', 'www.towerfcu.org'),
  union('UNIFY Financial Credit Union', 'www.unifyfcu.com', { aka: ['UNIFY'] }),
  union('United Federal Credit Union', 'www.unitedfcu.com'),
  union('Unitus Community Credit Union', 'www.unitusccu.com', { aka: ['Unitus'] }),
  union('University Federal Credit Union', 'www.ufcu.org', { aka: ['UFCU'] }),
  union('UW Credit Union', 'www.uwcu.org'),
  union('VyStar Credit Union', 'www.vystarcu.org', { aka: ['VyStar'] }),
  union('Wescom Credit Union', 'www.wescom.org', { aka: ['Wescom'] }),
  union('Wings Credit Union', 'www.wingscu.com', { aka: ['Wings Financial'] }),

  wallet('Ameriprise', 'www.ameriprise.com'),
  wallet('Betterment', 'www.betterment.com'),
  wallet('Bluebird', 'www.bluebird.com'),
  wallet('Charles Schwab', 'www.schwab.com', { aka: ['Schwab'] }),
  wallet('E*TRADE', 'www.etrade.com', { aka: ['ETrade'] }),
  wallet('Edward Jones', 'www.edwardjones.com'),
  wallet('Fidelity Investments', 'www.fidelity.com', { aka: ['Fidelity Cash Management', 'Fidelity Visa'] }),
  wallet('Green Dot', 'www.greendot.com'),
  wallet('M1', 'www.m1.com', { aka: ['M1 Finance'] }),
  wallet('Merrill', 'www.merrilledge.com', { aka: ['Merrill Edge', 'Merrill Lynch'] }),
  wallet('Morgan Stanley', 'www.morganstanley.com'),
  wallet('Netspend', 'www.netspend.com'),
  wallet('Revolut', 'www.revolut.com'),
  wallet('Robinhood', 'robinhood.com'),
  wallet('Vanguard', 'www.vanguard.com'),
  wallet('Wealthfront', 'www.wealthfront.com'),
  wallet('Wise', 'wise.com', { aka: ['TransferWise'] }),
]

const POPULAR_COUNT = 12

/**
 * Icons are each institution's own favicon, saved in public/banks/<id>.png.
 * They're served from Veravo rather than fetched from the bank or an icon
 * service, so nobody else learns which banks someone looks at. These have
 * none that's usable (too small, missing, or their web software's default),
 * so they show initials.
 */
const NO_ICON = new Set([
  'bank-of-hawaii', 'bread-financial', 'cathay-bank', 'columbia-bank-west', 'commerce-bank', 'customers-bank',
  'dollar-bank', 'east-west-bank', 'enterprise-bank-trust', 'first-financial-bank-ohio', 'nbt-bank',
  'pinnacle-bank-southeast', 'seacoast-bank', 'security-service-federal-credit-union', 'united-bank-mid-atlantic',
])

export const KINDS = [
  { id: 'bank',   label: 'Banks' },
  { id: 'card',   label: 'Cards' },
  { id: 'union',  label: 'Credit unions' },
  { id: 'wallet', label: 'Payment apps and investing' },
]

/** Lower case, accents and punctuation dropped: "BB&T" → "bb t", "Sam’s" → "sams". */
const plain = s => s.normalize('NFKD').toLowerCase()
  .replace(/[\u0300-\u036f'’.*]/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()

export const BANKS = LIST.map((b, i) => {
  const id = plain(b.name).replace(/ /g, '-')
  return {
    aka: [], find: [], steps: null, note: null, phone: false, noCsv: false,
    ...b,
    id,
    as:      b.as ?? b.name,
    url:     `https://${b.site}${b.path ?? '/'}`,
    domain:  b.site.replace(/^www\./, ''),
    icon:    NO_ICON.has(id) ? null : `/banks/${id}.png`,
    popular: i < POPULAR_COUNT,
  }
})

export const POPULAR = BANKS.filter(b => b.popular)

const byName = (a, b) => a.name.localeCompare(b.name)
export const banksOfKind = kind => BANKS.filter(b => b.kind === kind).sort(byName)

/** How well a bank fits what was typed. Lower is better, null is no match. */
function rank(b, q) {
  const names = [b.name, ...b.aka].map(plain)
  if (names.some(n => n === q))                  return 0
  if (names.some(n => n.startsWith(q)))          return 1
  if (names.some(n => ` ${n}`.includes(` ${q}`))) return 2
  if (b.find.map(plain).some(n => ` ${n}`.includes(` ${q}`))) return 3
  // "citynational" or "keybank" typed without the space, and web addresses.
  const tight = q.replace(/ /g, '')
  if (tight.length > 2 && [...names.map(n => n.replace(/ /g, '')), plain(b.domain).replace(/ /g, '')]
    .some(n => n.startsWith(tight)))             return 4
  return null
}

export function searchBanks(query) {
  const q = plain(query)
  if (!q) return []
  return BANKS
    .map(b => ({ b, r: rank(b, q) }))
    .filter(x => x.r !== null)
    .sort((x, y) => x.r - y.r || y.b.popular - x.b.popular || byName(x.b, y.b))
    .map(x => x.b)
}

/**
 * Which institution an account belongs to, going by the name the user gave it:
 * "Chase Checking" → Chase. The longest name that fits wins, so "First
 * Citizens" isn't taken for Citizens. Null when nothing fits.
 *
 * Plenty of small banks share a word with a big one, so a name that carries on
 * like a different institution ("Citizens National Bank") is left unmatched.
 * Better no link than the wrong bank's.
 */
const OTHER_BANK = /^ (national|community|state|federal|trust|county|valley|savings bank|credit union)\b/

export function bankForAccount(accountName) {
  const text = ` ${plain(accountName ?? '')} `
  let best = null, bestLength = 0
  for (const b of BANKS) {
    for (const n of [b.name, ...b.aka].map(plain)) {
      const at = text.indexOf(` ${n} `)
      if (at < 0 || n.length <= bestLength) continue
      if (OTHER_BANK.test(text.slice(at + 1 + n.length))) continue
      best = b; bestLength = n.length
    }
  }
  return best
}

/** The steps to show, with the dates filled in. */
export function stepsFor(b, dates) {
  return (b?.steps ?? GENERIC_STEPS).map(s => s.replace('{dates}', dates))
}
