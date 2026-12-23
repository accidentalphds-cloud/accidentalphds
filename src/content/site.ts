/* Fixed site settings (links, motto). Episodes, insights and hosts live in MongoDB (see scripts/seed.ts). */
export const SITE_URL = "https://accidentalphds.com";

/** Used by Google and when the site is shared (keep it under about 160 characters) */
export const SITE_DESCRIPTION =
  "Real researchers share how they found a PhD position, live the research life and build careers beyond academia. Podcast episodes and practical guides.";

/** Subjects of the Insights articles */
export const TOPICS = ["PhD Applications", "Research Life", "Careers", "Funding"] as const;

/** Home page: "Where are you on the road?" Each path lists episodes by YouTube video id */
export const PATHS = [
  {
    title: "Finding a PhD",
    text: "Positions, emails, CVs, statements and interviews, step by step.",
    topic: "PhD Applications",
    videos: [["YFgX4b0r2ak", "Find an international position"], ["xGwsc3CDg6M", "Email a professor"], ["C_-TMmuM6sA", "Prepare for the interview"]]
  },
  {
    title: "Living the research life",
    text: "Internships, the master's thesis, and what it is really like.",
    topic: "Research Life",
    videos: [["Sq0VTH-1I9A", "All about internships"], ["R4GMPHNqUyA", "Surviving the master's thesis"], ["qbSmX3TYKL8", "PhD life: USA vs Europe"]]
  },
  {
    title: "Building a career",
    text: "Where research can take you, inside academia and beyond it.",
    topic: "Careers",
    videos: [["ercZkqpW6so", "Become a space researcher"]]
  }
];

export interface Article {
  slug: string;
  title: string;
  topic: string;
  summary: string;
  body: string;
  video_id: string | null;
  published_at: string;
  updated_at: string;
}

/** How often episodes come out; `anchor` is one release date (YYYY-MM-DD) that the rhythm is counted from */
export interface Schedule {
  every: "week" | "two-weeks" | "month";
  anchor: string;
}

/** Used until a host saves something else in Admin → Schedule: the first Sunday of every month */
export const DEFAULT_SCHEDULE: Schedule = { every: "month", anchor: "2027-01-03" };

export const SITE_CONFIG = {
  title: "The Accidental PhDs",
  motto: "Real researchers. Unfiltered journeys. Beyond the PhD.",
  mission:
    "A global platform sharing the real experiences of researchers, from finding a PhD position and navigating research life to building careers beyond academia.",
  logo: "/images/logo-mark.png", // cap-on-microphone symbol (the full logo, /images/logo.png, is kept for social media)
  youtubeChannel: "https://www.youtube.com/channel/UC8jD_TYC5FNegsiN1CFSXUg",
  spotify: "",
  instagram: "https://www.instagram.com/the_accidental_phds",
  linkedin: "https://www.linkedin.com/company/the-accidental-phds/",
  facebook: "https://www.facebook.com/share/1AWN9jmq3j/",
  telegram: "https://t.me/+nBE2gXCaEq9iZmRl",
  email: ""
};

export interface Episode {
  number: number;
  label?: string;
  title: string;
  guest: string;
  description: string;
  releaseDate: string; // YYYY-MM-DD, or "" for "date TBA"
  youtubeUrl: string;
  duration: string;
  tags: string[];
}
export interface Insight {
  topic: string;
  title: string;
  text: string;
  episode: number;
  start?: number; // seconds into the episode where this is discussed
}
export interface Host {
  name: string;
  display_name: string;
  role: string;
  location: string;
  bio: string;
  photo: string;
  order: number;
  // shown on the host's own page, /hosts/<first name>; leave out what isn't known
  interests?: string[];
  background?: string[]; // degrees, newest first
  journey?: string; // paragraphs separated by an empty line
  links?: [label: string, url: string][]; // Google Scholar, LinkedIn …
}
