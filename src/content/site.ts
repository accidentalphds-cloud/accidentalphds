/* Fixed site settings (links, motto). Episodes, insights and hosts live in MongoDB (see scripts/seed.ts). */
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
}
