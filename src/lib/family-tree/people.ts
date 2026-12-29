/**
 * The Hudson family tree — research data.
 *
 * Every person records where the information came from. Nothing here is a
 * guess dressed up as a fact: each entry carries its sources, and where a link
 * rests on family memory rather than a document, it says so in plain words.
 */

export interface SourceRef {
  label: string;
  url?: string;
  detail?: string;
}

export interface Person {
  id: string;
  name: string;
  /** Name at birth, when different from the name they went by. */
  birthName?: string;
  nickname?: string;
  /** "?" where no source states it — the chart stays neutral rather than guessing. */
  sex: "M" | "F" | "?";
  birth?: string;
  birthPlace?: string;
  death?: string;
  deathPlace?: string;
  burial?: string;
  /** Father's id. */
  father?: string;
  /** Mother's id. */
  mother?: string;
  /** What the link to the parents above rests on — the record, or the person who said so. */
  evidence?: string;
  marriage?: string;
  occupation?: string;
  notes?: string[];
  sources?: SourceRef[];
  /** Spouse or partner, shown on the card. Free text: they need no entry of their own. */
  spouse?: string;
  /**
   * Living, as far as is known. Genealogy on the living comes from the family,
   * not from records — and their details stay out of anything shared publicly.
   */
  living?: boolean;
}

const FG = (id: string, name: string): SourceRef => ({
  label: `Find a Grave — ${name}`,
  url: `https://www.findagrave.com/memorial/${id}`,
});

const NORA: SourceRef = {
  label: "Nora Florence Hudson obituary (2001)",
  url: "https://www.genealogybuff.com/tx/ellis/webbbs_config.pl/noframes/read/30",
  detail: "Names all seven children with their spouses and towns.",
};

const RWH_SR: SourceRef = {
  label: "Richard Hudson Sr. memorial — thehudsonfam.com",
  url: "https://www.thehudsonfam.com/richard-hudson-sr",
};

const RWH_JR: SourceRef = {
  label: "Robert W. Hudson Jr. obituary — San Antonio Express-News, 2006",
  url: "https://www.legacy.com/us/obituaries/sanantonio/name/robert-hudson-obituary?id=50137236",
};

const FAMILY: SourceRef = {
  label: "Richard Hudson Jr.'s own account, December 2026",
  detail:
    "Given from personal knowledge of the family rather than from a document. Recorded as the family tells it, and noted as such wherever it is the only source.",
};

const MOAKBOOK: SourceRef = {
  label: "Moak and Related Families, 1740\u20131960",
  url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
  detail:
    "A published family history that lists each couple's children in birth order. The scan is OCR'd and some printed dates are garbled, so dates taken from it are cross-checked against grave records where possible.",
};

const FG_MOAK: SourceRef = {
  label: "Find a Grave \u2014 Moak family memorials, Lincoln County, Mississippi",
  url: "https://www.findagrave.com/memorial/35116701/sarah-jane-brown",
  detail:
    "Supplies dates for the Moak siblings. Its parent listings are unreliable here \u2014 it assigns Middleton Sr.'s older children to Matilda Jane Rushing, who was born in 1835 and so cannot be their mother. The published genealogy's division by wife is followed instead.",
};

const TXMAR: SourceRef = {
  label: "Texas Marriage Index, 1966\u20132024 \u2014 Texas DSHS",
  url: "https://texasmarriagerecords.org/",
  detail:
    "The state's own index of marriage licence applications, searchable free. It gives both spouses' names, their ages, the date and the county \u2014 but not parents, so it dates a marriage and a change of name without proving whose daughter or son someone is.",
};

const HCTN: SourceRef = {
  label: "Hamilton County, Tennessee marriage licence index \u2014 County Clerk",
  url: "https://marriagelicense.hamiltontn.gov/PublicScreens/LicenseSearch.aspx",
  detail:
    "The county clerk's own searchable index for Chattanooga and the rest of Hamilton County, covering 1857 through 3 August 2021. Each entry gives both applicants' full names, the date, the officiant, the ceremony type, the book and page, and each applicant's county of residence and state of birth. It names no parents, and it stops in August 2021, so anything later has to be asked of the clerk directly.",
};

const MCP_JR: SourceRef = {
  label: "Claude Eugene McPherson Jr. obituary \u2014 Angel Funeral Home, 2024",
  url: "https://www.angelfunerals.com/obituaries/claudeeugene-mcphersonjr",
  detail:
    "Born 15 April 1952 in Dallas to Claude and Alyene McPherson; died 9 March 2024 at 71, of Kaufman, Texas. Survived by his wife Deborah and sons Claude Eugene McPherson III and Daniel Isaiah Dymek.",
};

const DEB: SourceRef = {
  label: "Deborah Kay McPherson obituary — Angel Funeral Home, 2025",
  url: "https://www.angelfunerals.com/obituaries/deborah-mcpherson",
};

export const PEOPLE: Record<string, Person> = {
  // ─────────────────────────── Generation 1 ───────────────────────────
  "richard-jr": {
    id: "richard-jr",
    name: "Richard Wayne Hudson Jr.",
    sex: "M",
    birth: "23 December 1987",
    birthPlace: "Dallas County, Texas",
    father: "richard-sr",
    evidence:
      "His father's memorial lists him among his surviving children, and his own Texas birth record places his birth in Dallas County.",
    sources: [
      {
        label: "Texas birth record, Richard Wayne Hudson Jr. (as read by Richard)",
        detail:
          "Place of birth: Dallas County, Texas. Filed 1 March 1988.",
      },
      {
        label: "Richard Hudson Sr. memorial — thehudsonfam.com",
        url: "https://www.thehudsonfam.com/richard-hudson-sr",
        detail:
          'Survived by his children, listed as "Richard Hudson Jr. & Jirah Pigte". The page pairs the two names without saying how they are connected; they are not married, so no spouse is recorded here.',
      },
    ],
  },

  // ─────────────────────────── Generation 2 ───────────────────────────
  "richard-sr": {
    id: "richard-sr",
    name: "Richard Wayne Hudson Sr.",
    sex: "M",
    birth: "16 May 1964",
    death: "28 December 2025",
    deathPlace: "Lewisville, Denton County, Texas",
    father: "robert-winston",
    mother: "nora-odom",
    evidence:
      "Named in his mother's 2001 obituary as \"son Richard W. Hudson Sr.\" and listed among Robert and Nora's children.",
    notes: [
      "Resident of Lewisville, Texas. His estate is the subject of the Denton County probate matter.",
      "His memorial page lists six children. Three are his own: Ashley Govea, Richard Jr. and Wendy Hilton. Rick Brown, Tim Brown and Alicia Douglas are step-children, so they are listed as step-family rather than drawn in the tree.",
      "Survived by his siblings Vonda Hutchings, Belinda Luther, Ernie Hudson and Carol Rahmani.",
      "Married Shelley Renae Baker in 1984. He later married Loise Marie Greer, who appears as \"daughter-in-law Lois of Plano\" in his mother's 2001 obituary.",
    ],
    sources: [
      {
        label: "Richard Wayne Hudson obituary — Neptune Society, Plano TX",
        url: "https://neptunesociety.com/obituaries/plano-tx/richard-hudson-12684770",
        detail: "Born 16 May 1964, died 28 December 2025, aged 61, of Lewisville, Texas.",
      },
      {
        label: "Richard Hudson Sr. memorial — thehudsonfam.com",
        url: "https://www.thehudsonfam.com/richard-hudson-sr",
      },
      {
        label: "Nora Florence Hudson obituary (2001)",
        url: "https://www.genealogybuff.com/tx/ellis/webbbs_config.pl/noframes/read/30",
      },
    ],
  },
  // ─────────────────────────── Generation 3 ───────────────────────────
  "robert-winston": {
    id: "robert-winston",
    name: "Robert Winston Hudson Sr.",
    sex: "M",
    birth: "7 June 1931",
    birthPlace: "Corpus Christi, Nueces County, Texas",
    death: "7 November 1984",
    burial: "Restland Memorial Park, Dallas, Texas — Garden of the Good Shepherd",
    father: "john-leroy",
    mother: "bonnie-lee",
    evidence:
      "Two independent sources agree: his Find a Grave memorial names both parents, and his Social Security NUMIDENT record names John L. Hudson and Bonnie L. Johnson.",
    notes: [
      "He and Nora had seven children: Vonda, Robert Jr., Deborah Kay, Carol Ann, Ernest Taylor, Belinda and Richard Wayne Sr.",
    ],
    sources: [
      FG("101164027", "Robert Winston Hudson Sr."),
      {
        label: "Social Security NUMIDENT record (via SortedByName)",
        url: "https://sortedbyname.com/letter_j/johnson/bonniel_johnson_2.html",
        detail:
          "Son of JOHN L HUDSON and BONNIE L JOHNSON; born 7 June 1931 in Corpus Christi; died November 1984.",
      },
    ],
  },
  "nora-odom": {
    id: "nora-odom",
    name: "Nora Florence Odom",
    sex: "F",
    birth: "31 May 1934",
    birthPlace: "Longview, Gregg County, Texas",
    death: "10 July 2001",
    deathPlace: "Garland, Dallas County, Texas",
    burial: "Restland Memorial Park, Dallas, Texas — Garden of the Good Shepherd",
    father: "albert-odom",
    mother: "annie-avis",
    evidence:
      "The Texas Department of Health birth index for Gregg County, 1934, lists her by name and exact birth date with both parents — a primary record.",
    notes: [
      "Her 2001 graveside service at Restland was conducted by three of her sons: Robert Winston, Ernest Taylor and Richard Hudson.",
      "The obituary names an uncle, Joe Bailey Williams of Cunningham, Lamar County — a link in her mother's or father's family that is not yet traced.",
    ],
    sources: [
      {
        label: "Texas Dept. of Health — Gregg County birth index, 1934",
        url: "https://www.txgenwebcounties.net/archives/gregg/vitals/births/1934/gregb34b.txt",
        detail:
          '"Odom, Nora Florance  5-31-1934  F  Annie Avis  Albert C. Odom  Gregg"',
      },
      FG("101164092", "Nora Florence Odom Hudson"),
      {
        label: "Obituary, July 2001 (Green Funeral Home, Ferris TX)",
        url: "https://www.genealogybuff.com/tx/ellis/webbbs_config.pl/noframes/read/30",
      },
    ],
  },

  // ─────────────────────────── Generation 4 ───────────────────────────
  "john-leroy": {
    id: "john-leroy",
    name: "John Leroy Hudson",
    birthName: "John Gracie Wynne",
    nickname: "Ray",
    sex: "M",
    birth: "5 January 1895",
    birthPlace: "Norman, Cleveland County, Oklahoma",
    death: "21 January 1940",
    deathPlace: "Houston, Harris County, Texas",
    burial: "Rosewood Cemetery, Humble, Harris County, Texas",
    marriage: "23 May 1920, Bogalusa, Washington Parish, Louisiana",
    father: "william-obadiah",
    mother: "lular-haltom",
    evidence:
      "His memorial names William Obadiah Wynne and Lular Haltom as parents. Independently, a Wynne cousin posting in 2006 confirmed the same couple and held a photograph of them with John seated between them.",
    notes: [
      "The surname break in this family. He was born a Wynne and took the name Hudson as an adult; the name has descended to Richard through him.",
      "Family account: he went AWOL from the Army after a sergeant assaulted him, believed he had killed the man in the fight that followed, and fled under a new name. His sons asked their grandfather Wynne after his death whether to change back; he told them to stay Hudsons.",
      "His children by Bonnie: Colleen, John Leroy, William Ezekiel, Robert Winston, Daniel Glen and Bonnie Louise.",
    ],
    sources: [
      FG("157158092", "John Leroy Hudson"),
      {
        label: 'Genforum "Texas Wynnes..maybe Oklahoma?" — posted by Robert Hudson Jr., 2003',
        url: "https://www.genforum.genealogy.com/forum/surnames/topics/wynne/877/",
        detail:
          "His grandson writes: \"Recently found out my grandfather's real name..John Grace Wynne. He changed it to Lee Roy Hudson.\"",
      },
      {
        label: "Genforum reply from Grace Harris Reynolds, 2006",
        url: "https://www.genforum.genealogy.com/forum/surnames/topics/wynne/1377/",
        detail:
          'A Wynne cousin: "My grandmother, Lelar Wynne Harris, was a sister to your John Grace Wynne. I also have a picture of their parents, Wm Obadiah Wynne & Lular Haltom Wynne."',
      },
    ],
  },
  "bonnie-lee": {
    id: "bonnie-lee",
    name: "Bonnie Lee Johnston",
    sex: "F",
    birth: "29 November 1903",
    birthPlace: "Pearlhaven, Lincoln County, Mississippi",
    death: "10 April 1964",
    deathPlace: "Houston, Harris County, Texas",
    burial: "Forest Lawn Cemetery, Houston, Texas",
    father: "samuel-ezekiel",
    mother: "martha-moak",
    evidence:
      "Named with her exact birth date as the second child of Samuel Ezekiel Johnston and Martha Josephine Moak in a published 1960 family history, and again on her memorial.",
    notes: [
      "Married second a Mr. Wilder after John Leroy's death.",
      "The 1960 Moak genealogy, compiled while she was living, records her marriage on 23 May 1920 and her home in Houston.",
    ],
    sources: [
      FG("192242134", 'Bonnie Lee "Hudson" Johnston Wilder'),
      {
        label:
          "Lennox L. Moak, The Moak and Related Families of South Carolina and Mississippi, 1740–1960, p. 104",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
        detail:
          '"Bonnie Lee Johnston, born November 29, 1903, in Pearlhaven, Miss. On May 23, 1920, she married… They live in Houston, Texas."',
      },
    ],
  },
  "albert-odom": {
    id: "albert-odom",
    name: "Albert C. Odom",
    sex: "M",
    evidence:
      "Known only from the 1934 Gregg County birth index entry for his daughter. His own parents have not been identified — this is where the Odom line currently stops.",
    notes: [
      "Living in Gregg County, Texas in 1934.",
      "Going further back on this line needs the actual birth certificate from Texas Vital Statistics, or the 1940 census for Gregg County.",
    ],
    sources: [
      {
        label: "Texas Dept. of Health — Gregg County birth index, 1934",
        url: "https://www.txgenwebcounties.net/archives/gregg/vitals/births/1934/gregb34b.txt",
      },
    ],
  },
  "annie-avis": {
    id: "annie-avis",
    name: "Annie Avis",
    sex: "F",
    evidence:
      "Known only from the 1934 Gregg County birth index, which records mothers under their maiden names — so Avis is very likely her birth surname. Her parents have not been identified.",
    notes: [
      "The 2001 obituary of her daughter names an uncle, Joe Bailey Williams of Cunningham, Lamar County, Texas. He is a strong lead for this side of the family.",
    ],
    sources: [
      {
        label: "Texas Dept. of Health — Gregg County birth index, 1934",
        url: "https://www.txgenwebcounties.net/archives/gregg/vitals/births/1934/gregb34b.txt",
      },
    ],
  },

  // ─────────────────────────── Generation 5 ───────────────────────────
  "william-obadiah": {
    id: "william-obadiah",
    name: "William Obadiah Wynne",
    sex: "M",
    birth: "4 December 1859",
    birthPlace: "Wright County, Missouri",
    death: "14 March 1943",
    deathPlace: "Norman, Cleveland County, Oklahoma",
    burial: "Blackburn Cemetery, Norman, Oklahoma",
    marriage: "5 November 1885, Parker County, Texas",
    father: "thomas-j-wynne",
    mother: "amanda-beene",
    evidence:
      "Recorded as their son in two independent compiled lines, and in a detailed family account written by a great-grandson that places him as a small child in Missouri while his father was away at the war.",
    notes: [
      "Family story: as a small boy in Missouri, with his father away in the Confederate army, he told Union soldiers who were trying to take the family's last horse, \"Just wait until my papa returns, he'll get you Yankees with his long knife!\"",
    ],
    sources: [
      {
        label: "WikiTree — Wynne surname index",
        url: "https://www.wikitree.com/genealogy/WYNNE",
        detail: "William Obadiah Wynne: 04 Dec 1859 Wright, Missouri – 14 Mar 1943 Norman, Cleveland, Oklahoma.",
      },
      {
        label: "The History of the Haltom Family (Patrick R. Pearsey, 1999)",
        url: "https://www.etherton.net/THE%20HISTORY%20OF%20THE%20HALTOM%20FAMILY%20v%2010%20Jul%202009.pdf",
        detail: "Records the marriage of Lular Haltom to William O. Wynne, 5 Nov 1885, Parker County, Texas.",
      },
    ],
  },
  "lular-haltom": {
    id: "lular-haltom",
    name: "Lelular Haltom",
    nickname: "Lular",
    sex: "F",
    birth: "September 1865",
    birthPlace: "Springtown, Parker County, Texas",
    death: "1945",
    deathPlace: "Cleveland County, Oklahoma",
    burial: "Blackburn Cemetery, Norman, Oklahoma",
    father: "ebenezer-haltom",
    mother: "pearlene-duncan",
    evidence:
      "Listed as the daughter of Ebenezer C. Haltom and Pearlene Ann Duncan in a published Haltom family history, which gives her marriage, birthplace, burial and first child — all matching other records.",
    sources: [
      {
        label: "The History of the Haltom Family (Patrick R. Pearsey, 1999)",
        url: "https://www.etherton.net/THE%20HISTORY%20OF%20THE%20HALTOM%20FAMILY%20v%2010%20Jul%202009.pdf",
        detail:
          '"Lular Haltom b.Sept. 1865 d.1945 m.11-5-1885 William O. Wynne (Parker Co. TX.) Born Springtown, Parker Co. Tx., died Cleveland Co. Ok. Buried at Blackburn Cemetery, Norman, OK."',
      },
      FG("157158092", "John Leroy Hudson — parents listed"),
    ],
  },
  "samuel-ezekiel": {
    id: "samuel-ezekiel",
    name: "Samuel Ezekiel Johnston",
    sex: "M",
    birth: "25 May 1875",
    death: "18 August 1950",
    marriage: "November 1900",
    occupation: "Sawmill work",
    father: "nathaniel-bailey",
    mother: "elizabeth-coon",
    evidence:
      "A footnote in the published Moak genealogy gives his parents by name and dates. A separate WikiTree profile for Nathaniel Bailey Johnson agrees on those dates.",
    sources: [
      {
        label: "Moak and Related Families, 1740–1960, p. 104 and footnote",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
        detail:
          '"Mr. Johnston\'s parents: (a) Nathaniel Bailey Johnston, born December 29, 1840, and died April 5, 1884; and (b) Elizabeth Coom."',
      },
      FG("192242134", "Bonnie Lee Johnston Wilder — parents listed"),
    ],
  },
  "martha-moak": {
    id: "martha-moak",
    name: "Martha Josephine Moak",
    sex: "F",
    birth: "23 September 1883",
    birthPlace: "Lincoln County, Mississippi",
    death: "21 November 1940",
    father: "middleton-jr",
    mother: "frances-sasser",
    evidence:
      "Named as the third child of Middleton Monroe Moak Jr. and Frances W. Sasser in the published Moak genealogy, with her full marriage and children listed.",
    sources: [
      {
        label: "Moak and Related Families, 1740–1960, pp. 103–104",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
        detail:
          '"Martha Josephine Moak was born September 23, 1883, in Lincoln County, Miss., and died November 21, 1940. In November she married Samuel Ezekiel Johnston."',
      },
      {
        label: "WikiTree — James Albert Moak (brother)",
        url: "https://www.wikitree.com/wiki/Moak-430",
      },
    ],
  },

  // ─────────────────────────── Generation 6 ───────────────────────────
  "thomas-j-wynne": {
    id: "thomas-j-wynne",
    name: "Thomas J. Wynne",
    sex: "M",
    birth: "11 May 1838",
    birthPlace: "Robertson County, Tennessee",
    death: "3 November 1898",
    deathPlace: "Cleveland County, Oklahoma",
    burial: "Blackburn Cemetery, Norman, Oklahoma",
    occupation: "Farmer; Confederate soldier",
    father: "obadiah-wynne",
    mother: "frances-kirk",
    evidence:
      "Appears as Obadiah's son in a compiled Wynne genealogy of roughly 100 pages, and independently in a family account naming Obadiah as his father.",
    notes: [
      "Served as private and 2nd sergeant, Company A, 34th Tennessee Infantry (also called the 4th Confederate Tennessee Infantry).",
      "Family account: he walked home to Wright County, Missouri after the war, emaciated, with no one along the way willing to feed him. The family later moved to Texas and then to Oklahoma.",
      "His widow Amanda applied for his Confederate pension in Oklahoma.",
    ],
    sources: [
      {
        label: "WikiTree — Wynne surname index",
        url: "https://www.wikitree.com/genealogy/WYNNE",
        detail: "Thomas J. Wynne: 11 May 1838 Robertson, Tennessee – 03 Nov 1898 Cleveland, Oklahoma.",
      },
      {
        label: "Family account posted to CivilWarTalk, 2015",
        url: "https://civilwartalk.com/threads/john-c-fremont-in-missouri-genealogy-question.115358/",
        detail: "Written by a descendant; gives his service record, the walk home, and his father Obadiah.",
      },
    ],
  },
  "amanda-beene": {
    id: "amanda-beene",
    name: "Amanda Jane Beene",
    sex: "F",
    evidence:
      "Her marriage to Thomas J. Wynne is well attested in compiled Wynne lines and in the family's pension story, but her own parents have not been established in the sources searched.",
    notes: [
      "Family account: her family in Tennessee were prosperous farmers and slaveholders. She brought an enslaved or formerly enslaved woman with her to Missouri.",
      "The Beene and Wynne families intermarried repeatedly — several of Obadiah Wynne's siblings also married Beenes.",
    ],
    sources: [
      {
        label: "Compiled Wynne genealogy quoted on Genealogy.com",
        url: "https://www.genealogy.com/forum/surnames/topics/wynne/462/",
        detail: "Line given as: Obadiah Wynne – Frances Kirk → Thomas J Wynne – Amanda Jane Beene.",
      },
      {
        label: "Family account posted to CivilWarTalk, 2015",
        url: "https://civilwartalk.com/threads/john-c-fremont-in-missouri-genealogy-question.115358/",
      },
    ],
  },
  "ebenezer-haltom": {
    id: "ebenezer-haltom",
    name: "Ebenezer C. Haltom",
    sex: "M",
    birth: "about 1825",
    birthPlace: "Madison County, Tennessee",
    occupation: "Farmer; Confederate cavalryman",
    father: "john-haltom",
    mother: "sallie-haltom",
    evidence:
      "Given as the son of John and Sallie Haltom in the published Haltom family history, which also places him in his parents' household in the 1860 census.",
    notes: [
      "Granted 78 acres in Union County, Arkansas in 1859.",
      "Served as a private in Company H, 3rd Arkansas Cavalry.",
      "Living in Parker County, Texas by 1880 — which is how the family came to be where his daughter Lular married a Wynne.",
    ],
    sources: [
      {
        label: "The History of the Haltom Family (Patrick R. Pearsey, 1999)",
        url: "https://www.etherton.net/THE%20HISTORY%20OF%20THE%20HALTOM%20FAMILY%20v%2010%20Jul%202009.pdf",
        detail:
          '"Ebenezer C. Haltom was born ca.1825 in Madison County, Tennessee to John and Sallie Haltom. Married to Pearlene Ann Duncan, born ca.1835, Tennessee."',
      },
    ],
  },
  "pearlene-duncan": {
    id: "pearlene-duncan",
    name: "Pearlene Ann Duncan",
    sex: "F",
    birth: "about 1835",
    birthPlace: "Tennessee",
    evidence:
      "Her marriage is recorded in the Haltom family history; her own parents are not given there and have not been found elsewhere.",
    sources: [
      {
        label: "The History of the Haltom Family (Patrick R. Pearsey, 1999)",
        url: "https://www.etherton.net/THE%20HISTORY%20OF%20THE%20HALTOM%20FAMILY%20v%2010%20Jul%202009.pdf",
      },
    ],
  },
  "nathaniel-bailey": {
    id: "nathaniel-bailey",
    name: "Nathaniel Bailey Johnston",
    sex: "M",
    birth: "29 December 1840",
    birthPlace: "Pike County, Mississippi",
    death: "5 April 1884",
    deathPlace: "Pike County, Mississippi",
    occupation: "Confederate soldier",
    father: "nathaniel-sr",
    mother: "mary-whittington",
    evidence:
      "Placed in Nathaniel Sr.'s household in the 1850 and 1860 Pike County censuses; the surname is recorded both as Johnston and Johnson in different records.",
    notes: [
      "Served in a Mississippi regiment; a compiled service record survives in the National Archives.",
      "Living at Bogue Chitto, Lincoln County, Mississippi in 1880.",
    ],
    sources: [
      {
        label: "WikiTree — Nathaniel Bailey Johnson (1840–1884)",
        url: "https://www.wikitree.com/wiki/Johnson-68107",
        detail: "Cites the 1850, 1860, 1870 and 1880 US censuses and his Confederate service record.",
      },
      {
        label: "Moak and Related Families, 1740–1960, p. 104 footnote",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
      },
    ],
  },
  "elizabeth-coon": {
    id: "elizabeth-coon",
    name: "Louisa Elizabeth Coon",
    sex: "F",
    evidence:
      "Recorded as his wife in both the Moak genealogy (as \"Elizabeth Coom\") and on WikiTree (as Louisa Elizabeth Coon). Her parents are unknown.",
    sources: [
      {
        label: "WikiTree — Nathaniel Bailey Johnson",
        url: "https://www.wikitree.com/wiki/Johnson-68107",
      },
      {
        label: "Moak and Related Families, 1740–1960, p. 104 footnote",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
      },
    ],
  },
  "middleton-jr": {
    id: "middleton-jr",
    name: "Middleton Monroe Moak Jr.",
    sex: "M",
    birth: "10 May 1847",
    birthPlace: "Pike County, Mississippi",
    death: "5 April 1895",
    marriage: "1869",
    father: "middleton-sr",
    mother: "sarah-pate",
    evidence:
      "Documented in the published Moak genealogy and corroborated by his son's 1941 Louisiana death record, which names \"Middleton Moak & Frances Sasser\" as parents.",
    sources: [
      {
        label: "Moak and Related Families, 1740–1960, p. 103",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
      },
      {
        label: "WikiTree — James Albert Moak (son)",
        url: "https://www.wikitree.com/wiki/Moak-430",
        detail:
          "His Louisiana death record names his parents as Middleton Moak and Frances Sasser.",
      },
    ],
  },
  "frances-sasser": {
    id: "frances-sasser",
    name: "Frances W. Sasser",
    sex: "F",
    birth: "13 August 1853",
    birthPlace: "Bogue Chitto, Pike County, Mississippi",
    death: "8 August 1925",
    deathPlace: "Lincoln County, Mississippi",
    father: "james-sasser",
    mother: "martha-hollis",
    evidence:
      "A footnote in the Moak genealogy names her parents and gives their birthplaces and dates.",
    notes: ["After Middleton's death she married a Mr. Durk Porter."],
    sources: [
      {
        label: "Moak and Related Families, 1740–1960, p. 103 footnote",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
        detail:
          '"She was the daughter of James Gale Hale Sasser and Martha (Patsie) Hollis. Mr. Sasser was born in South Carolina, May 17, 1810, and died in Miss. in 1862."',
      },
    ],
  },

  // ─────────────────────────── Generation 7 ───────────────────────────
  "obadiah-wynne": {
    id: "obadiah-wynne",
    name: "Obadiah Wynne",
    sex: "M",
    birth: "about 1811",
    birthPlace: "Marion County, Tennessee",
    death: "about 1861, Missouri",
    marriage: "about 1828, Marion County, Tennessee",
    father: "john-wynne",
    mother: "mary-stjohn",
    evidence:
      "Listed as the sixth child of John Wynne and Mary St. John in a compiled Wynne genealogy of about 100 typewritten pages, and on WikiTree. The WikiTree profile itself cites only an unsourced family tree, so treat the generation above with care.",
    notes: [
      "Family account: killed in Missouri during the Civil War by soldiers under John C. Frémont. He was travelling to see his brother Anderson Wynne, was ordered to surrender his rifle, refused, and was shot. The story has been passed down in the family but is not independently documented.",
      "He and Frances had thirteen children.",
    ],
    sources: [
      {
        label: "WikiTree — Obadiah Wynne (abt. 1811)",
        url: "https://www.wikitree.com/wiki/Wynne-2910",
      },
      {
        label: "Compiled Wynne genealogy (Glandean Fletcher Branstetter), quoted 2001",
        url: "https://www.support.genealogy.com/forum/surnames/topics/wynn/845/",
        detail:
          "Lists John Wynne (b. 1760) m. Polly St. John and their children, including \"Obadiah Wynne: b. 1811 and md. Frances Kirk\", then Obadiah's thirteen children including Thomas J. Wynne b. 1838.",
      },
    ],
  },
  "frances-kirk": {
    id: "frances-kirk",
    name: "Frances Kirk",
    sex: "F",
    evidence:
      "Named as Obadiah's wife in two compiled Wynne lines. Her own parents are not recorded in them.",
    sources: [
      {
        label: "WikiTree — Obadiah Wynne",
        url: "https://www.wikitree.com/wiki/Wynne-2910",
      },
      {
        label: "Compiled Wynne genealogy quoted on Genealogy.com",
        url: "https://www.genealogy.com/forum/surnames/topics/wynne/462/",
      },
    ],
  },
  "john-haltom": {
    id: "john-haltom",
    name: "John Haltom",
    sex: "M",
    birth: "about 1790",
    death: "1860s",
    evidence:
      "The Haltom history places him as a probable son of William Haltom Jr., but says plainly that the Montgomery County, North Carolina courthouse fire of 1843 destroyed the records that would prove it. Above this point the Haltom line is reconstructed from census and land records with, in the compiler's own words, \"some educated guesswork\".",
    notes: [
      "Moved from Tennessee to Arkansas; living in Ouachita County, Arkansas in 1860 with his son Ebenezer.",
    ],
    sources: [
      {
        label: "The History of the Haltom Family (Patrick R. Pearsey, 1999)",
        url: "https://www.etherton.net/THE%20HISTORY%20OF%20THE%20HALTOM%20FAMILY%20v%2010%20Jul%202009.pdf",
      },
    ],
  },
  "sallie-haltom": {
    id: "sallie-haltom",
    name: "Sallie Haltom",
    sex: "F",
    evidence: "Known only as the mother named in the Haltom family history. Maiden name unrecorded.",
    sources: [
      {
        label: "The History of the Haltom Family (Patrick R. Pearsey, 1999)",
        url: "https://www.etherton.net/THE%20HISTORY%20OF%20THE%20HALTOM%20FAMILY%20v%2010%20Jul%202009.pdf",
      },
    ],
  },
  "nathaniel-sr": {
    id: "nathaniel-sr",
    name: "Nathaniel Johnston Sr.",
    sex: "M",
    birth: "about 1805",
    birthPlace: "Mississippi",
    death: "after 1870",
    father: "wiley-johnston",
    mother: "harriet-brown",
    evidence:
      "WikiTree gives his parents, but the Pike County Johnston families are badly tangled — researchers on the genealogy forums have been trying to separate the several Nathaniels since the 1990s. Treat this and everything above it on this line as a lead.",
    sources: [
      {
        label: "WikiTree — Nathaniel Bailey Johnson (son)",
        url: "https://www.wikitree.com/wiki/Johnson-68107",
      },
    ],
  },
  "mary-whittington": {
    id: "mary-whittington",
    name: "Mary Whittington",
    sex: "F",
    birth: "1814",
    birthPlace: "Amite County, Mississippi",
    father: "aaron-whittington",
    mother: "elizabeth-causey",
    evidence: "From the same WikiTree line as her husband; carries the same caution.",
    sources: [
      {
        label: "WikiTree — Nathaniel Bailey Johnson (son)",
        url: "https://www.wikitree.com/wiki/Johnson-68107",
      },
    ],
  },
  "middleton-sr": {
    id: "middleton-sr",
    name: "Middleton Moak",
    sex: "M",
    birth: "29 December 1807",
    birthPlace: "Richland County, South Carolina",
    death: "5 April 1875",
    father: "andrew-moak",
    mother: "catherine-dominey",
    evidence:
      "The Moak genealogy traces this line in detail from the family Bible of Andrew Moak and from South Carolina probate papers.",
    notes: [
      "Married four times. The Moak genealogy divides his children by wife: five by Sarah Elizabeth Corley (Margaret, Catherine, Nancy, Louise, Priscilla); five by Sarah Pate (Thomas Asa, William A., James E., Middleton Jr. and Julia); five by a third wife, Jane (Jane E., Jefferson, Zachariah, Richard, Caroline); and five by Matilda J. (Sarah, Martha Jane, Jacob A., Missouri E., John H.).",
      "Only Sarah Pate's children are drawn here, because she is the one of the four wives who is herself in this tree. The other fifteen are recorded in this note instead.",
      "The family moved from South Carolina to Mississippi in 1811, when his father Andrew brought them west.",
    ],
    sources: [
      {
        label: "Moak and Related Families, 1740–1960",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
      },
      {
        label: "WikiTree — Moak family",
        url: "https://www.wikitree.com/wiki/Moak-430",
      },
    ],
  },
  "sarah-pate": {
    id: "sarah-pate",
    name: "Sarah Pate",
    sex: "F",
    birth: "18 December 1817",
    death: "about 1852",
    deathPlace: "Amite County, Mississippi",
    father: "frank-pate",
    mother: "elizabeth-garlington",
    evidence: "Given in the Moak genealogy and on WikiTree.",
    sources: [
      {
        label: "WikiTree — Moak family",
        url: "https://www.wikitree.com/wiki/Moak-430",
      },
    ],
  },
  "james-sasser": {
    id: "james-sasser",
    name: "James Gale Hale Sasser",
    sex: "M",
    birth: "17 May 1810",
    birthPlace: "Richland County, South Carolina",
    death: "about 1862",
    deathPlace: "Mississippi",
    father: "joseph-sasser",
    mother: "mary-hart",
    evidence: "Named in the Moak genealogy footnote and traced further on WikiTree.",
    sources: [
      {
        label: "Moak and Related Families, 1740–1960, p. 103 footnote",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
      },
      {
        label: "WikiTree — Moak family",
        url: "https://www.wikitree.com/wiki/Moak-430",
      },
    ],
  },
  "martha-hollis": {
    id: "martha-hollis",
    name: "Martha Hollis",
    nickname: "Patsie",
    sex: "F",
    birth: "11 July 1812",
    birthPlace: "Richland County, South Carolina",
    death: "26 February 1886",
    father: "daniel-hollis",
    mother: "elizabeth-meredith",
    evidence: "Named in the Moak genealogy footnote and traced further on WikiTree.",
    sources: [
      {
        label: "Moak and Related Families, 1740–1960, p. 103 footnote",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
      },
      {
        label: "WikiTree — Moak family",
        url: "https://www.wikitree.com/wiki/Moak-430",
      },
    ],
  },

  // ─────────────────────────── Generation 8 ───────────────────────────
  "john-wynne": {
    id: "john-wynne",
    name: "John Wynne",
    sex: "M",
    birth: "14 December 1760",
    birthPlace: "Pittsylvania County, Colony of Virginia",
    death: "July 1815",
    deathPlace: "Sweetens Cove, Marion County, Tennessee",
    father: "william-wynne-1729",
    mother: "mary-harmon",
    evidence:
      "A well-known figure in Wynne research, carried by several independent compiled lines. The individual WikiTree profiles in this stretch are thinly sourced, so the dates are more reliable than the links.",
    notes: [
      "The furthest-back ancestor on this line with a recorded birth date. He was born a British subject in colonial Virginia, sixteen years before the Declaration of Independence.",
      "His children scattered across Tennessee; several married into the Beene family.",
    ],
    sources: [
      {
        label: "WikiTree — Wynne surname index",
        url: "https://www.wikitree.com/genealogy/WYNNE",
        detail:
          "John Wynne: 14 Dec 1760 Pittsylvania, Colony of Virginia – Jul 1815 Sweetens Cove, Marion County, Tennessee.",
      },
      {
        label: "WikiTree — Thomas Wynne Sr (son)",
        url: "https://www.wikitree.com/wiki/Wynne-1208",
      },
    ],
  },
  "mary-stjohn": {
    id: "mary-stjohn",
    name: "Mary St. John",
    nickname: "Polly",
    sex: "F",
    birth: "about 1772",
    birthPlace: "Campbell County, Colony of Virginia",
    death: "about February 1860",
    father: "thomas-stjohn",
    mother: "esther-floyd",
    evidence: "Carried consistently through the compiled Wynne lines and WikiTree.",
    sources: [
      {
        label: "WikiTree — Obadiah Wynne",
        url: "https://www.wikitree.com/wiki/Wynne-2910",
      },
    ],
  },
  "wiley-johnston": {
    id: "wiley-johnston",
    name: "Wiley Johnston",
    sex: "M",
    birth: "1786",
    birthPlace: "North Carolina",
    death: "1861",
    evidence: "Unsourced WikiTree link on the contested Pike County Johnston line.",
    sources: [
      { label: "WikiTree — Johnson-68107", url: "https://www.wikitree.com/wiki/Johnson-68107" },
    ],
  },
  "harriet-brown": {
    id: "harriet-brown",
    name: "Harriet C. Brown",
    sex: "F",
    birth: "about 1785",
    birthPlace: "South Carolina",
    death: "1874",
    evidence: "Unsourced WikiTree link on the contested Pike County Johnston line.",
    sources: [
      { label: "WikiTree — Johnson-68107", url: "https://www.wikitree.com/wiki/Johnson-68107" },
    ],
  },
  "aaron-whittington": {
    id: "aaron-whittington",
    name: "Aaron Whittington",
    sex: "M",
    birth: "1783",
    birthPlace: "Georgia",
    death: "after 1860",
    evidence: "Unsourced WikiTree link.",
    sources: [
      { label: "WikiTree — Johnson-68107", url: "https://www.wikitree.com/wiki/Johnson-68107" },
    ],
  },
  "elizabeth-causey": {
    id: "elizabeth-causey",
    name: "Elizabeth Causey",
    sex: "F",
    birth: "1787",
    birthPlace: "Suffolk, Nansemond, Virginia",
    death: "1884",
    evidence: "Unsourced WikiTree link.",
    sources: [
      { label: "WikiTree — Johnson-68107", url: "https://www.wikitree.com/wiki/Johnson-68107" },
    ],
  },
  "andrew-moak": {
    id: "andrew-moak",
    name: "Andrew Moak",
    sex: "M",
    birth: "1 March 1782",
    birthPlace: "Camden District, South Carolina",
    death: "1 March 1855",
    deathPlace: "Mississippi",
    evidence:
      "One of the best-documented people in this tree. The Moak genealogy quotes his own family Bible, Mississippi Baptist Association minutes, and the records of his estate.",
    notes: [
      "Moved his family from South Carolina to Mississippi in 1811.",
      "A delegate from Friendship Baptist Church to the Mississippi Baptist Association in 1836 and 1842.",
      "Buried in a family plot beside his home.",
      "Married twice — to Catherine Dominey, and after her death to Sussanah Dominey in 1821 — and had at least sixteen children.",
    ],
    sources: [
      {
        label: "Moak and Related Families, 1740–1960, ch. on Andrew Moak",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
      },
    ],
  },
  "catherine-dominey": {
    id: "catherine-dominey",
    name: "Catherine Dominey",
    sex: "F",
    birth: "15 July 1784",
    birthPlace: "South Carolina",
    death: "18 July 1821",
    father: "andrew-dorminy",
    mother: "margaret-dorminy",
    evidence: "Given in the Moak genealogy and on WikiTree.",
    sources: [
      {
        label: "Moak and Related Families, 1740–1960",
        url: "https://archive.org/stream/moakrelatedfamil00moak/moakrelatedfamil00moak_djvu.txt",
      },
      { label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" },
    ],
  },
  "frank-pate": {
    id: "frank-pate",
    name: "Frank William Pate",
    sex: "M",
    birth: "1790",
    death: "7 May 1856",
    deathPlace: "Lancaster, Camden District, South Carolina",
    father: "james-pate",
    evidence: "WikiTree link, not independently verified here.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "elizabeth-garlington": {
    id: "elizabeth-garlington",
    name: "Elizabeth Garlington",
    sex: "F",
    birth: "about 1795",
    birthPlace: "South Carolina",
    father: "christopher-garlington",
    evidence: "WikiTree link, not independently verified here.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "joseph-sasser": {
    id: "joseph-sasser",
    name: "Joseph Sasser",
    sex: "M",
    birth: "1 June 1750",
    death: "16 December 1806",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "mary-hart": {
    id: "mary-hart",
    name: "Mary Frances Hart",
    sex: "F",
    birth: "9 October 1790",
    birthPlace: "Columbia, Richland County, South Carolina",
    death: "1 June 1821",
    father: "john-hart",
    mother: "mary-gill",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "daniel-hollis": {
    id: "daniel-hollis",
    name: "Daniel W. Hollis",
    sex: "M",
    birth: "1780",
    death: "1823",
    deathPlace: "Fairfield, South Carolina",
    father: "john-hollis",
    mother: "nancy-knighton",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "elizabeth-meredith": {
    id: "elizabeth-meredith",
    name: "Elizabeth Meredith",
    sex: "F",
    birth: "about 1791",
    death: "1853",
    father: "thomas-meredith",
    mother: "abigail-neeley",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },

  // ─────────────────────────── Generation 9 ───────────────────────────
  "william-wynne-1729": {
    id: "william-wynne-1729",
    name: "William Wynne",
    sex: "M",
    birth: "10 August 1729",
    birthPlace: "Brunswick County, Colony of Virginia",
    death: "8 July 1808",
    father: "william-wynne-1699",
    mother: "frances-reade",
    evidence:
      "Carried by compiled Wynne lines that reach back to Colonel Robert Wynne of 17th-century Virginia. That descent is widely repeated and widely disputed; it has not been verified here and should be treated as a research lead.",
    sources: [
      { label: "WikiTree — Obadiah Wynne", url: "https://www.wikitree.com/wiki/Wynne-2910" },
      {
        label: "Compiled Wynne line posted to Genealogy.com, 2000",
        url: "https://www.genealogy.com/forum/surnames/topics/wynne/462/",
      },
    ],
  },
  "mary-harmon": {
    id: "mary-harmon",
    name: "Mary Cynthia Harmon",
    sex: "F",
    birth: "about 1735",
    birthPlace: "North Carolina",
    death: "17 July 1776",
    evidence: "From the same compiled Wynne line.",
    sources: [
      { label: "WikiTree — Obadiah Wynne", url: "https://www.wikitree.com/wiki/Wynne-2910" },
    ],
  },
  "thomas-stjohn": {
    id: "thomas-stjohn",
    name: "Thomas St. John",
    sex: "M",
    birth: "14 January 1746",
    birthPlace: "Little Cove, Franklin County, Province of Pennsylvania",
    death: "about 7 February 1834",
    evidence: "WikiTree link on the Wynne line.",
    sources: [
      { label: "WikiTree — Obadiah Wynne", url: "https://www.wikitree.com/wiki/Wynne-2910" },
    ],
  },
  "esther-floyd": {
    id: "esther-floyd",
    name: "Esther Floyd",
    sex: "F",
    birth: "4 April 1751",
    birthPlace: "Roath, Glamorgan, Wales",
    death: "10 March 1816",
    evidence:
      "WikiTree gives her birthplace as Roath in Glamorgan, Wales — the only ancestor in this tree recorded as born outside America or Ireland. Unverified, and worth checking before relying on it.",
    sources: [
      { label: "WikiTree — Obadiah Wynne", url: "https://www.wikitree.com/wiki/Wynne-2910" },
    ],
  },
  "andrew-dorminy": {
    id: "andrew-dorminy",
    name: "Andrew Dorminy",
    sex: "M",
    birth: "about 1754",
    death: "2 May 1817",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "margaret-dorminy": {
    id: "margaret-dorminy",
    name: "Margaret Dorminy",
    sex: "F",
    birth: "1750",
    death: "23 March 1842",
    evidence: "WikiTree link; maiden name unrecorded.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "james-pate": {
    id: "james-pate",
    name: "James Pate",
    sex: "M",
    birth: "about 1765",
    death: "1830",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "christopher-garlington": {
    id: "christopher-garlington",
    name: "Christopher P. Garlington V",
    sex: "M",
    birth: "1756",
    death: "10 April 1843",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "john-hart": {
    id: "john-hart",
    name: "John Bryan Hart",
    sex: "M",
    birth: "1755",
    death: "about 22 December 1822",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "mary-gill": {
    id: "mary-gill",
    name: "Mary Gill",
    sex: "F",
    birth: "about 1759",
    death: "about 1820",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "john-hollis": {
    id: "john-hollis",
    name: "John Hollis",
    sex: "M",
    birth: "5 December 1751",
    death: "4 November 1836",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "nancy-knighton": {
    id: "nancy-knighton",
    name: "Nancy Knighton",
    sex: "F",
    birth: "1760",
    death: "20 July 1832",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "thomas-meredith": {
    id: "thomas-meredith",
    name: "Thomas A. Meredith",
    sex: "M",
    birth: "about 1760",
    death: "26 March 1812",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },
  "abigail-neeley": {
    id: "abigail-neeley",
    name: "Abigail Neeley",
    sex: "F",
    birth: "1763",
    death: "1820",
    evidence: "WikiTree link.",
    sources: [{ label: "WikiTree — Moak-430", url: "https://www.wikitree.com/wiki/Moak-430" }],
  },

  // ─────────────────────────── Generation 10 ───────────────────────────
  "william-wynne-1699": {
    id: "william-wynne-1699",
    name: "William Wynne",
    sex: "M",
    birth: "about 1699",
    birthPlace: "Monks Creek, Colony of Virginia",
    death: "before 26 November 1778",
    evidence:
      "The furthest back this research reaches. Born in colonial Virginia around 1699 — roughly 290 years before Richard. Unverified, from compiled Wynne lines only.",
    sources: [
      { label: "WikiTree — Obadiah Wynne", url: "https://www.wikitree.com/wiki/Wynne-2910" },
    ],
  },
  "frances-reade": {
    id: "frances-reade",
    name: "Frances Reade",
    sex: "F",
    birth: "1707",
    birthPlace: "Prince George County, Colony of Virginia",
    death: "1778",
    evidence: "From the same compiled Wynne line.",
    sources: [
      { label: "WikiTree — Obadiah Wynne", url: "https://www.wikitree.com/wiki/Wynne-2910" },
    ],
  },

  // ───────── The living branches: Richard's generation and either side ─────────
  // Everyone below is named in a published obituary or on the family's own
  // memorial page at thehudsonfam.com. Nothing came from people-search sites.

  // Children of Robert Winston Hudson Sr. and Nora Florence Odom, all seven
  // named with their spouses in Nora's July 2001 obituary.
  "vonda-hutchings": {
    id: "vonda-hutchings", name: "Vonda Hutchings", sex: "F", living: true,
    spouse: "Jack Hutchings", father: "robert-winston", mother: "nora-odom",
    evidence: "Named as a daughter in her mother's 2001 obituary, with her husband Jack.",
    notes: [
      "Of Ferris, Texas, in 2001.",
      "Named among Richard Sr.'s surviving siblings in 2025.",
      "No published source names her children. Her mother's 2001 obituary lists no grandchildren at all, and searches for obituaries of her husband and her children return unrelated families. The names recorded here come from family knowledge.",
    ],
    sources: [NORA, RWH_SR],
  },
  "robert-hudson-jr": {
    id: "robert-hudson-jr", name: "Robert W. Hudson Jr.", sex: "M",
    birth: "1 November 1954", birthPlace: "Paris, Lamar County, Texas",
    death: "23 June 2006",
    burial: "Fort Sam Houston National Cemetery, San Antonio, Texas",
    spouse: "Karen", father: "robert-winston", mother: "nora-odom",
    evidence: "Named as a son in his mother's 2001 obituary; his own 2006 obituary gives his birth at Paris, Texas.",
    notes: [
      "A pool designer and CPA, and a Marine.",
      "Survived by his wife Karen of thirty years, five children and four grandchildren.",
      "Those four grandchildren are counted in the obituary but not named, so they are not in the chart. They are four first cousins once removed still to identify.",
    ],
    sources: [NORA, {
      label: "Robert W. Hudson Jr. obituary — San Antonio Express-News, 2006",
      url: "https://www.legacy.com/us/obituaries/sanantonio/name/robert-hudson-obituary?id=50137236",
      detail: "Born 1 November 1954 in Paris, Texas; survived by wife Karen, children Sarah and Robert Martinez, Rob, Andrew, Scott and Judy.",
    }],
  },
  "deborah-mcpherson": {
    id: "deborah-mcpherson", name: "Deborah Kay McPherson", sex: "F",
    birth: "13 November 1955", birthPlace: "Paris, Lamar County, Texas",
    death: "11 July 2025", marriage: "20 October 1980, to Claude McPherson Jr.",
    spouse: "Claude McPherson Jr.", father: "robert-winston", mother: "nora-odom",
    evidence: "Her 2025 obituary names her parents as Nora and Robert Hudson, and she appears as a daughter in Nora's 2001 obituary.",
    notes: [
      "Her husband Claude Eugene McPherson Jr. was born 15 April 1952 in Dallas and died 9 March 2024, of Kaufman, Texas. He was a mechanic, and spent sixteen years playing Santa Claus around Kaufman and Terrell as \"Santa Claude\".",
      "His obituary names two sons, Claude Eugene McPherson III and Daniel Isaiah Dymek. Her own obituary a year later names only Claude III as her son, so Daniel is most likely Claude Jr.'s and not hers. He is left out of the chart for that reason.",
    ],
    sources: [NORA, MCP_JR, {
      label: "Deborah Kay McPherson obituary — Angel Funeral Home, Amarillo, 2025",
      url: "https://www.angelfunerals.com/obituaries/deborah-mcpherson",
      detail: "Born 13 November 1955 in Paris, Texas, to Nora and Robert Hudson; survived by her son Claude McPherson III and grandchildren Phoenix, Shane and Rayden.",
    }],
  },
  "carol-rahmani": {
    id: "carol-rahmani", name: "Carol Ann Rahmani", sex: "F", living: true,
    spouse: "Mohammed Rahmani", father: "robert-winston", mother: "nora-odom",
    evidence: "Named as a daughter in her mother's 2001 obituary, with her husband Mohammed.",
    notes: [
      "Of Killeen, Texas, in 2001.",
      "Named among Richard Sr.'s surviving siblings in 2025.",
      "Five children, all now named: Catrina Clement, Juanita Pena, Demetrius Pena, Ruben Pena and Christina Olsen. They carry Pena rather than Rahmani \u2014 Rahmani is Carol's married surname, not theirs.",
      "No published source names her children. Her mother's 2001 obituary lists no grandchildren at all, and searches for obituaries of her husband and her children return unrelated families. The names recorded here come from family knowledge.",
    ],
    sources: [NORA, RWH_SR, FAMILY],
  },
  "ernest-hudson": {
    id: "ernest-hudson", name: "Ernest Taylor Hudson", nickname: "Ernie", sex: "M", living: true,
    father: "robert-winston", mother: "nora-odom",
    evidence: "Named as a son in his mother's 2001 obituary, the only one listed without a spouse.",
    notes: [
      "Of Houston, Texas, in 2001.",
      "Named among Richard Sr.'s surviving siblings in 2025.",
      "Has no children.",
    ],
    sources: [NORA, RWH_SR],
  },
  "belinda-luther": {
    id: "belinda-luther", name: "Belinda Luther", sex: "F", living: true,
    spouse: "Thomas (Greg) Luther", marriage: "7 January 1977, Ellis County, Texas",
    father: "robert-winston", mother: "nora-odom",
    evidence: "Named as a daughter in her mother's 2001 obituary, spelled \"Bellinda\" there, with her husband Gregg.",
    notes: [
      "Of Chattanooga, Tennessee, in 2001.",
      "Named among Richard Sr.'s surviving siblings in 2025.",
      "The Texas marriage index records the marriage itself: Thomas G Luther and Belinda G Hudson, Ellis County, 7 January 1977, aged 20 and 17. Ellis County is where her parents lived, the date sits right before her children were born, and the obituary's \"Gregg\" is the G of Thomas G \u2014 he went by his middle name. That fixes her husband's name and puts a record under the whole Luther branch, which until now rested on family memory alone.",
      "No published source names her children. Her mother's 2001 obituary lists no grandchildren at all. Their names come from family knowledge, though her daughter Jennifer's own marriage record has since been found.",
    ],
    sources: [NORA, RWH_SR, TXMAR],
  },

  // Robert Jr.'s five children, from his 2006 obituary.
  "sarah-martinez": {
    id: "sarah-martinez", name: "Sarah Martinez", sex: "F", living: true,
    spouse: "Robert Martinez", father: "robert-hudson-jr",
    evidence: "Named in her father's 2006 obituary as \"Sarah and Robert Martinez\".",
    sources: [RWH_JR],
  },
  "rob-hudson": {
    notes: ["The obituary gives first names only. The Hudson surname follows from his father and is not stated."],
    id: "rob-hudson", name: "Rob Hudson", sex: "M", living: true,
    father: "robert-hudson-jr",
    evidence: "Named among the children in his father's 2006 obituary.",
    sources: [RWH_JR],
  },
  "andrew-hudson": {
    notes: ["The obituary gives first names only. The Hudson surname follows from his father and is not stated."],
    id: "andrew-hudson", name: "Andrew Hudson", sex: "M", living: true,
    father: "robert-hudson-jr",
    evidence: "Named among the children in his father's 2006 obituary.",
    sources: [RWH_JR],
  },
  "scott-hudson": {
    notes: ["The obituary gives first names only. The Hudson surname follows from his father and is not stated."],
    id: "scott-hudson", name: "Scott Hudson", sex: "M", living: true,
    father: "robert-hudson-jr",
    evidence: "Named among the children in his father's 2006 obituary.",
    sources: [RWH_JR],
  },
  "judy-hudson": {
    notes: [
      "The obituary gives her first name only; the Hudson surname follows from her father.",
      "Two Bexar County marriages in the Texas index are hers, in her father's county: Judy D Hudson to Sean D Gilleland on 14 March 2010, aged 21, and Judy Diane Hudson to Austin Taylor Scarsella on 26 December 2023, aged 35, her second. Both point to a birth about 1988, and the middle name carries across them.",
      "The index names no parents. The family identified her as the Judy of these records, which is what carries the Scarsella name onto the chart.",
    ],
    id: "judy-hudson", name: "Judy Scarsella", birthName: "Judy Diane Hudson",
    birth: "about 1988", spouse: "Austin Scarsella",
    marriage: "26 December 2023, Bexar County, Texas",
    sex: "F", living: true,
    father: "robert-hudson-jr",
    evidence: "Named among the children in his father's 2006 obituary.",
    sources: [RWH_JR, TXMAR],
  },

  // Deborah's son and her three grandchildren, from her 2025 obituary.
  "claude-mcpherson-iii": {
    id: "claude-mcpherson-iii", name: "Claude Eugene McPherson III", sex: "M", living: true,
    spouse: "Janie", father: "deborah-mcpherson",
    evidence: "Named as her son in his mother's 2025 obituary, with his wife Janie, and again in his father's 2024 obituary, which gives his name in full.",
    sources: [DEB, MCP_JR],
  },
  "phoenix-mcpherson": {
    id: "phoenix-mcpherson", name: "Phoenix McPherson", sex: "?", living: true,
    father: "claude-mcpherson-iii",
    evidence: "Named as a grandchild in Deborah's 2025 obituary. The obituary does not say which of her descendants is the parent; Claude III is her only named child.",
    sources: [DEB],
  },
  "shane-mcpherson": {
    id: "shane-mcpherson", name: "Shane McPherson", sex: "?", living: true,
    father: "claude-mcpherson-iii",
    evidence: "Named as a grandchild in Deborah's 2025 obituary; the parent is inferred, as Claude III is her only named child.",
    sources: [DEB],
  },
  "rayden-mcpherson": {
    id: "rayden-mcpherson", name: "Rayden McPherson", sex: "?", living: true,
    father: "claude-mcpherson-iii",
    evidence: "Named as a grandchild in Deborah's 2025 obituary; the parent is inferred, as Claude III is her only named child.",
    sources: [DEB],
  },

  // Richard Sr.'s other five children, and his grandchildren, from the family's
  // own memorial page.
  "ashley-govea": {
    id: "ashley-govea", name: "Ashley Govea", sex: "F", living: true,
    birthName: "Ashley L Hudson", birth: "about 1984",
    spouse: "Fernando Govea", marriage: "22 April 2010, Collin County, Texas",
    father: "richard-sr",
    evidence: "Listed among Richard Sr.'s children on the family memorial page. The Texas marriage index records the marriage: Collin County, 22 April 2010, state file 042391, aged 26 and 25.",
    notes: [
      "The index files her husband under his legal first name, Luis F Govea. He goes by his middle name, Fernando, which is why a search for a Fernando Govea turns up nothing: there is exactly one such record in all of Texas and it belongs to another family.",
      "Her age on the licence puts her birth at about 1984, which would make her the eldest of Richard Sr.'s three.",
    ],
    sources: [RWH_SR, TXMAR],
  },
  "wendy-hilton": {
    id: "wendy-hilton", name: "Wendy Hilton", birthName: "Wendy K Hudson",
    sex: "F", living: true, birth: "about 1989",
    spouse: "Levi Hilton", marriage: "13 September 2014, Ellis County, Texas",
    father: "richard-sr",
    evidence: "Listed among Richard Sr.'s children on the family memorial page. The Texas marriage index records the marriage itself: Levi J Hilton and Wendy K Hudson, Ellis County, 13 September 2014, aged 33 and 25 \u2014 which also fixes her maiden name and her birth year at about 1989.",
    sources: [RWH_SR, TXMAR],
  },
  "alondra-govea": {
    id: "alondra-govea", name: "Alondra Govea", sex: "?", living: true,
    father: "ashley-govea",
    evidence: "Listed as one of Richard Sr.'s grandchildren on the family memorial page, grouped under this parent.",
    sources: [RWH_SR],
  },
  "isabella-govea": {
    id: "isabella-govea", name: "Isabella Govea", sex: "?", living: true,
    father: "ashley-govea",
    evidence: "Listed as one of Richard Sr.'s grandchildren on the family memorial page, grouped under this parent.",
    sources: [RWH_SR],
  },
  "domineek-govea": {
    id: "domineek-govea", name: "Domineek Govea", sex: "?", living: true,
    father: "ashley-govea",
    evidence: "Listed as one of Richard Sr.'s grandchildren on the family memorial page, grouped under this parent.",
    sources: [RWH_SR],
  },
  "lively-hilton": {
    id: "lively-hilton", name: "Lively Hilton", sex: "?", living: true,
    father: "wendy-hilton",
    evidence: "Listed as one of Richard Sr.'s grandchildren on the family memorial page, grouped under this parent.",
    sources: [RWH_SR],
  },
  "landry-hilton": {
    id: "landry-hilton", name: "Landry Hilton", sex: "?", living: true,
    father: "wendy-hilton",
    evidence: "Listed as one of Richard Sr.'s grandchildren on the family memorial page, grouped under this parent.",
    sources: [RWH_SR],
  },


  // Cousins named from family knowledge rather than from an obituary.
  "jason-hutchings": {
    id: "jason-hutchings", name: "Jason Hutchings", sex: "M", living: true,
    spouse: "Rachel Hutchings",
    mother: "vonda-hutchings",
    notes: [
      "The Texas index holds four Jason Hutchings marriages and no Rachel among them, none in Ellis County where his mother lives. Three belong to one man born about 1975 in the Panhandle and the fourth to a Jason Michael of east Texas. So they married outside Texas, or after the index closes in 2024.",
    ],
    sources: [FAMILY],
  },
  "kim-hutchings": {
    id: "kim-hutchings", name: "Kim Von Heeder", birthName: "Kim Hutchings",
    sex: "F", living: true,
    mother: "vonda-hutchings",
    notes: [
      "Von Heeder is her married surname. Hutchings as her birth surname follows from her mother and is not separately stated.",
    ],
    sources: [FAMILY],
  },
  "ruben-rahmani": {
    id: "ruben-rahmani", name: "Ruben Pena", sex: "M", living: true,
    mother: "carol-rahmani",
    notes: ["Pena, not Rahmani. Rahmani is his mother's married surname, which is not his."],
    sources: [FAMILY],
  },
  "demetrius-rahmani": {
    id: "demetrius-rahmani", name: "Demetrius Pena", sex: "M", living: true,
    mother: "carol-rahmani",
    notes: ["Pena, not Rahmani. Rahmani is his mother's married surname, which is not his."],
    sources: [FAMILY],
  },
  "chris-luther": {
    id: "chris-luther", name: "Christopher Luther", nickname: "Chris",
    sex: "M", living: true,
    mother: "belinda-luther",
    notes: [
      "Married twice. The first was in Chicago; his current wife's name is not recorded here.",
      "Neither marriage could be traced. Hamilton County's index holds thirty Luther marriages from 1894 to 2020 and he is not among them. Cook County cannot help either: Illinois law treats a marriage record as genealogical only once it is fifty years old, so a Chicago marriage from this century stays closed for decades yet. Five Christopher Luthers appear in the Texas index and none fits his age or his family.",
    ],
    sources: [FAMILY],
  },
  "angie-luther": {
    id: "angie-luther", name: "Angela Luther", nickname: "Angie",
    sex: "F", living: true,
    mother: "belinda-luther",
    evidence: "No record ties her to Greg and Belinda. Searches turn up her name alongside theirs only on people-search aggregators, which infer relatives from shared addresses rather than from any record of kinship, so they add nothing this does not already rest on.",
    notes: [
      "Daughter of Greg and Belinda Luther. Angie is the familiar form of Angela.",
      "She is still carried as Luther, and there is now a little evidence for it. Her home county's index lists every Luther marriage through August 2021 and no Angela appears, where her sister Jennifer's does. That is an argument from silence rather than proof \u2014 she may have married after the index closes, or in Georgia a few miles south \u2014 but it is the best the records allow.",
    ],
    sources: [FAMILY],
  },
  "jennifer-luther": {
    id: "jennifer-luther", name: "Jennifer Johnson", birthName: "Jennifer Michelle Luther",
    sex: "F", living: true, spouse: "Darren Patrick Johnson",
    marriage: "25 October 2003, Hamilton County, Tennessee",
    mother: "belinda-luther",
    evidence: "Her marriage is on record, but the record names no parents, so the link to Belinda rests on the family's account.",
    notes: [
      "Hamilton County's clerk records the marriage: Jennifer Michelle Luther and Darren Patrick Johnson, 25 October 2003, a religious ceremony at Chattanooga, book 233, page 416, licence 36799.",
      "The entry gives her birthplace as Texas and his as Tennessee \u2014 what you would expect of a daughter born to a Texas mother before the family settled in Chattanooga.",
    ],
    sources: [FAMILY, HCTN],
  },


  // ───────── Moak collateral lines ─────────
  // Full sibling sets for three consecutive generations, taken from the
  // published Moak genealogy, which lists each couple's children in birth
  // order and — crucially for Middleton Sr., who married four times — says
  // which wife each child belonged to.

  // Children of Andrew Moak and Catherine Dominey: Middleton Sr.'s full siblings.
  "mariah-moak": {
    id: "mariah-moak", name: "Mariah Moak", sex: "F",
    birth: "1804", death: "1852",
    father: "andrew-moak", mother: "catherine-dominey",
    evidence: "Named among Catherine Dominey's children in the Moak genealogy; dates from her grave record. She married a Relyea.",
    sources: [MOAKBOOK, FG_MOAK],
  },
  "jacob-moak": {
    id: "jacob-moak", name: "Jacob Moak", sex: "M",
    birth: "1805", death: "1842",
    father: "andrew-moak", mother: "catherine-dominey",
    evidence: "Named among Catherine Dominey's children in the Moak genealogy; dates from his grave record.",
    sources: [MOAKBOOK, FG_MOAK],
  },
  "henry-franklin-moak": {
    id: "henry-franklin-moak", name: "Henry Franklin Moak", sex: "M",
    birth: "1811", death: "1884",
    father: "andrew-moak", mother: "catherine-dominey",
    evidence: "Named among Catherine Dominey's children in the Moak genealogy; dates from his grave record.",
    notes: ["Buried in the Henry Moak Cemetery, Bogue Chitto, Lincoln County, Mississippi."],
    sources: [MOAKBOOK, FG_MOAK],
  },
  "margaret-moak": {
    id: "margaret-moak", name: "Margaret Bethany Moak", sex: "F",
    birth: "1816", death: "1893",
    father: "andrew-moak", mother: "catherine-dominey",
    evidence: "Named among Catherine Dominey's children in the Moak genealogy; dates from her grave record. She married a Rollins.",
    sources: [MOAKBOOK, FG_MOAK],
  },
  "andrew-moak-jr": {
    id: "andrew-moak-jr", name: "Andrew James Moak Jr.", sex: "M",
    birth: "1818", death: "1877",
    father: "andrew-moak", mother: "catherine-dominey",
    evidence: "Named among Catherine Dominey's children in the Moak genealogy; dates from his grave record.",
    sources: [MOAKBOOK, FG_MOAK],
  },
  "catherine-moak": {
    id: "catherine-moak", name: "Catherine Moak", nickname: "Katie", sex: "F",
    birth: "1821", death: "1890",
    father: "andrew-moak", mother: "catherine-dominey",
    evidence: "The last of Catherine Dominey's children named in the Moak genealogy. Her birth year and her mother's death year are both 1821. She married a Reeves.",
    sources: [MOAKBOOK, FG_MOAK],
  },

  // Children of Middleton Moak Sr. and Sarah Pate: Middleton Jr.'s full siblings.
  "thomas-asa-moak": {
    id: "thomas-asa-moak", name: "Thomas Asa Moak", nickname: "Acie", sex: "M",
    birth: "1839", death: "1882",
    father: "middleton-sr", mother: "sarah-pate",
    evidence: "The Moak genealogy lists him first among Sarah Pate's children. Dates from his grave record.",
    sources: [MOAKBOOK, FG_MOAK],
  },
  "william-a-moak": {
    id: "william-a-moak", name: "William Andrew Moak", sex: "M",
    birth: "1841", death: "1862",
    father: "middleton-sr", mother: "sarah-pate",
    evidence: "Listed among Sarah Pate's children in the Moak genealogy. Dates from his grave record.",
    notes: ["Died at twenty-one, during the Civil War."],
    sources: [MOAKBOOK, FG_MOAK],
  },
  "james-e-moak": {
    id: "james-e-moak", name: "James E. Moak", sex: "M",
    birth: "1844",
    father: "middleton-sr", mother: "sarah-pate",
    evidence: "Listed among Sarah Pate's children in the Moak genealogy, with a printed birth year of 1844. No grave record found.",
    sources: [MOAKBOOK],
  },
  "julia-moak": {
    id: "julia-moak", name: "Julia A. E. Moak", sex: "F",
    birth: "1849", death: "1918",
    father: "middleton-sr", mother: "sarah-pate",
    evidence: "Listed last among Sarah Pate's children in the Moak genealogy. Dates from her grave record. She married a Wallace.",
    sources: [MOAKBOOK, FG_MOAK],
  },

  // Children of Middleton Moak Jr. and Frances Sasser: Martha Josephine's siblings.
  "alice-moak": {
    id: "alice-moak", name: "Alice Moak", sex: "F",
    birth: "1875", spouse: "Jim Johnson",
    father: "middleton-jr", mother: "frances-sasser",
    evidence: "The first of the five children listed for this couple in the Moak genealogy, the same list that names Martha Josephine third.",
    sources: [MOAKBOOK],
  },
  "james-a-moak": {
    id: "james-a-moak", name: "James A. Moak", sex: "M",
    birth: "1879", spouse: "Alice Hail",
    father: "middleton-jr", mother: "frances-sasser",
    evidence: "The second of the five children listed for this couple in the Moak genealogy.",
    notes: [
      "Moved to Alexandria, Louisiana, and died there.",
      "The genealogy lists children for him, but their names are unreadable in the scan.",
    ],
    sources: [MOAKBOOK],
  },
  "rosalie-moak": {
    id: "rosalie-moak", name: "Rosalie Moak", sex: "F",
    birth: "about 1883",
    father: "middleton-jr", mother: "frances-sasser",
    evidence: "The fourth of the five children listed for this couple in the Moak genealogy.",
    notes: ["Her printed birth year is the same as Martha Josephine's, so one of the two is likely mis-set or they were twins."],
    sources: [MOAKBOOK],
  },
  "theodious-moak": {
    id: "theodious-moak", name: "Theodious Adeline Moak", sex: "F",
    father: "middleton-jr", mother: "frances-sasser",
    evidence: "The last of the five children listed for this couple in the Moak genealogy. No dates are printed for her.",
    sources: [MOAKBOOK],
  },

  "catrina-clement": {
    id: "catrina-clement", name: "Catrina Clement", sex: "F", living: true,
    mother: "carol-rahmani",
    notes: ["Clement is her current surname; whether it is a married name is not recorded."],
    sources: [FAMILY],
  },
  "juanita-pena": {
    id: "juanita-pena", name: "Juanita Pena", sex: "F", living: true,
    mother: "carol-rahmani",
    sources: [FAMILY],
  },
  "christina-olsen": {
    id: "christina-olsen", name: "Christina Olsen", sex: "F", living: true,
    mother: "carol-rahmani",
    notes: ["Olsen is her current surname; whether it is a married name is not recorded."],
    sources: [FAMILY],
  },
  "evan-luther": {
    id: "evan-luther", name: "Evan Luther", sex: "M", living: true,
    father: "chris-luther",
    sources: [FAMILY],
  },

};

/** The subject of the tree. */
export const ROOT_ID = "richard-jr";

/** Richard's generation-1 family, which sits outside the ancestor chart. */
export interface Relative {
  name: string;
  relation: string;
  detail?: string;
}

export const STEPFAMILY: Relative[] = [
  {
    name: "Rick Brown",
    relation: "Step-brother",
    detail: "Listed among Richard Sr.'s children on his memorial page, with Carmen Brown and their children Samantha and Emily.",
  },
  {
    name: "Tim Brown",
    relation: "Step-brother",
    detail: "Listed among Richard Sr.'s children on his memorial page, with Kelley Brown and their children Jacob and Katelyn.",
  },
  {
    name: "Alicia Douglas",
    relation: "Step-sister",
    detail: "Listed among Richard Sr.'s children on his memorial page, with her children Shelby and Charleigh.",
  },
  {
    name: "Loise Marie Greer",
    relation: "Stepmother",
    detail:
      'Married Richard Wayne Hudson Sr. She is the "daughter-in-law Lois of Plano" named in Nora Hudson\'s July 2001 obituary.',
  },
];

