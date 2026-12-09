import type { PaperDraft } from '../shared/types.js';

/**
 * Three realistic starter papers so every view (cards, quote feed, matrix,
 * exports) is meaningful on first launch. Quotes are short illustrative
 * excerpts for demonstration; replace them with your own reading notes.
 */
export const SEED_PAPERS: PaperDraft[] = [
  {
    title: 'Experimental evidence on the productivity effects of generative AI',
    authors: ['Shakked Noy', 'Whitney Zhang'],
    journal: 'Science',
    year: 2023,
    doi: '10.1126/science.adh2586',
    url: 'https://www.science.org/doi/10.1126/science.adh2586',
    status: 'read',
    methodology: 'Empirical',
    topics: ['AI & Work', 'Writing Productivity'],
    keywords: ['generative AI', 'field experiment', 'writing', 'productivity'],
    date_added: '2024-01-12',
    takeaway:
      'In a preregistered field experiment, access to a generative writing assistant raised writing speed and quality while compressing the gap between stronger and weaker writers.',
    notes:
      'Useful benchmark for the “AI as leveller” argument. Note the task was bounded, single-session writing — not long-horizon research work.',
    quotes: [
      {
        id: 'q_noy01',
        text: 'Access to the AI assistant increased the number of documents completed per unit time and raised the quality of the writing, with the largest gains accruing to less experienced writers.',
        reference: 'p. 1',
        role: 'Core Claim',
        keywords: ['productivity', 'writing quality', 'experience'],
      },
      {
        id: 'q_noy02',
        text: 'The experiment assigned realistic, occupation-specific writing tasks to college-educated professionals rather than students in a laboratory setting.',
        reference: 'Section 2.1',
        role: 'Methodology',
        keywords: ['field experiment', 'external validity'],
      },
      {
        id: 'q_noy03',
        text: 'Because the tasks were short and self-contained, the results may overstate gains for work that requires sustained context and judgement.',
        reference: 'p. 8',
        role: 'Limitation / Gap',
        keywords: ['task scope', 'generalisation'],
      },
    ],
  },
  {
    title:
      'Artificial Intelligence and the Modern Productivity Paradox: A Clash of Expectations and Statistics',
    authors: ['Erik Brynjolfsson', 'Daniel Rock', 'Chad Syverson'],
    journal: 'NBER Working Paper Series',
    year: 2019,
    doi: '10.3386/w24001',
    url: 'https://www.nber.org/papers/w24001',
    status: 'reading',
    methodology: 'Theoretical',
    topics: ['AI & Work', 'Productivity Paradox'],
    keywords: ['productivity paradox', 'general purpose technology', 'implementation lags'],
    date_added: '2024-02-03',
    takeaway:
      'AI may be a general-purpose technology whose productivity payoff is delayed by complementary investments, reorganisation, and measurement gaps — explaining why excitement and aggregate statistics diverge.',
    notes:
      'Pairs well with the Noy & Zhang experiment: micro-level gains can coexist with slow aggregate effects. Good source for the “implementation lag” frame.',
    quotes: [
      {
        id: 'q_bryn01',
        text: 'The paradox is that you can see the computer age everywhere but in the productivity statistics.',
        reference: 'Section 1',
        role: 'Definition',
        keywords: ['Solow paradox', 'measurement'],
      },
      {
        id: 'q_bryn02',
        text: 'General purpose technologies require co-invention and organisational change before their economic benefits are fully realised.',
        reference: 'Section 3',
        role: 'Core Claim',
        keywords: ['GPT', 'co-invention', 'organisational change'],
      },
      {
        id: 'q_bryn03',
        text: 'Mismeasurement of digital outputs and intangible investments can understate true productivity growth.',
        reference: 'Section 4.2',
        role: 'Empirical Evidence',
        keywords: ['measurement', 'intangibles'],
      },
    ],
  },
  {
    title:
      'Navigating the Jagged Technological Frontier: Field Experimental Evidence of the Effects of AI on Knowledge Worker Productivity and Quality',
    authors: [
      'Fabrizio Dell’Acqua',
      'Edward McFowland III',
      'Ethan Mollick',
      'Hila Lifshitz-Assaf',
      'Katherine Kellogg',
      'Saran Rajendran',
      'Lisa Krayer',
      'François Candelon',
      'Karim R. Lakhani',
    ],
    journal: 'Harvard Business School Working Paper',
    year: 2023,
    doi: '10.2139/ssrn.4573321',
    url: 'https://www.hbs.edu/faculty/Pages/item.aspx?num=65396',
    status: 'cited',
    methodology: 'Empirical',
    topics: ['AI & Work', 'Knowledge Work'],
    keywords: ['jagged frontier', 'consulting', 'field experiment', 'quality'],
    date_added: '2024-03-18',
    takeaway:
      'AI helps knowledge workers inside its capability frontier but can degrade performance just outside it, producing a “jagged” productivity effect that depends on task-AI fit and worker verification.',
    notes:
      'The “jagged frontier” is the most useful concept for my literature review. Contrast with the levelling story in Noy & Zhang — task selection matters.',
    quotes: [
      {
        id: 'q_dell01',
        text: 'For tasks inside the frontier, consultants using AI completed more tasks, worked faster, and produced higher-quality output.',
        reference: 'p. 2',
        role: 'Empirical Evidence',
        keywords: ['performance', 'consulting'],
      },
      {
        id: 'q_dell02',
        text: 'For a task outside the frontier, consultants using AI were significantly more likely to produce incorrect answers.',
        reference: 'p. 3',
        role: 'Core Claim',
        keywords: ['jagged frontier', 'errors', 'over-reliance'],
      },
      {
        id: 'q_dell03',
        text: 'The boundary of AI capability is uneven and not obvious to users, which makes calibration and verification central design problems.',
        reference: 'Section 6',
        role: 'Limitation / Gap',
        keywords: ['calibration', 'verification', 'task design'],
      },
    ],
  },
];
