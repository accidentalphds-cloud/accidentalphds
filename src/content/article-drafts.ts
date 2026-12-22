/*
  First Insights articles, drafted from what is said in the episodes.
  They are copied into the database once, as DRAFTS: nobody but the hosts sees them until a host
  reads and publishes them in Admin → Articles. After that the database copy is the real one.

  Text format (see src/client/components/ArticleBody.jsx): a blank line between paragraphs, "## " heading,
  "- " list, "1. " numbered list, "> " tip box, **bold**, [link](https://…)
*/
export interface ArticleDraft {
  slug: string;
  title: string;
  topic: string;
  summary: string;
  video_id: string; // YouTube video the article comes from
  body: string;
}

export const ARTICLE_DRAFTS: ArticleDraft[] = [
  {
    slug: "how-to-find-an-international-phd-position",
    title: "How to find an international PhD position",
    topic: "PhD Applications",
    video_id: "YFgX4b0r2ak",
    summary: "Where to look in Europe, the UK and the USA, how to reach positions that are never advertised, and how to keep the search organised.",
    body: `Finding a position is one of the hardest parts of a PhD application, mostly because Europe and the USA work so differently. This is how the three of us approached it.

## Start with a list of topics

Write down the research fields you would be happy to work in. Put the one where you have the most interest and experience at the top, then add others below it, including any field you know from an internship. If you keep the search too narrow, you may not find a position at all.

## Europe: look for advertised positions

Many European PhD positions are advertised like jobs, all year round. Good places to search:

- **EURAXESS** for positions across Europe. You can filter by country, field and funding programme, including Marie Skłodowska-Curie projects.
- **FindAPhD**, which is strongest for the UK. Check whether a position is open to international students.
- **Academic vacancy sites** that list openings by university.
- **scholarshipdb.net**, which you can filter by field.

When something interests you, read the project description, look up the professor, and email them before you apply. You can still apply if they don't reply.

## Find the positions that aren't advertised

- Go back to your master's thesis. The authors you cited are already working on your topic.
- Search your topic on Google Scholar, then follow the authors to their lab websites.
- Ask about your supervisor's collaborators. A shared connection helps.
- Follow researchers in your field on LinkedIn and X. They often share openings from colleagues' labs too.
- AI tools can help you build a first list of labs. Check every result yourself.

## The USA: apply through the department

In the USA, positions are rarely advertised. You find professors whose work fits yours, check how their department takes applications, and contact them before you apply. A professor can support you, but an admissions committee makes the final decision.

The main intake is the fall one, with deadlines around December and January. Miss it and you may wait a year. Many universities charge an application fee, and many also offer a waiver if you explain why you need one.

## Language tests

In our experience, many European universities accept proof that you studied in English, while US programmes usually ask for a test such as TOEFL. Requirements differ, so always check the programme's own page.

## Keep it organised

Make one spreadsheet with every position, its link and its deadline. Open it every day, add new positions, and apply before the deadlines come close.

> Rejection is often about funding, not about you. If you contact ten people, perhaps none of them has an open position. Contact more people and your chances grow.`
  },
  {
    slug: "how-to-email-a-professor-about-a-phd",
    title: "How to email a professor about a PhD",
    topic: "PhD Applications",
    video_id: "xGwsc3CDg6M",
    summary: "A paragraph-by-paragraph structure for your first email, plus when to send it, when to send a reminder, and the mistakes professors notice.",
    body: `Your email is the first thing a potential supervisor will read from you. It should be short, specific and easy to answer.

## Before you write

Use your university email address if you have one, because it adds credibility. Then decide on the format: either a short email with a motivation letter attached, or a longer email that covers everything.

## The subject line

Keep it short and name the topic. "PhD inquiry" says very little. Mention the specific project or research area you are writing about.

## The email, paragraph by paragraph

1. **Greeting.** Write "Dear Dr. Surname", not "Respected Sir".
2. **Who you are and why you are writing.** Your name, degree, department and university, with a link to the university in case they don't know it. End with your purpose: you are asking about a PhD position.
3. **What interests you.** Name the project, the topic or a paper of theirs you have read. Be specific.
4. **Why you are a good candidate.** Start with your master's thesis, then cover internships in a sentence or two each. Mention instruments and methods the project needs. Link to a publication or project report if you have one.
5. **The connection.** Say how your experience would help their project.
6. **An open ending.** Ask for a short meeting to discuss the position. List your attachments, thank them, and sign with your name and contact details.

## Check before you press send

- Is the professor's name correct?
- Is every document attached?
- Is the text all in one font? A name pasted from a website in a different style shows that you copied it.
- Have you changed the interest and project paragraphs for this professor? Mass emails are easy to spot.

## When to send it

Aim for early morning in the professor's time zone, from Tuesday to Friday. Inboxes are full on Mondays, and emails sent at the weekend get buried. You can schedule the email in advance.

For US programmes with December deadlines, start writing around August. By November, many professors have already spoken to their candidates.

## If nobody replies

Silence often means the professor is travelling, in the field or simply busy. Send a polite reminder after a week or two. A reminder is what led to one of our own positions.

> Don't email several professors in the same department at once. They talk to each other. Contact one, wait about two weeks, then try the next. And skip email trackers: some inboxes block them, and people who notice them may not like it.`
  },
  {
    slug: "how-to-write-a-research-cv",
    title: "How to write a research CV for a PhD abroad",
    topic: "PhD Applications",
    video_id: "2L_755NqOnM",
    summary: "What to include, in which order, and what to leave out, so a professor can see quickly that you fit the project.",
    body: `A professor may decide whether to keep reading after one look at your CV. A research CV is different from one for a company: it should be plain, clear and focused on your research.

## Choose a simple tool

Word works, but we prefer Overleaf. It has ready-made academic templates, and you only replace the text, so you don't need to know LaTeX. Avoid colourful designs. Leave out your photo unless the programme asks for one.

## What to include, in order

1. **Your details.** Name, course, university, phone number, and both your university and personal email.
2. **Education.** Bachelor's and master's degrees with university, year and grades. School grades are optional.
3. **Research interests.** Two or three lines, from the broad field to the specific topic. Change this section for each application.
4. **Publications.** Include manuscripts under review. If you have none, skip the section. That is completely fine.
5. **Research experience.** Master's thesis first, then internships, then course projects and fieldwork.
6. **Conferences and communities.** Talks, posters, awards and memberships.
7. **Skills.** Separate laboratory skills from software skills.
8. **Teaching, achievements and languages.** Say what you did: checked assignments, ran doubt sessions, taught classes.
9. **Relevant courses.** Only those that matter for the project. Your transcript shows the rest.
10. **Referees.** Two or three people with their official contact details, and one line on how each of them knows you.

## Make each project easy to read

Give every project a title and one or two lines of description. The master's thesis can have three or four. Then add a link to the report or slides, so anyone who wants more detail can check it.

A project may be unrelated to the PhD and still useful. If you learned a technique there that the new lab uses, say so.

## Be honest about skills

List an instrument only if you have used it yourself. A professor may choose you for a project because of that one line. If you are certain to use an instrument in the next few months, you can say that it is planned.

> Your first version won't be good, and that's normal. Show it to friends and seniors, look at their CVs, and keep improving it.`
  },
  {
    slug: "how-to-write-a-statement-of-purpose",
    title: "SOP, cover letter or personal statement: what to write",
    topic: "PhD Applications",
    video_id: "EFU4z_sDrms",
    summary: "The difference between the documents, how expectations change between Europe and the USA, and a structure you can follow.",
    body: `Statement of purpose, motivation letter, cover letter, personal statement: the names change, but the goal is the same. You are explaining why you are the right person for this position.

## What is the difference?

- **SOP, motivation letter and cover letter** are close to the same thing. They cover your academic background, your research and why you are applying.
- **A personal statement**, asked for mainly in the USA, leaves room for your story: how you became interested in science and what shaped you.
- **A research statement** is different. It describes the research you want to do and how you would approach it.

## Europe and the USA expect different things

In Europe, keep it professional and short, about one page and at most one and a half. The advert often says exactly what to include. Leave out childhood stories.

In the USA, it can be two or three pages and more personal. A committee reads it, not one professor, so name two or three professors you would like to work with, in order of preference, and explain why each one fits.

## A structure that works

1. **Introduction.** Why you are writing, who you are, your specific research interest, and one line on why you fit. Think of it as a summary of the whole letter.
2. **Research experience.** Start with your master's thesis: the problem, what you did, the lab and the methods. Explain related work in detail and only mention unrelated work.
3. **Why this place.** Name the instrument, project or paper that matters for your work. "State-of-the-art facilities" says nothing.
4. **What you bring.** The match should work in both directions: what you will gain, and what you will contribute.
5. **Communication and teamwork.** Teaching, outreach, talks, posters or volunteering.
6. **Your goals.** Where this PhD should lead, in academia or in industry.
7. **Closing.** In Europe, one sentence saying you look forward to discussing the project.

## Show your skills in use

"I have experience in Python" belongs in a CV. In a letter, show it: say which data you processed with Python and why.

> Write the first version yourself. AI is useful for correcting grammar or shortening sentences, but a letter written entirely by AI is easy to recognise. Use simple words. Many of your readers don't have English as a first language either.`
  },
  {
    slug: "how-to-ask-for-a-letter-of-recommendation",
    title: "How to ask for a letter of recommendation",
    topic: "PhD Applications",
    video_id: "jbZgCvCEY_s",
    summary: "How many letters you need, whom to ask, what to send them, and what to do if your supervisor won't write one.",
    body: `Most PhD applications need someone who will support you. Asking feels awkward, but it is a normal part of a professor's work.

## How many do you need?

In the USA, usually three. Professors upload them directly through the application portal, before the deadline.

In Europe, usually two, sometimes one, sometimes none. Often you only give names, and the university contacts those people if you are shortlisted. So the question to your professor can be simple: may I give your name?

## Whom should you ask?

Ask people you have worked with: your thesis supervisor, an internship supervisor, or someone who taught you and knows you well.

A famous professor who barely knows you is a risk. They will write only what they know, and a neutral letter can read as a negative one. The strongest letters describe specific work, or compare you with other students they have taught.

## Ask once, for everything

Decide where you will apply first. Then send one message with the full list of universities and deadlines, instead of asking again each time. Don't worry about asking for several letters, because most of the text stays the same.

Some professors limit how many letters they write. If yours does, use them for the applications that matter most.

Give people at least a month.

## Make it easy to write

Professors meet many students and forget details. Send them:

- your CV and any project report you wrote with them
- the courses you took with them, and your grades
- the points you hope they can mention, including relevant work in other labs
- anything the university asks the letter to cover

## If your supervisor won't write one

- Ask a professor who taught you and knows your work.
- Ask an internship supervisor. This is a good reason to work in more than one lab.
- If you have no other option, do a short project of four to six months in a new lab.

Before you join a lab for your master's thesis, talk to its former students. Ask whether the professor supported their PhD applications.

> Stay in touch. Tell internship supervisors at the end that you may ask them for a letter later, and write to them at least once a year. Don't let your first message in five years be a request.`
  },
  {
    slug: "how-to-prepare-for-a-phd-interview",
    title: "How to prepare for a PhD interview",
    topic: "PhD Applications",
    video_id: "C_-TMmuM6sA",
    summary: "The questions that come up again and again, what separates a weak answer from a strong one, and what to ask at the end.",
    body: `In our mock interview, one candidate gave weak answers and another gave strong ones. Both had done good research. The difference was preparation and honesty.

## "Tell us about yourself"

**Weak:** your name and your degree.

**Strong:** a short greeting, your subject, your thesis topic and lab, and how long you have worked in the field. Be polite, but you don't need to thank them again and again.

## "Explain your master's thesis"

This question is almost certain to come, so it should be your best answer. Cover the question, the method, the results and what they mean. Practise a two-minute version and a five-minute version out loud with a friend.

Expect follow-up questions about every method you name. If you mention an instrument, know how it works and why you used it.

## "What challenges did you face?"

"None" is not believable. Every research project has problems. Describe a real one, what you did about it and what you learned.

The same goes for mistakes. In the mock interview, the stronger candidate admitted to spilling a sample, explained how they repeated the work from a backup, and said they now always keep one. Labs are not looking for someone perfect. They are looking for someone honest and responsible.

## "Why this group?"

Don't tell them they are the best in the world. Talk about their papers, methods, instruments or field sites, and connect these to what you have done. Explain what you would bring as well as what you would learn.

## "Do you know this method?"

Don't just say yes. Say how well you know it: "I have done some basic coding in Python, for example…" Then the next question will be one you can answer.

## "Do you have any questions?"

Always have some. For example:

- How is the time split between lab, computer and fieldwork?
- Can I start straight away, or do samples need to be collected first?
- How long is the funding, and what happens after it ends?
- How long do students in this group usually take?
- May I contact current or former PhD students?

> Accept every interview invitation, even if you don't feel ready. Each one teaches you how interviews work. And ask your seniors which questions they were asked.`
  },
  {
    slug: "phd-in-the-usa-vs-europe",
    title: "PhD in the USA or Europe: how to choose",
    topic: "PhD Applications",
    video_id: "qbSmX3TYKL8",
    summary: "Applications, length, funding, freedom and work-life balance, compared by three PhD students in Chicago, Potsdam and Bratislava.",
    body: `One of us is doing a PhD in Chicago, one in Potsdam and one in Bratislava. Neither system is better. They suit different people. What follows is our own experience, and details vary between countries, universities and labs.

## Applying

- **USA:** you apply to a department, mainly for the fall intake, with deadlines around December and January. Expect a statement, a CV and usually three recommendation letters.
- **Europe:** positions are often advertised like jobs, all year round. Recommendation letters matter less at the start, and often you only give names.

In both, contact the professor first. It helps everywhere.

## Length

- **USA:** at least five years, often six or seven. The first one to two years include courses, and in many programmes you can earn a master's degree on the way.
- **Europe:** usually three to four years, because you start your research straight away. Some take longer.

## Freedom to explore

In the USA, you may be able to try different labs in the first months before you choose. That is useful if you are unsure or want to change field.

In Europe, the project is usually fixed from the start. That is ideal if you already know what you want to work on.

## Funding

- **USA:** you are paid through research or teaching assistantships. If project money runs out, teaching can often cover you.
- **Europe:** the money comes from the lab, the university, or a fellowship such as Marie Skłodowska-Curie or DAAD. It is secure for a fixed period, so ask what happens afterwards. In Germany, pay also depends on whether your contract is part-time or full-time.

## Exams along the way

US programmes usually have a candidacy exam at around two years. In Europe it depends: one of us has a smaller thesis defence after about a year and a half, and another has only the final defence.

## Life outside the lab

Europe wins here, in our experience. Working hours are more regular, holidays are fixed and paid, and weekends are free. In the USA it depends much more on the lab. Travel between countries is also easier in Europe.

## So which one?

- Choose the **USA** if you want broad training, time to explore and teaching experience, and a longer PhD is fine for you.
- Choose **Europe** if you know your topic, want to finish sooner, or plan to move into industry.

> Decide by what you need from a PhD, not by which place sounds more impressive.`
  },
  {
    slug: "how-to-become-a-space-researcher",
    title: "How to become a space researcher",
    topic: "Careers",
    video_id: "ercZkqpW6so",
    summary: "Ananya Srivastava went from geology to planetary science. Her advice on changing field, building experience and finding funding.",
    body: `Ananya Srivastava is a PhD candidate at the University of Western Ontario in Canada, where she studies planetary surfaces using remote sensing. She started out in geology. In our conversation she explained how she got there.

## You can start from almost any field

Space science brings many subjects together. Physics, geology and engineering are the usual routes, but architecture can lead to space architecture, and human physiology to human spaceflight. You don't have to abandon your degree. Look for where it meets space.

## Change field in small steps

Ananya didn't switch overnight. She did a few small projects, then a thesis, and then a PhD. Her advice:

- Read a few papers in the area.
- Talk to researchers on LinkedIn or at conferences.
- Find professors at your own university who already work on it.
- Offer to help with a project, or start a small one of your own.

## A second master's can help

She finished her first master's during the COVID pandemic, when PhD positions were hard to find and she felt her CV wasn't strong enough yet. So she took an M.Tech in remote sensing at the Indian Institute of Remote Sensing (IIRS), which is part of ISRO. She calls it the best career decision of her life.

What she told us about the programme:

- The teachers are ISRO scientists, and the work is close to real research.
- You choose a specialisation, such as geosciences, forestry, agriculture or urban planning.
- The thesis takes about a year.
- When she applied, selection was based on merit and an interview. Qualifying in GATE or NET is an advantage.

Admission rules change, so check the IIRS website before you apply.

## Careers after the PhD

The traditional route is a postdoc and then a research or faculty position. But space start-ups now hire scientists as well as engineers, for example to assess landing sites. Some companies are even working on mining asteroids.

## How she finds funding

Ananya has won several fellowships and travel grants. Her method is simple:

- Subscribe to the newsletters and mailing lists in your field.
- Notice which awards people around you win, and apply the following year.
- Keep a running list of opportunities.
- Apply for everything you are eligible for.

> Be proactive. Many opportunities are open to you, but nobody will tell you that they exist.`
  }
];
