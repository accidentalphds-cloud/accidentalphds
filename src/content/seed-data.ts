import type { Episode, Host, Insight } from "./site";

/* Starting content loaded by `npm run seed` (edit here, then run `npm run seed` again). */

export const HOSTS: Host[] = [
  {
    name: "Basil Saleem K T", display_name: "Basil", order: 1,
    role: "PhD candidate, University of Chicago", location: "Chicago, USA",
    bio: "Studies cosmochemistry and the early solar system, analysing meteorites, micrometeorites and cosmic dust to understand how the solar system formed. His work uses refractory oxides such as corundum as direct archives of how active the early Sun was.",
    photo: "/images/hosts/basil.jpg",
    interests: ["Cosmochemistry", "Early solar system", "Meteorites", "Micrometeorites", "Cosmic dust"]
  },
  {
    name: "Alok Ranjan Kerketta", display_name: "Alok", order: 2,
    role: "PhD candidate, Comenius University Bratislava", location: "Bratislava, Slovakia",
    bio: "Researches environmental nanotechnology: the green synthesis of metal and metal oxide nanomaterials that help plants cope with heavy metal and micro- and nanoplastic stress, reducing contaminant accumulation and improving plant health.",
    photo: "/images/hosts/alok.jpg",
    interests: ["Environmental nanotechnology", "Green synthesis", "Heavy metal stress", "Micro- and nanoplastics", "Plant health"]
  },
  {
    name: "Kartik Sakkarwal", display_name: "Kartik", order: 3,
    role: "PhD candidate, University of Potsdam", location: "Potsdam, Germany",
    bio: "Doctoral researcher in a Marie Skłodowska-Curie Actions (MSCA) doctoral network, studying climate–tectonic interactions through big data analysis in the Earth sciences.",
    photo: "/images/hosts/kartik.jpg",
    interests: ["Climate–tectonic interactions", "Earth sciences", "Big data analysis"]
  }
];

export const EPISODES: Episode[] = [
  {
    number: 2, label: "Meet the Minds · Ep 1",
    title: "How to Become a Space Researcher?",
    guest: "Ananya Srivastava, PhD candidate, University of Western Ontario",
    description: "Ananya on going from geology to space science, her M.Tech at ISRO's Indian Institute of Remote Sensing, careers in space research, and how she wins fellowships and travel grants.",
    releaseDate: "2026-11-21", youtubeUrl: "https://www.youtube.com/watch?v=ercZkqpW6so", duration: "",
    tags: ["Meet the Minds", "Careers"]
  },
  {
    number: 1,
    title: "How to Give a PhD Interview?",
    guest: "",
    description: "Practical advice on preparing for PhD interviews and answering questions with confidence.",
    releaseDate: "2025-11-23", youtubeUrl: "https://www.youtube.com/watch?v=C_-TMmuM6sA", duration: "",
    tags: ["PhD Applications"]
  },
  {
    number: 3, label: "Meet the Minds · Ep 2",
    title: "Remote Sensing in Space Science",
    guest: "Ananya Srivastava, PhD candidate, University of Western Ontario",
    description: "How can you tell what a rock on Mars is made of without touching it? Remote sensing, the ExoMars Rosalind Franklin rover at Oxia Planum, and why clay minerals matter in the search for life.",
    releaseDate: "", youtubeUrl: "", duration: "",
    tags: ["Meet the Minds", "Space Science"]
  },
  {
    number: 4, label: "Meet the Minds · Ep 3",
    title: "Science Communication",
    guest: "Ananya Srivastava, PhD candidate, University of Western Ontario",
    description: "Starting a Planetary Science Club of 500+ space enthusiasts, keeping PhD life real on Instagram, and the challenges women face in STEM.",
    releaseDate: "", youtubeUrl: "", duration: "",
    tags: ["Meet the Minds", "SciComm"]
  }
];

export const INSIGHTS: Insight[] = [
  { topic: "Careers", title: "Almost any field can lead to space science", episode: 2, start: 874,
    text: "Space science is so interdisciplinary that architecture can become space architecture and human physiology can become human spaceflight. Physicists, geologists and engineers are only the usual routes in." },
  { topic: "Careers", title: "Switch fields with baby steps", episode: 2, start: 942,
    text: "Start with a few small projects, then a thesis, then a PhD. Read papers, talk to researchers on LinkedIn or at conferences, and find professors at your own university who already work in the field." },
  { topic: "Funding", title: "Keep a running list of opportunities", episode: 2, start: 1020,
    text: "Subscribe to newsletters and mailing lists in your field, note which awards your peers have won and apply the next year, and simply apply to everything you are eligible for." },
  { topic: "PhD Applications", title: "A second master's can strengthen a PhD application", episode: 2, start: 261,
    text: "When PhD positions were scarce during COVID, Ananya used an M.Tech in remote sensing at ISRO's Indian Institute of Remote Sensing to build research experience. She calls it the best career decision of her life." },
  { topic: "Careers", title: "Space careers go beyond academia", episode: 2, start: 683,
    text: "Besides the PhD, postdoc and faculty route, space start-ups now hire scientists, not just engineers, for work like assessing landing sites and even space mining." },
  { topic: "Research Life", title: "Not every PhD is accidental, but the path can be", episode: 2, start: 162,
    text: "Ananya always knew she wanted to do research. The jump from geology to planetary science was the accident: it happened during her remote sensing master's, and she was hooked." }
];
