/**
 * Mock data for the gallery's example screens: an invented ceramics school.
 * No real people, prices or customers.
 */
import type { Locale } from '../lib/locales';

export interface Lesson {
  id: string;
  title: string;
  minutes: number;
  free?: boolean;
  done?: boolean;
  kind: 'video' | 'quiz' | 'text';
}
export interface CourseSection {
  id: string;
  title: string;
  lessons: Lesson[];
}
export interface CourseSummary {
  slug: string;
  title: string;
  subtitle: string;
  level: string;
  lessons: number;
  hours: string;
  price: string;
  students: number;
  status: 'published' | 'draft' | 'scheduled';
  updated: string;
  revenue: string;
  art: 'book' | 'video' | 'branding' | 'quiz' | 'certificate' | 'launch';
  progress?: number;
}

export interface SchoolContent {
  school: { name: string; tagline: string };
  nav: { courses: string; about: string; pricing: string; signIn: string; start: string; home: string; myCourses: string; catalog: string; profile: string; account: string; signOut: string; settings: string; language: string };
  footer: { columns: { title: string; links: string[] }[]; rights: string; madeWith: string };
  hero: { eyebrow: string; title: string; text: string; primary: string; secondary: string; proof: string };
  coursesTitle: string;
  coursesText: string;
  viewAll: string;
  features: { title: string; text: string; art: 'video' | 'quiz' | 'certificate' }[];
  featuresTitle: string;
  instructor: { name: string; role: string; quote: string };
  faqTitle: string;
  faq: { q: string; a: string }[];
  ctaTitle: string;
  ctaText: string;
  courses: CourseSummary[];
  course: {
    crumbs: string[];
    title: string;
    subtitle: string;
    meta: string[];
    learn: string[];
    learnTitle: string;
    contentTitle: string;
    contentMeta: string;
    sections: CourseSection[];
    price: string;
    oldPrice: string;
    buy: string;
    preview: string;
    includesTitle: string;
    includes: string[];
    guarantee: string;
    trailer: string;
    free: string;
    instructorTitle: string;
    lessonsWord: string;
  };
  lesson: {
    back: string;
    progress: string;
    title: string;
    complete: string;
    previous: string;
    next: string;
    curriculum: string;
    attachments: string;
    files: { name: string; size: string }[];
    body: string;
  };
  admin: {
    nav: { dashboard: string; courses: string; students: string; sales: string; coupons: string; emails: string; settings: string; site: string; school: string; grow: string };
    coursesTitle: string;
    coursesMeta: string;
    newCourse: string;
    stats: { label: string; detail: string; value: string; trend: string; art: 'cap' | 'payments' | 'certificate' }[];
    tabs: { all: string; published: string; drafts: string };
    search: string;
    columns: { course: string; status: string; students: string; price: string; updated: string; actions: string };
    status: { published: string; draft: string; scheduled: string };
    rowMenu: { edit: string; preview: string; duplicate: string; delete: string };
    newDialog: { title: string; text: string; name: string; namePlaceholder: string; create: string };
    edit: {
      crumbs: string[];
      title: string;
      saved: string;
      save: string;
      preview: string;
      basics: string;
      basicsText: string;
      name: string;
      subtitle: string;
      description: string;
      descriptionValue: string;
      level: string;
      levels: string[];
      pricing: string;
      pricingText: string;
      free: string;
      freeText: string;
      paid: string;
      paidText: string;
      price: string;
      priceError: string;
      cover: string;
      coverText: string;
      coverTypes: string;
      visibility: string;
      visibilityText: string;
      listed: string;
      listedText: string;
      certificate: string;
      certificateText: string;
      previewTitle: string;
      danger: string;
      deleteCourse: string;
    };
  };
}

const en: SchoolContent = {
  school: { name: 'Maya Ceramics', tagline: 'Pottery courses you can follow at home, at your own pace.' },
  nav: {
    courses: 'Courses',
    about: 'About',
    pricing: 'Pricing',
    signIn: 'Sign in',
    start: 'Browse courses',
    home: 'Home',
    myCourses: 'My courses',
    catalog: 'Catalog',
    profile: 'Profile',
    account: 'Account',
    signOut: 'Sign out',
    settings: 'Settings',
    language: 'עברית',
  },
  footer: {
    columns: [
      { title: 'Courses', links: ['All courses', 'Free lessons', 'Gift a course'] },
      { title: 'School', links: ['About Maya', 'Studio visits', 'Contact'] },
      { title: 'Help', links: ['Questions', 'Terms', 'Privacy'] },
    ],
    rights: '© 2026 Maya Ceramics',
    madeWith: 'Runs on TrickTic Courses',
  },
  hero: {
    eyebrow: 'New: Glazes from scratch',
    title: 'Learn pottery from your own kitchen table',
    text: 'Short video lessons, clear steps and feedback on your pieces. Start with a free lesson and keep the course for life.',
    primary: 'Browse courses',
    secondary: 'Watch a free lesson',
    proof: '2,400 students · rated 4.9',
  },
  coursesTitle: 'Courses',
  coursesText: 'From your first bowl to your own glaze recipes.',
  viewAll: 'All courses',
  featuresTitle: 'How you learn',
  features: [
    { title: 'Video you can pause', text: 'Every step filmed close up, in lessons of five to fifteen minutes.', art: 'video' },
    { title: 'Check your progress', text: 'Short quizzes after each part, so you know what to practise.', art: 'quiz' },
    { title: 'A certificate at the end', text: 'Finish the course and download your certificate.', art: 'certificate' },
  ],
  instructor: {
    name: 'Maya Cohen',
    role: 'Potter and teacher, 15 years at the wheel',
    quote: 'I teach the way I learned: one honest step at a time, with clay on your hands from the first minute.',
  },
  faqTitle: 'Questions',
  faq: [
    { q: 'Do I need a wheel?', a: 'No. The hand-building course needs only clay and a table. The wheel course says which wheel works for a home studio.' },
    { q: 'How long do I keep access?', a: 'For life, including every new lesson added to the course.' },
    { q: 'Can I get a refund?', a: 'Yes, within 14 days of buying, if you have watched less than a third of the course.' },
  ],
  ctaTitle: 'Your first bowl is one lesson away',
  ctaText: 'Start with the free lesson. No card needed.',
  courses: [
    { slug: 'wheel', title: 'Wheel throwing basics', subtitle: 'Centre, open and pull your first cylinder', level: 'Beginner', lessons: 24, hours: '6 h', price: '$89', students: 1284, status: 'published', updated: 'Nov 28', revenue: '$41,120', art: 'video', progress: 62 },
    { slug: 'glazes', title: 'Glazes from scratch', subtitle: 'Mix, test and fire your own colours', level: 'Intermediate', lessons: 18, hours: '4.5 h', price: '$119', students: 532, status: 'published', updated: 'Nov 25', revenue: '$22,610', art: 'branding', progress: 18 },
    { slug: 'hand', title: 'Hand-building at home', subtitle: 'Pinch, coil and slab without a wheel', level: 'Beginner', lessons: 16, hours: '3.5 h', price: 'Free', students: 2051, status: 'published', updated: 'Nov 12', revenue: '—', art: 'book' },
    { slug: 'studio', title: 'Set up a home studio', subtitle: 'Space, tools and a kiln on a budget', level: 'All levels', lessons: 9, hours: '2 h', price: '$49', students: 0, status: 'draft', updated: 'Today', revenue: '$0', art: 'launch' },
    { slug: 'sell', title: 'Selling your work', subtitle: 'Photos, prices and your first market', level: 'Intermediate', lessons: 12, hours: '3 h', price: '$69', students: 0, status: 'scheduled', updated: 'Yesterday', revenue: '$0', art: 'certificate' },
  ],
  course: {
    crumbs: ['Courses', 'Wheel throwing basics'],
    title: 'Wheel throwing basics',
    subtitle: 'Centre the clay, open it and pull your first cylinder, then trim and finish three pieces you will use every day.',
    meta: ['Beginner', '24 lessons', '6 hours', 'English and Hebrew subtitles'],
    learnTitle: 'What you will learn',
    learn: [
      'Wedge and centre clay without fighting it',
      'Open, pull and shape walls of even thickness',
      'Trim a foot ring and finish a rim',
      'Make a mug, a bowl and a plate that last',
    ],
    contentTitle: 'Course content',
    contentMeta: '4 parts · 24 lessons · 6 hours',
    sections: [
      {
        id: 's1',
        title: 'Before the wheel',
        lessons: [
          { id: 'l1', title: 'Welcome and what you need', minutes: 6, free: true, kind: 'video', done: true },
          { id: 'l2', title: 'Wedging: preparing the clay', minutes: 11, free: true, kind: 'video', done: true },
          { id: 'l3', title: 'Setting up your wheel', minutes: 8, kind: 'video', done: true },
        ],
      },
      {
        id: 's2',
        title: 'Centring and opening',
        lessons: [
          { id: 'l4', title: 'Centring, step by step', minutes: 14, kind: 'video', done: true },
          { id: 'l5', title: 'Opening the clay', minutes: 9, kind: 'video' },
          { id: 'l6', title: 'Check yourself: centring', minutes: 5, kind: 'quiz' },
        ],
      },
      {
        id: 's3',
        title: 'Pulling walls',
        lessons: [
          { id: 'l7', title: 'Your first pull', minutes: 12, kind: 'video' },
          { id: 'l8', title: 'Even walls and common mistakes', minutes: 10, kind: 'video' },
          { id: 'l9', title: 'Shaping a cylinder', minutes: 13, kind: 'video' },
        ],
      },
      {
        id: 's4',
        title: 'Trimming and finishing',
        lessons: [
          { id: 'l10', title: 'When the clay is leather hard', minutes: 7, kind: 'text' },
          { id: 'l11', title: 'Trimming a foot ring', minutes: 15, kind: 'video' },
        ],
      },
    ],
    price: '$89',
    oldPrice: '$129',
    buy: 'Buy the course',
    preview: 'Watch a free lesson',
    includesTitle: 'This course includes',
    includes: ['6 hours of video', 'Quizzes after each part', 'A certificate when you finish', 'Lifetime access'],
    guarantee: 'Refund within 14 days',
    trailer: 'Course trailer',
    free: 'Free',
    instructorTitle: 'Your teacher',
    lessonsWord: 'lessons',
  },
  lesson: {
    back: 'Wheel throwing basics',
    progress: '4 of 11 lessons done',
    title: 'Opening the clay',
    complete: 'Done, next lesson',
    previous: 'Previous lesson',
    next: 'Next lesson',
    curriculum: 'Course content',
    attachments: 'Files for this lesson',
    files: [
      { name: 'opening-checklist.pdf', size: '240 KB' },
      { name: 'wall-thickness-guide.pdf', size: '1.2 MB' },
    ],
    body: `<p>With the clay centred, you will now <strong>open</strong> it: press a well into the middle, then widen the floor to the size of your pot. Take it slowly; a floor that is too thin cracks in the kiln.</p>
<h2>Find the centre</h2>
<p>Keep your elbows on your knees and your hands joined. Press down with your thumbs, a little to one side of the exact middle, so the clay moves under them rather than against them.</p>
<ol><li>Wet your hands and the clay.</li><li>Press down until about 1 cm of clay is left under your thumbs.</li><li>Pull the floor towards you to widen it, keeping the same depth.</li></ol>
<blockquote>Measure the floor with a needle tool before you widen it. You will soon feel it without measuring.</blockquote>
<h2>Common mistakes</h2>
<ul><li>Opening too fast: the clay goes off centre again.</li><li>Leaving water in the well: the floor softens and cracks.</li></ul>
<p>Next lesson: your first pull. Have a sponge on a stick ready.</p>`,
  },
  admin: {
    nav: { dashboard: 'Home', courses: 'Courses', students: 'Students', sales: 'Sales', coupons: 'Coupons', emails: 'E-mails', settings: 'Settings', site: 'View site', school: 'School', grow: 'Grow' },
    coursesTitle: 'Courses',
    coursesMeta: '5 courses · 3,867 students',
    newCourse: 'New course',
    stats: [
      { label: 'Students', detail: 'this month', value: '312', trend: '+18%', art: 'cap' },
      { label: 'Sales', detail: 'this month', value: '$9,870', trend: '+6%', art: 'payments' },
      { label: 'Finished a course', detail: 'this month', value: '47', trend: '0%', art: 'certificate' },
    ],
    tabs: { all: 'All', published: 'Published', drafts: 'Drafts' },
    search: 'Search courses',
    columns: { course: 'Course', status: 'Status', students: 'Students', price: 'Price', updated: 'Updated', actions: 'Actions' },
    status: { published: 'Published', draft: 'Draft', scheduled: 'Scheduled' },
    rowMenu: { edit: 'Edit', preview: 'Preview', duplicate: 'Duplicate', delete: 'Delete' },
    newDialog: { title: 'New course', text: 'You can change everything later.', name: 'Course name', namePlaceholder: 'Wheel throwing basics', create: 'Create course' },
    edit: {
      crumbs: ['Courses', 'Wheel throwing basics'],
      title: 'Wheel throwing basics',
      saved: 'Saved',
      save: 'Save',
      preview: 'Preview',
      basics: 'Basics',
      basicsText: 'What learners see first in the catalog.',
      name: 'Course name',
      subtitle: 'One line under the name',
      description: 'Description',
      descriptionValue: 'Centre the clay, open it and pull your first cylinder, then trim and finish three pieces you will use every day.',
      level: 'Level',
      levels: ['Beginner', 'Intermediate', 'Advanced', 'All levels'],
      pricing: 'Price',
      pricingText: 'Payments go straight to your own Stripe account.',
      free: 'Free',
      freeText: 'Anyone who signs up can take it.',
      paid: 'Paid',
      paidText: 'One payment, lifetime access.',
      price: 'Price in dollars',
      priceError: 'Enter a price of at least $1',
      cover: 'Cover picture',
      coverText: 'Shown on the course card and at the top of the course page.',
      coverTypes: 'PNG or JPG',
      visibility: 'Visibility',
      visibilityText: 'Who can find and open the course.',
      listed: 'Show in the catalog',
      listedText: 'Off: only people with the link can open it.',
      certificate: 'Certificate when finished',
      certificateText: 'Learners download it after the last lesson.',
      previewTitle: 'In the catalog',
      danger: 'Delete course',
      deleteCourse: 'Delete course',
    },
  },
};

const he: SchoolContent = {
  school: { name: 'קרמיקה עם מאיה', tagline: 'קורסי קדרות שאפשר ללמוד מהבית, בקצב שלך.' },
  nav: {
    courses: 'קורסים',
    about: 'אודות',
    pricing: 'מחירים',
    signIn: 'כניסה',
    start: 'לכל הקורסים',
    home: 'בית',
    myCourses: 'הקורסים שלי',
    catalog: 'קטלוג',
    profile: 'פרופיל',
    account: 'החשבון',
    signOut: 'יציאה',
    settings: 'הגדרות',
    language: 'English',
  },
  footer: {
    columns: [
      { title: 'קורסים', links: ['כל הקורסים', 'שיעורים חינם', 'קורס במתנה'] },
      { title: 'הסטודיו', links: ['על מאיה', 'ביקור בסטודיו', 'יצירת קשר'] },
      { title: 'עזרה', links: ['שאלות', 'תנאי שימוש', 'פרטיות'] },
    ],
    rights: '© 2026 קרמיקה עם מאיה',
    madeWith: 'פועל על TrickTic Courses',
  },
  hero: {
    eyebrow: 'חדש: זיגוגים מאפס',
    title: 'ללמוד קדרות על שולחן המטבח',
    text: 'שיעורי וידאו קצרים, שלבים ברורים ומשוב על העבודות שלך. מתחילים בשיעור חינם, והקורס נשאר שלך לתמיד.',
    primary: 'לכל הקורסים',
    secondary: 'לצפייה בשיעור חינם',
    proof: '2,400 תלמידים · דירוג 4.9',
  },
  coursesTitle: 'קורסים',
  coursesText: 'מהקערה הראשונה ועד מתכוני זיגוג משלך.',
  viewAll: 'לכל הקורסים',
  featuresTitle: 'איך לומדים',
  features: [
    { title: 'וידאו שאפשר לעצור', text: 'כל שלב מצולם מקרוב, בשיעורים של חמש עד חמש עשרה דקות.', art: 'video' },
    { title: 'בודקים את ההתקדמות', text: 'בוחן קצר אחרי כל פרק, כדי לדעת מה לתרגל.', art: 'quiz' },
    { title: 'תעודה בסוף', text: 'מסיימים את הקורס ומורידים את התעודה.', art: 'certificate' },
  ],
  instructor: {
    name: 'מאיה כהן',
    role: 'קדרית ומורה, 15 שנה על האובניים',
    quote: 'אני מלמדת כמו שלמדתי: צעד כן אחד בכל פעם, עם חימר על הידיים מהדקה הראשונה.',
  },
  faqTitle: 'שאלות',
  faq: [
    { q: 'צריך אובניים?', a: 'לא. בקורס העבודה הידנית צריך רק חימר ושולחן. בקורס האובניים מוסבר איזה אובניים מתאימים לסטודיו ביתי.' },
    { q: 'לכמה זמן הקורס שלי?', a: 'לתמיד, כולל כל שיעור חדש שיתווסף לקורס.' },
    { q: 'אפשר לקבל החזר?', a: 'כן, תוך 14 יום מהקנייה, אם צפית בפחות משליש מהקורס.' },
  ],
  ctaTitle: 'הקערה הראשונה שלך במרחק שיעור אחד',
  ctaText: 'מתחילים בשיעור החינמי. בלי כרטיס אשראי.',
  courses: [
    { slug: 'wheel', title: 'יסודות העבודה באובניים', subtitle: 'מירכוז, פתיחה ומשיכת הגליל הראשון', level: 'מתחילים', lessons: 24, hours: '6 שעות', price: '₪329', students: 1284, status: 'published', updated: '28 בנוב׳', revenue: '₪152,140', art: 'video', progress: 62 },
    { slug: 'glazes', title: 'זיגוגים מאפס', subtitle: 'לערבב, לבדוק ולשרוף צבעים משלך', level: 'מתקדמים', lessons: 18, hours: '4.5 שעות', price: '₪439', students: 532, status: 'published', updated: '25 בנוב׳', revenue: '₪83,550', art: 'branding', progress: 18 },
    { slug: 'hand', title: 'עבודה ידנית בבית', subtitle: 'צביטה, סלילים ולוחות בלי אובניים', level: 'מתחילים', lessons: 16, hours: '3.5 שעות', price: 'חינם', students: 2051, status: 'published', updated: '12 בנוב׳', revenue: '—', art: 'book' },
    { slug: 'studio', title: 'סטודיו ביתי', subtitle: 'מקום, כלים ותנור בתקציב קטן', level: 'כל הרמות', lessons: 9, hours: '2 שעות', price: '₪179', students: 0, status: 'draft', updated: 'היום', revenue: '₪0', art: 'launch' },
    { slug: 'sell', title: 'למכור את העבודות', subtitle: 'צילום, תמחור והשוק הראשון', level: 'מתקדמים', lessons: 12, hours: '3 שעות', price: '₪249', students: 0, status: 'scheduled', updated: 'אתמול', revenue: '₪0', art: 'certificate' },
  ],
  course: {
    crumbs: ['קורסים', 'יסודות העבודה באובניים'],
    title: 'יסודות העבודה באובניים',
    subtitle: 'מרכזים את החימר, פותחים אותו ומושכים את הגליל הראשון, ואז מגלפים ומסיימים שלושה כלים שישמשו אותך כל יום.',
    meta: ['מתחילים', '24 שיעורים', '6 שעות', 'כתוביות בעברית ובאנגלית'],
    learnTitle: 'מה לומדים',
    learn: ['ללוש ולמרכז חימר בלי להיאבק בו', 'לפתוח, למשוך ולעצב דפנות בעובי אחיד', 'לגלף טבעת בסיס ולסיים שפה', 'להכין ספל, קערה וצלחת שמחזיקים מעמד'],
    contentTitle: 'תוכן הקורס',
    contentMeta: '4 פרקים · 24 שיעורים · 6 שעות',
    sections: [
      {
        id: 's1',
        title: 'לפני האובניים',
        lessons: [
          { id: 'l1', title: 'ברוכים הבאים ומה צריך', minutes: 6, free: true, kind: 'video', done: true },
          { id: 'l2', title: 'לישה: הכנת החימר', minutes: 11, free: true, kind: 'video', done: true },
          { id: 'l3', title: 'הכנת האובניים', minutes: 8, kind: 'video', done: true },
        ],
      },
      {
        id: 's2',
        title: 'מירכוז ופתיחה',
        lessons: [
          { id: 'l4', title: 'מירכוז, שלב אחר שלב', minutes: 14, kind: 'video', done: true },
          { id: 'l5', title: 'פתיחת החימר', minutes: 9, kind: 'video' },
          { id: 'l6', title: 'בוחן קצר: מירכוז', minutes: 5, kind: 'quiz' },
        ],
      },
      {
        id: 's3',
        title: 'משיכת דפנות',
        lessons: [
          { id: 'l7', title: 'המשיכה הראשונה', minutes: 12, kind: 'video' },
          { id: 'l8', title: 'דפנות אחידות וטעויות נפוצות', minutes: 10, kind: 'video' },
          { id: 'l9', title: 'עיצוב גליל', minutes: 13, kind: 'video' },
        ],
      },
      {
        id: 's4',
        title: 'גילוף וגימור',
        lessons: [
          { id: 'l10', title: 'כשהחימר במצב עור', minutes: 7, kind: 'text' },
          { id: 'l11', title: 'גילוף טבעת בסיס', minutes: 15, kind: 'video' },
        ],
      },
    ],
    price: '₪329',
    oldPrice: '₪479',
    buy: 'לקניית הקורס',
    preview: 'לצפייה בשיעור חינם',
    includesTitle: 'מה כלול בקורס',
    includes: ['6 שעות וידאו', 'בוחן אחרי כל פרק', 'תעודה בסיום', 'גישה לתמיד'],
    guarantee: 'החזר כספי תוך 14 יום',
    trailer: 'טריילר הקורס',
    free: 'חינם',
    instructorTitle: 'המורה שלך',
    lessonsWord: 'שיעורים',
  },
  lesson: {
    back: 'יסודות העבודה באובניים',
    progress: '4 מתוך 11 שיעורים הושלמו',
    title: 'פתיחת החימר',
    complete: 'סיימתי, לשיעור הבא',
    previous: 'לשיעור הקודם',
    next: 'לשיעור הבא',
    curriculum: 'תוכן הקורס',
    attachments: 'קבצים לשיעור',
    files: [
      { name: 'opening-checklist.pdf', size: '240 KB' },
      { name: 'wall-thickness-guide.pdf', size: '1.2 MB' },
    ],
    body: `<p>אחרי שהחימר ממורכז, עכשיו <strong>פותחים</strong> אותו: לוחצים גומה באמצע, ואז מרחיבים את הרצפה לגודל הכלי. לאט: רצפה דקה מדי נסדקת בשריפה.</p>
<h2>מוצאים את המרכז</h2>
<p>המרפקים על הברכיים והידיים מחוברות. לוחצים למטה עם האגודלים, מעט לצד המרכז המדויק, כך שהחימר נע מתחתם ולא נגדם.</p>
<ol><li>מרטיבים את הידיים ואת החימר.</li><li>לוחצים למטה עד שנשאר כסנטימטר חימר מתחת לאגודלים.</li><li>מושכים את הרצפה לכיוונך כדי להרחיב אותה, באותו עומק.</li></ol>
<blockquote>מודדים את עובי הרצפה עם מחט לפני שמרחיבים. בקרוב תרגישו אותו בלי למדוד.</blockquote>
<h2>טעויות נפוצות</h2>
<ul><li>פתיחה מהירה מדי: החימר יוצא שוב מהמרכז.</li><li>מים שנשארים בגומה: הרצפה מתרככת ונסדקת.</li></ul>
<p>בשיעור הבא: המשיכה הראשונה. כדאי להכין ספוג על מקל.</p>`,
  },
  admin: {
    nav: { dashboard: 'בית', courses: 'קורסים', students: 'תלמידים', sales: 'מכירות', coupons: 'קופונים', emails: 'מיילים', settings: 'הגדרות', site: 'לאתר', school: 'בית הספר', grow: 'צמיחה' },
    coursesTitle: 'קורסים',
    coursesMeta: '5 קורסים · 3,867 תלמידים',
    newCourse: 'קורס חדש',
    stats: [
      { label: 'תלמידים', detail: 'החודש', value: '312', trend: '+18%', art: 'cap' },
      { label: 'מכירות', detail: 'החודש', value: '₪36,520', trend: '+6%', art: 'payments' },
      { label: 'סיימו קורס', detail: 'החודש', value: '47', trend: '0%', art: 'certificate' },
    ],
    tabs: { all: 'הכל', published: 'פורסמו', drafts: 'טיוטות' },
    search: 'חיפוש קורסים',
    columns: { course: 'קורס', status: 'מצב', students: 'תלמידים', price: 'מחיר', updated: 'עודכן', actions: 'פעולות' },
    status: { published: 'פורסם', draft: 'טיוטה', scheduled: 'מתוזמן' },
    rowMenu: { edit: 'עריכה', preview: 'תצוגה מקדימה', duplicate: 'שכפול', delete: 'מחיקה' },
    newDialog: { title: 'קורס חדש', text: 'אפשר לשנות הכל אחר כך.', name: 'שם הקורס', namePlaceholder: 'יסודות העבודה באובניים', create: 'יצירת הקורס' },
    edit: {
      crumbs: ['קורסים', 'יסודות העבודה באובניים'],
      title: 'יסודות העבודה באובניים',
      saved: 'נשמר',
      save: 'שמירה',
      preview: 'תצוגה מקדימה',
      basics: 'פרטים',
      basicsText: 'מה שהתלמידים רואים קודם בקטלוג.',
      name: 'שם הקורס',
      subtitle: 'שורה אחת מתחת לשם',
      description: 'תיאור',
      descriptionValue: 'מרכזים את החימר, פותחים אותו ומושכים את הגליל הראשון, ואז מגלפים ומסיימים שלושה כלים שישמשו אותך כל יום.',
      level: 'רמה',
      levels: ['מתחילים', 'מתקדמים', 'מומחים', 'כל הרמות'],
      pricing: 'מחיר',
      pricingText: 'התשלומים נכנסים ישירות לחשבון ה־Stripe שלך.',
      free: 'חינם',
      freeText: 'כל מי שנרשם יכול ללמוד.',
      paid: 'בתשלום',
      paidText: 'תשלום אחד, גישה לתמיד.',
      price: 'מחיר בשקלים',
      priceError: 'צריך מחיר של ₪1 לפחות',
      cover: 'תמונת שער',
      coverText: 'מופיעה בכרטיס הקורס ובראש דף הקורס.',
      coverTypes: 'PNG או JPG',
      visibility: 'מי רואה',
      visibilityText: 'מי יכול למצוא ולפתוח את הקורס.',
      listed: 'להציג בקטלוג',
      listedText: 'כבוי: רק מי שיש לו קישור יכול לפתוח.',
      certificate: 'תעודה בסיום',
      certificateText: 'התלמידים מורידים אותה אחרי השיעור האחרון.',
      previewTitle: 'בקטלוג',
      danger: 'מחיקת הקורס',
      deleteCourse: 'מחיקת הקורס',
    },
  },
};

export const content: Record<Locale, SchoolContent> = { en, he };
