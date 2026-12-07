// Allbody Plus Terms of Use shown in the app. Written for Canada and the United States, where the
// app is sold. Company details come from POLICY in privacy.ts; fill those in before launch, and
// publish the same text on the website (the App Store listing needs a Terms of Use link too).
import { POLICY, type Section } from './privacy';

const P = POLICY;

export const TERMS_SECTIONS: Section[] = [
  {
    title: '1. About these terms',
    blocks: [
      `These terms are an agreement between you and ${P.company}, ${P.address} ("Allbody Plus", "we", "us"). They apply when you use the Allbody Plus app and any related website or service. Our Privacy Policy explains how we handle your information and forms part of these terms.`,
      'By creating a plan, starting a free trial or subscribing, you accept these terms. If you do not accept them, please do not use the app.',
      'You must be at least 18 years old and able to enter a binding agreement to use Allbody Plus.',
      `Effective date: ${P.effective}. Last updated: ${P.updated}.`,
    ],
  },
  {
    title: '2. Your health comes first',
    blocks: [
      'Allbody Plus gives general fitness coaching. It is not medical advice, it is not a medical device, and it does not diagnose, treat or prevent any condition. It does not replace your doctor, physiotherapist or other health professional.',
      {
        list: [
          'Talk to your doctor before you start, especially if the safety check flags anything, or if you are pregnant, postpartum, going through menopause, taking a GLP-1 or other medication, or managing a heart, blood pressure, joint or bone condition.',
          'If you are postpartum, wait until your health professional says you are ready for exercise, and tell them if you have pelvic floor symptoms, pain or bleeding.',
          'Stop right away and get medical help if you feel chest pain, faintness, severe shortness of breath, or sharp or worsening pain.',
          'You choose the weights you lift. Suggested weights and adjustments are estimates; lift only what you can control with good form.',
          'Calories and other figures in the app are estimates and may not be accurate for you.',
        ],
      },
      'Exercise carries a risk of injury. You take part voluntarily and are responsible for training within your own limits, and for checking that your space and equipment are safe.',
    ],
  },
  {
    title: '3. Your account',
    blocks: [
      'Please give accurate information when you answer questions or save your account, because your plan depends on it. Keep your sign-in details private and tell us if you think someone else has used your account.',
      'You can start as a guest. If you do not save your plan to an email, you may lose it when you change or reset your phone.',
      'You can delete your account at any time in Settings → Delete account. Deleting your account does not cancel a subscription; see section 4.',
    ],
  },
  {
    title: '4. Membership, free trial and billing',
    blocks: [
      'Allbody Plus is a paid membership. Apart from viewing your plan and these pages, the app works only while you have an active free trial or subscription.',
      {
        list: [
          'Plans: monthly or yearly. Prices are shown in the app and in the App Store or Google Play before you confirm, in your local currency, plus any applicable tax.',
          'Free trial: the yearly plan includes a 14-day free trial for new members, once per person. You are not charged during the trial. Unless you cancel at least 24 hours before it ends, the yearly membership starts and is charged when the trial ends. We send a reminder 2 days before.',
          'Renewal: memberships renew automatically for the same period at the then-current price until you cancel. Apple or Google charges you within 24 hours before each period ends.',
          'Cancelling: cancel in your App Store or Google Play subscription settings, or from Settings → Membership in the app, at least 24 hours before the current period ends. Cancelling stops the next renewal. You keep full access until the end of the period you have already paid for, and you are not charged again.',
          'No refunds: all payments are final and non-refundable, including for the yearly plan. We do not give refunds or credits for partly used periods, unused months or days, or for cancelling partway through a monthly or yearly membership. Cancel during the free trial if you do not want to be charged.',
          'Payments are taken by Apple or Google, and only they can issue refunds, under their own refund policies. Nothing in these terms removes a refund right you have under the consumer protection laws where you live.',
          'Price changes: we will give you advance notice of a price increase through the app store and, where required, ask for your agreement. You can cancel before it takes effect.',
          'Offers: we may offer discounts or an extended trial, for example when you cancel. Each offer applies only on the terms shown with it.',
          'Invite a friend: if a friend you invite (by your circle code, within 30 days of creating her account) becomes a paying member on the yearly plan, you and she each get 2 extra months, once per friend. On Google Play we move your next renewal date 2 months later, so you are not charged for those months; otherwise we add 2 months of access to your account. The extra months have no cash value, cannot be transferred, and are not given if the purchase is refunded or the friend’s account is not a real, separate person. We may change or end this offer for new invitations at any time; rewards already earned are kept.',
        ],
      },
      'If a payment fails, Apple or Google may retry it for a short time, during which you may keep access. If it is not resolved, your membership ends.',
    ],
  },
  {
    title: '5. Using Allbody Plus',
    blocks: [
      'We give you a personal, non-exclusive, non-transferable licence to use the app on devices you own or control, for your own non-commercial training, while you follow these terms.',
      'Please do not:',
      {
        list: [
          'copy, resell, share or publish the app, its workouts, plans, photos or text, or use them to run classes or a competing service;',
          'reverse engineer, scrape or interfere with the app or its servers, or try to reach data that is not yours;',
          'share your account, or use the app for anything unlawful, harmful or abusive, including in messages you send us.',
        ],
      },
      'We may update, change or stop features to improve the app or keep it safe. If we ever stop offering Allbody Plus altogether, we will give you reasonable notice.',
    ],
  },
  {
    title: '6. Your content',
    blocks: [
      'Your answers, workouts, measurements and progress photos stay yours. You give us permission to store and process them only to run the app for you, as our Privacy Policy describes. Progress photos are private: only you can see them, and we never use them for marketing or show them to anyone else.',
      'If you send us ideas or feedback, we may use them to improve Allbody Plus without owing you anything, and we will not identify you without your permission.',
    ],
  },
  {
    title: '7. Our content',
    blocks: [
      'The app, its name and logo, workouts, plans, exercise photos, instructions and text belong to us or our licensors and are protected by copyright and trademark law. Apart from the licence in section 5, these terms give you no rights in them.',
    ],
  },
  {
    title: '8. Apple and Google',
    blocks: [
      'If you downloaded Allbody Plus from the App Store or Google Play, these terms are between you and us, not Apple or Google. We, not they, are responsible for the app, its content, maintenance and support, and for any claims about it, including product liability, legal or regulatory compliance, and intellectual property claims.',
      'If you got the app from the App Store: Apple has no obligation to provide maintenance or support. If the app fails to meet an applicable warranty, you can tell Apple, and Apple will refund the purchase price, if any; Apple has no other warranty obligation. Apple and its subsidiaries are third-party beneficiaries of these terms and may enforce them against you. You confirm that you are not in a country subject to a US government embargo or designated as a "terrorist supporting" country, and that you are not on a US government list of prohibited or restricted parties.',
      'Your use of the app store is also governed by Apple’s or Google’s own terms.',
    ],
  },
  {
    title: '9. Ending your use',
    blocks: [
      'You can stop using Allbody Plus at any time: cancel your membership and delete your account as described above.',
      'We may suspend or close an account that seriously or repeatedly breaks these terms, or where the law requires it. Where we reasonably can, we will tell you first and give you a chance to fix the problem. If we close your account without a good reason under these terms, we will ask Apple or Google to refund the unused part of your membership where they allow it.',
      'Sections 2, 6, 7, 10 and 11 continue to apply after your use ends.',
    ],
  },
  {
    title: '10. Our responsibility to you',
    blocks: [
      'We work hard to keep Allbody Plus accurate, safe and available, but we cannot promise it will always be error-free or uninterrupted, or that you will reach a particular result. Except as these terms say, the app is provided "as is".',
      'To the extent the law allows, we are not liable for indirect or unforeseeable losses, or for injury caused by not following section 2, and our total liability to you is limited to the greater of the amount you paid for Allbody Plus in the 12 months before the claim and CA$100 (or US$100 if you live in the United States).',
      'Nothing in these terms limits liability that cannot be limited by law, such as liability for death or personal injury caused by our negligence, fraud, or gross or intentional fault, or removes rights you have under the consumer protection laws where you live. Some places do not allow some of these limits, so they may not apply to you.',
    ],
  },
  {
    title: '11. Disputes and the law that applies',
    blocks: [
      `If something goes wrong, please contact us first at ${P.email}; most problems can be fixed quickly.`,
      `These terms are governed by the laws of ${P.province} and the federal laws of Canada that apply there. If you live elsewhere in Canada or in the United States, you also keep the protection of the mandatory consumer laws where you live, and you may bring a claim in the courts where you live.`,
      'Quebec residents: nothing in these terms limits your rights under the Consumer Protection Act, including your right to bring a claim before the courts of Quebec.',
    ],
  },
  {
    title: '12. Changes and contact',
    blocks: [
      'We may update these terms as the app or the law changes. We will post the new version here with a new date, and tell you in the app before a significant change takes effect. If you do not agree, you can cancel and delete your account before then; continuing after the change means you accept it.',
      'If any part of these terms cannot be enforced, the rest still applies. We may transfer these terms as part of a sale or reorganization of the business; your rights will not be reduced as a result.',
      `Contact: ${P.company}, a Canadian federal corporation, ${P.address}. Allbody Plus is an operating name of ${P.company}. Customer support: ${P.email}.`,
    ],
  },
];
