// Allbody Plus privacy policy shown in the app. Keep in step with the published version
// (draft: "Allbody Plus Privacy Policy (draft)" doc). Fill in these details before launch.
export const POLICY = {
  company: 'Toni Capital Inc.',
  /** City only: no street address is published. Swap in a PO box or virtual mailbox if one is set up. */
  address: 'Toronto (North York), Ontario, Canada',
  email: 'support@allbodyplus.com',
  emailProvider: 'Supabase, Inc. (sign-in email service)',
  emailProviderWhere: 'United States',
  /** Province whose laws govern the Terms of Use (where the company is based). */
  province: 'Ontario',
  effective: 'December 6, 2026',
  updated: 'December 6, 2026',
};

export type Block = string | { list: string[] } | { table: string[][] };
export interface Section {
  title: string;
  blocks: Block[];
}

const P = POLICY;

export const PRIVACY_SECTIONS: Section[] = [
  {
    title: '1. Who we are',
    blocks: [
      `Allbody Plus is a strength-training app for plus-size women, operated by ${P.company}, ${P.address} ("Allbody Plus", "we", "us"). This policy explains what personal information the Allbody Plus app collects, why, who we share it with, and the choices and rights you have. It applies to everyone who uses the app, in Canada, the United States or elsewhere.`,
      `Allbody Plus (also Allbody+, AllbodyPlus, allbodyplus and a+) is a digital fitness and wellness platform owned and operated by ${P.company}, a Canadian federal corporation, ${P.address}. Allbody Plus is an operating name of ${P.company}. Our privacy officer is responsible for how we protect personal information: contact them at ${P.email}.`,
      `Effective date: ${P.effective}. Last updated: ${P.updated}.`,
    ],
  },
  {
    title: '2. Information we collect',
    blocks: [
      'We collect only what we need to build and adjust your training plan. Items marked "health" are sensitive: we ask for them directly, use them only to tailor your training, and never sell them.',
      {
        table: [
          ['What', 'Examples', 'Needed?'],
          ['Account', 'First name, email, password (stored only as a secure hash), account ID', 'Email only if you choose to save an account'],
          ['Training preferences', 'Goal, experience, days and minutes, equipment, units, country and time zone (from your phone)', 'Yes, to build your plan'],
          ['Health: joints and mobility', 'Joints that need care, whether floor exercises are comfortable', 'Optional, but your plan is less safe without it'],
          ['Health: safety check', 'Yes/no answers about heart, blood pressure, dizziness or bone/joint conditions', 'Yes'],
          ['Health: about you', 'Life stage (postpartum or menopause), GLP-1 medication (yes or no only), work schedule', 'Optional'],
          ['Health: daily check-in', 'Energy, sleep, and symptoms such as joint pain, hot flashes, nausea or brain fog', 'Optional'],
          ['Feelings', 'How you want to feel (for example confident or calm), and how you felt before and after each workout (for example stressed, calm or energized)', 'Optional'],
          ['Workouts', 'Sets, reps, weights, effort, ratings, records, badges, custom workouts, favourite and excluded exercises', 'Yes, to adjust your weights'],
          ['Health: body measurements', 'Weight and waist', 'Optional'],
          ['Health: estimated calories', 'Calories burned per workout, estimated from your workout and body weight', 'Worked out automatically when you log a workout'],
          ['Health: Apple Health / Health Connect', 'Only if you connect it: we read your most recent body weight, and save your finished workouts and calories', 'Optional, off unless you turn it on'],
          ['Health: progress photos', 'Front, side and back photos from your camera or library', 'Optional'],
          ['Feedback', 'Messages and ratings you choose to send us, with your app version and phone type. Your email only if you tick “You can email me”', 'Optional'],
          ['Subscription', 'Plan, trial and renewal status, an anonymous purchase ID (from Apple or Google, through RevenueCat)', 'Yes, if you subscribe'],
          ['Technical', 'Sign-in tokens, and server logs of requests (IP address, time, device type) kept by our hosting provider', 'Yes, to keep the app working'],
        ],
      },
      'We do not collect your payment card details (Apple or Google handle payment), your precise location, your contacts or advertising identifiers. We do not use tracking or advertising tools.',
      'Apple Health and Google Health Connect: if you connect them, we read only your most recent body weight (to estimate calories) and write your finished workouts and their estimated calories. Data from Apple Health or Health Connect is never used for advertising, never sold, and never shared with anyone else. You can disconnect at any time in Settings, or remove access in Apple Health or Health Connect.',
      'Reminders and motivational messages are scheduled on your phone. They are on by default once you allow notifications, and you can turn them off in Settings → Reminders. Their wording is chosen on your phone from your plan, your weekly streak and the feelings you shared; no notification data is sent to us.',
      'The app keeps some information on your phone so it works offline and resumes where you left off: your sign-in session, your onboarding answers, your reminder settings and any workout in progress. Deleting the app removes it.',
    ],
  },
  {
    title: '3. How we use it, and your consent',
    blocks: [
      'We use your information only to run Allbody Plus for you:',
      {
        list: [
          'Build and adjust your plan: choose exercises and versions that suit your joints, equipment and experience; set starting weights; raise or lower weights after each workout; make a session lighter on a low-energy day.',
          'Show your progress: history, records, weekly streak, charts, badges and photos, and how training changes how you feel.',
          'Write your reminders and messages around the feeling you want and what your own workouts show. We never use your feelings for advertising or share them.',
          'Run your account and subscription: sign-in, email confirmation, password resets, trial and renewal status.',
          'Keep the service safe and working: prevent abuse, fix problems, and meet legal obligations.',
        ],
      },
      'Consent: we ask for health information only on screens that explain why, and most of it is optional. By answering, you consent to us using it for these purposes. You can change or remove optional answers in Settings at any time, or withdraw consent entirely by deleting your account.',
      'What we never do:',
      {
        list: [
          'We do not sell or rent your personal information, including health information.',
          'We do not use it for advertising, and we do not share it with advertisers or data brokers.',
          'We do not use your health information to make decisions about insurance, credit, employment or housing.',
          'We do not make automated decisions with legal or similarly significant effects. Your plan’s weights are adjusted automatically, and you can always change them.',
        ],
      },
      'If we ever want to use your information for a new purpose, we will tell you first and ask for your consent where the law requires it.',
    ],
  },
  {
    title: '4. Who we share it with, and where it is stored',
    blocks: [
      'We share personal information only with service providers that help us run Allbody Plus, under contracts that limit them to processing it on our instructions and require them to protect it.',
      {
        table: [
          ['Provider', 'What they do', 'Where'],
          ['Supabase, Inc.', 'Database, sign-in and private photo storage', 'Servers in Canada (Montréal region); company based in the United States'],
          ['RevenueCat, Inc.', 'Subscription status and receipts (no health information)', 'United States'],
          ['Apple and Google', 'App stores and payment, under their own privacy policies', 'Global'],
          [P.emailProvider, 'Confirmation and password emails (email address and first name)', P.emailProviderWhere],
          ['Functional Software, Inc. (Sentry)', 'Crash and error reports: device and app details and an account number, never your name, email or health information', 'United States'],
        ],
      },
      'Circles are optional. If you start or join one, the other members (up to 5 friends you invite or who invite you) see your first name, how many days you promised to work out this week, how many you have done, whether you paused the week, and your streak. They never see your weights, measurements, body details, photos, moods, health information or notes. Cheers and nudges you send show your first name. You can leave a circle at any time, and they stop seeing your week straight away. If you allow notifications, we send cheers, nudges and friends joining your circle to your phone through Expo (650 Industries, Inc., United States) and Google Firebase Cloud Messaging or Apple Push Notification service; these messages contain only a friend’s first name and a short line. You can turn them off in Settings, Reminders.',
      'We may also disclose information when the law requires it (for example a valid court order), to protect someone’s safety or our legal rights, or as part of a sale or merger of the business, in which case the buyer must honour this policy and we will tell you before your information is governed by a different one.',
      'Your data is stored in Canada, but some providers are based in the United States and may access it there, where it may be subject to US law, including lawful access by authorities. Before using a provider outside Quebec or Canada, we assess the risks and require contractual protection equivalent to Canadian law.',
    ],
  },
  {
    title: '5. How long we keep it, and how we protect it',
    blocks: [
      'We keep your information for as long as you have an account, because your plan and progress depend on your history.',
      {
        list: [
          'When you delete your account (Settings → Delete account), your account, plan, workouts, check-ins, measurements and photos are deleted from our live systems right away. Copies in encrypted backups are erased automatically within 30 days.',
          'Guest accounts (used before you save your plan to an email) may be deleted after 12 months without activity.',
          'Server logs are kept by our hosting provider for a limited time for security and troubleshooting.',
          'Subscription records may be kept longer where tax or consumer law requires, without your health information.',
        ],
      },
      'Your information is encrypted in transit and at rest. Database rules let each account read only its own data. Progress photos are stored privately and shown only through links that expire within an hour. Only people who need access to run the service can reach the systems, and passwords are stored only as secure hashes.',
      'If a security incident puts your information at risk, we will notify you without undue delay, and notify regulators where required, including the Office of the Privacy Commissioner of Canada, Quebec’s Commission d’accès à l’information, the US Federal Trade Commission under its Health Breach Notification Rule, and state authorities.',
    ],
  },
  {
    title: '6. Your rights and choices',
    blocks: [
      'Wherever you live, you can:',
      {
        list: [
          `See and correct your information: most of it is visible and editable in the app. For a full copy, email ${P.email}.`,
          'Get a copy to take elsewhere, in a common format such as JSON or CSV.',
          'Delete your account in the app: Settings → Delete account. This starts right away. It does not cancel an Apple or Google subscription: cancel it first in your App Store or Google Play subscription settings.',
          'Withdraw consent for optional health information by removing it in Settings, or entirely by deleting your account.',
          'Complain to us, and to a regulator if you are not satisfied.',
        ],
      },
      `To make a request, email ${P.email} from the address on your account. We may ask you to confirm your identity. We respond within 30 days (45 days where US state law allows, extended once if needed). Requests are free.`,
      'Canada: you have rights of access, correction and complaint under PIPEDA and provincial laws, and can complain to the Office of the Privacy Commissioner of Canada (or, where a provincial privacy law applies, to that province’s commissioner).',
      'Quebec: you also have the right to data portability, to be informed of decisions made by automated processing, and to de-indexing where the law allows. You can complain to the Commission d’accès à l’information du Québec.',
      'United States: depending on your state, you may have the right to know, access, correct, delete and port your information, to opt out of sale, targeted advertising and profiling (we do none of these), and to limit use of sensitive data (we use it only to provide the service). If we deny a request, you can appeal by replying to our decision; we answer appeals within 60 days. We will not treat you differently for exercising your rights. Because we do not sell your information or use it for targeted advertising, there is nothing for a Global Privacy Control or Do Not Track signal to switch off. Where state law allows, someone you authorize may make a request for you.',
    ],
  },
  {
    title: '7. Consumer Health Data Privacy Policy',
    blocks: [
      'This is our consumer health data privacy policy under Washington’s My Health My Data Act and similar laws in Nevada, Connecticut and other states.',
      'Consumer health data we collect: joints and mobility limits; safety-check answers; life stage (postpartum or menopause); whether you take a GLP-1 medication (yes or no); daily check-ins (energy, sleep, symptoms); how you felt before and after workouts; weight and waist; progress photos; and workout data that reflects your physical abilities.',
      'Why: only to provide the training service you ask for. Where it comes from: directly from you, and from your use of the app.',
      'Who we share it with: only our processors that store and run the app for us (Supabase). We do not share consumer health data with any third party or affiliate, and we do not sell it. If that ever changes, we will ask for your separate consent first, and for written authorization before any sale.',
      {
        list: [
          'Confirm whether we collect, share or sell your consumer health data, and get a copy along with a list of every third party and affiliate we have shared it with.',
          'Withdraw your consent to its collection and sharing.',
          'Have it deleted, including from backups and our processors (Settings → Delete account).',
        ],
      },
      `We respond within 45 days (extendable once by 45 days, with notice), free of charge, and you can appeal a refusal. Contact: ${P.email}. We do not use geofences around health care locations.`,
    ],
  },
  {
    title: '8. Children, health and changes',
    blocks: [
      `Allbody Plus is for adults aged 18 and over. We do not knowingly collect information from anyone under 18. If you believe a minor has created an account, contact ${P.email} and we will delete it.`,
      'Allbody Plus provides fitness coaching, not medical care. It is not a medical device and does not diagnose or treat any condition. If the safety check flags a concern, please talk to your doctor before training. Allbody Plus is not covered by HIPAA.',
      'We will post any change to this policy here and update the date. If a change affects how we use your health information or anything you consented to, we will tell you in the app first and ask for your consent where required.',
      `Questions about this policy, your personal information, your data protection rights or our services: ${P.company}, a Canadian federal corporation, ${P.address}. Allbody Plus is an operating name of ${P.company}. Privacy inquiries and customer support: ${P.email}.`,
    ],
  },
];
