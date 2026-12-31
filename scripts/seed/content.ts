/**
 * Seed content from spec Appendix A: drafts to confirm, English plus draft Hindi.
 * {{LIKE_THIS}} values are placeholders only Tanishq can provide (spec §21); nothing here is a
 * real company detail, price or URL. Product accent colors are placeholders too.
 */
import type { CollectionSlug, RequiredDataFromCollectionSlug } from 'payload'

/** Hindi values for localized leaf fields; arrays are matched to the English rows by index. */
export type HiPatch = { [key: string]: string | HiPatch | HiPatch[] | undefined }
/** Seeded as drafts, so fields required only on publish (e.g. a legal page's effective date) may be empty. */
export type DraftSeedDoc<S extends CollectionSlug> = {
  en: Partial<RequiredDataFromCollectionSlug<S>>
  hi: HiPatch
}
export type SeedDoc<S extends CollectionSlug> = {
  en: RequiredDataFromCollectionSlug<S>
  hi: HiPatch
}

const draftHi = { hiStatus: 'draft' } as const

// ─── Rich text ───────────────────────────────────────────────────────────────

// Lexical nodes as the admin's editor stores them, for the few lines of rich text in a product's
// page (the legal pages have Markdown files instead).
type RichTextNode = { [key: string]: unknown; type: string; version: number }
const textNode = (text: string): RichTextNode => ({
  type: 'text',
  version: 1,
  text,
  format: 0,
  style: '',
  mode: 'normal',
  detail: 0,
})
const element = (type: string, children: RichTextNode[], rest: Record<string, unknown> = {}) => ({
  type,
  version: 1,
  format: '' as const,
  indent: 0,
  direction: null,
  ...rest,
  children,
})
const link = (label: string, url: string) =>
  element('link', [textNode(label)], {
    version: 3,
    fields: { linkType: 'custom', newTab: false, url },
  })
const heading = (text: string) => element('heading', [textNode(text)], { tag: 'h2' })
const paragraph = (...parts: (string | RichTextNode)[]) =>
  element(
    'paragraph',
    parts.map((part) => (typeof part === 'string' ? textNode(part) : part)),
    { textFormat: 0, textStyle: '' },
  )
const richText = (...children: RichTextNode[]) => ({ root: element('root', children) })

/**
 * The Hindi words of a rich text, matched to the English nodes by position like any other row:
 * one list per heading or paragraph, where a string is a piece of text and [label] a link's label.
 */
const richTextHi = (...blocks: (string | [string])[][]): HiPatch => ({
  root: {
    children: blocks.map((parts) => ({
      children: parts.map((part) =>
        typeof part === 'string' ? { text: part } : { children: [{ text: part[0] }] },
      ),
    })),
  },
})

// ─── Products ────────────────────────────────────────────────────────────────

// Product copy checked against each product's own code, site and releases on 2026-10-16
// (MenuMesh: its repo and menumesh.in; Baby: nanu1605/baby v6.0.1; Clokrix, then called VYRO:
// nanu1605/vyro and vyro-releases v0.3.0). Clokrix was rechecked on 2026-11-27 (version 2.5.5)
// and on 2026-12-23 (version 3.6) against its own site (clokrix.jainavinfotech.in), its
// repository's documents and the Clokrix team's update for this website. MenuMesh was rechecked
// on 2026-12-14 (see its entry). MenuMesh's Hindi follows MenuMesh's own approved words and
// spelling (ग्राहक, डिश, हिन्दी).
export const products: SeedDoc<'products'>[] = [
  {
    en: {
      name: 'MenuMesh',
      slug: 'menumesh',
      tagline: 'QR table ordering for restaurants.',
      summary:
        'Guests scan the QR code on their table and order from their own phone, in English or Hindi. Waiters and the kitchen follow every dish until it’s served, and the bill, with your GST and charges, is ready in one tap. Guests pay you directly, and MenuMesh takes no commission.',
      type: 'saas',
      category: 'restaurants',
      platforms: ['web'],
      // menumesh.in is open: signup and a 14-day trial of the Growth plan. Copy checked against
      // menumesh.in and MenuMesh's own code, and approved by MenuMesh on 2026-12-14. Its prices
      // stay on menumesh.in: the page links to them.
      status: 'live',
      hostingMode: 'external',
      externalUrl: 'https://menumesh.in',
      accentColor: '#FF6606', // MenuMesh's brand orange
      primaryButton: { type: 'visit' },
      // MenuMesh's own demo opens in the browser; "Book a demo" would promise a call.
      secondaryButton: {
        type: 'demo',
        labelOverride: 'Open the demo',
        url: 'https://menumesh.in/demo',
      },
      secondaryLinks: [
        { kind: 'other', label: 'Start free trial', url: 'https://menumesh.in/signup' },
        { kind: 'other', label: 'Pricing', url: 'https://menumesh.in/pricing' },
      ],
      featured: true,
      sortOrder: 1,
      ...draftHi,
      layout: [
        {
          blockType: 'productHero',
          eyebrow: 'MenuMesh by Jainav',
          heading: 'QR table ordering for restaurants.',
          subheading:
            'Guests order from their own phone. Waiters and the kitchen see every dish live, and the bill is ready in one tap.',
          animation: 'menumesh',
        },
        {
          blockType: 'howItWorks',
          heading: 'How it works',
          steps: [
            {
              title: 'Scan',
              text: 'Each table has its own QR code. Guests scan it and your menu opens for that table. No app, no login.',
            },
            {
              title: 'Order',
              text: 'Guests pick dishes, sizes and add-ons, add a note for the kitchen and place the order. Friends at the table can order from their own phones.',
            },
            {
              title: 'Cook and serve',
              text: 'Waiters see the order straight away, and the kitchen gets it once a waiter takes the table. Guests see each dish move from placed to served.',
            },
            {
              title: 'Bill and pay',
              text: 'One tap makes the bill with every dish, your taxes and any other charges. Print it, take payment the way you already do, and the table is free for the next guests.',
            },
          ],
        },
        {
          blockType: 'featureGrid',
          heading: 'Everything a busy floor needs',
          items: [
            {
              icon: 'qr-code',
              title: 'Table QR ordering',
              text: 'No app to install and no login for your guests. The menu has categories, search and a veg-only switch.',
            },
            {
              icon: 'languages',
              title: 'Menu in English and Hindi',
              text: 'Guests switch in one tap. Dish names are written in Hindi for you, and you can change any of them.',
            },
            {
              icon: 'user-round-check',
              title: 'Approve the first order',
              text: 'Stop prank orders by approving a table’s first order. Waiters can also add or remove dishes, move guests to another table and mark a dish out of stock.',
            },
            {
              icon: 'layout-grid',
              title: 'Live board for waiters',
              text: 'Every table at a glance on any phone or tablet, coloured by dish status. A badge shows when a guest calls a waiter or asks for the bill.',
            },
            {
              icon: 'chef-hat',
              title: 'Kitchen view',
              text: 'Tickets in columns for new, preparing and ready. Start or finish a whole ticket, or one dish at a time. On the Growth and Pro plans.',
            },
            {
              icon: 'receipt-text',
              title: 'Bills in one tap',
              text: 'GST and service charge added the same way on every bill, printed on 80 mm or 58 mm receipt printers. Growth and Pro add discounts, split payments and your UPI QR on the bill.',
            },
            {
              icon: 'image-up',
              title: 'Menu from a photo',
              text: 'Photograph your printed menu, or upload a PDF or CSV. Check the dishes, then add them in one go.',
            },
            {
              icon: 'wifi-off',
              title: 'Ready for a Wi-Fi drop',
              text: 'Dish updates on the staff board are kept on the device and sent when the connection is back.',
            },
            {
              icon: 'chart-column',
              title: 'Sales and reports',
              text: 'Today’s sales and a daily report on every plan. Reports by dish and waiter, busy hours and CSV export on Growth and Pro.',
            },
          ],
        },
        {
          blockType: 'ctaBand',
          heading: 'Bring QR ordering to your restaurant',
          text: 'Try MenuMesh free for 14 days on the Growth plan. No commission on your sales.',
          useProductButtons: true,
        },
      ],
    },
    hi: {
      tagline: 'रेस्टोरेंट के लिए QR टेबल ऑर्डरिंग।',
      summary:
        'ग्राहक अपनी टेबल का QR कोड स्कैन करके अपने फ़ोन से ऑर्डर करते हैं, अंग्रेज़ी या हिन्दी में। वेटर और किचन हर डिश को परोसे जाने तक देखते रहते हैं, और आपके GST और शुल्कों के साथ बिल एक टैप में तैयार हो जाता है। ग्राहक सीधे आपको भुगतान करते हैं, और MenuMesh कोई कमीशन नहीं लेता।',
      // MenuMesh's Hindi pages; the Visit button's /go/menumesh?lang=hi follows externalUrl.
      externalUrl: 'https://menumesh.in/hi',
      secondaryButton: { labelOverride: 'डेमो खोलें', url: 'https://menumesh.in/hi/demo' },
      secondaryLinks: [
        { label: 'फ़्री ट्रायल शुरू करें', url: 'https://menumesh.in/hi/signup' },
        { label: 'कीमतें', url: 'https://menumesh.in/hi/pricing' },
      ],
      layout: [
        {
          eyebrow: 'MenuMesh, Jainav की ओर से',
          heading: 'रेस्टोरेंट के लिए QR टेबल ऑर्डरिंग।',
          subheading:
            'ग्राहक अपने फ़ोन से ऑर्डर करते हैं। वेटर और किचन हर डिश लाइव देखते हैं, और बिल एक टैप में तैयार हो जाता है।',
        },
        {
          heading: 'यह कैसे काम करता है',
          steps: [
            {
              title: 'स्कैन',
              text: 'हर टेबल का अपना QR कोड होता है। ग्राहक उसे स्कैन करते हैं और आपका मेन्यू उसी टेबल के लिए खुल जाता है। न कोई ऐप, न लॉग इन।',
            },
            {
              title: 'ऑर्डर',
              text: 'ग्राहक डिश, साइज़ और ऐड-ऑन चुनते हैं, किचन के लिए नोट लिखते हैं और ऑर्डर कर देते हैं। टेबल पर बैठे दोस्त अपने-अपने फ़ोन से ऑर्डर कर सकते हैं।',
            },
            {
              title: 'बनाना और परोसना',
              text: 'वेटर को ऑर्डर तुरंत दिखता है, और जैसे ही कोई वेटर टेबल सँभालता है, ऑर्डर किचन पहुँच जाता है। ग्राहक हर डिश को “ऑर्डर हुआ” से “परोसा गया” तक बढ़ते देखते हैं।',
            },
            {
              title: 'बिल और भुगतान',
              text: 'एक टैप में बिल बन जाता है, जिसमें हर डिश, आपके टैक्स और लागू होने पर दूसरे शुल्क शामिल होते हैं। उसे प्रिंट करें, भुगतान वैसे ही लें जैसे अभी लेते हैं, और टेबल अगले ग्राहकों के लिए ख़ाली हो जाती है।',
            },
          ],
        },
        {
          heading: 'व्यस्त रेस्टोरेंट की हर ज़रूरत',
          items: [
            {
              title: 'टेबल QR ऑर्डरिंग',
              text: 'ग्राहकों को न कोई ऐप इंस्टॉल करना है, न लॉग इन। मेन्यू में श्रेणियाँ, “सिर्फ़ वेज” का स्विच और खोज है।',
            },
            {
              title: 'अंग्रेज़ी और हिन्दी में मेन्यू',
              text: 'ग्राहक एक टैप में भाषा बदलते हैं। डिश के नाम आपके लिए हिन्दी में लिखे जाते हैं, और आप इनमें से कोई भी नाम बदल सकते हैं।',
            },
            {
              title: 'पहले ऑर्डर की मंज़ूरी',
              text: 'फ़र्ज़ी ऑर्डर रोकने के लिए टेबल का पहला ऑर्डर मंज़ूर करें। वेटर डिश जोड़ या हटा सकते हैं, ग्राहकों को दूसरी टेबल पर ले जा सकते हैं, और कोई डिश ख़त्म हो जाए, तो वहीं से उसे बंद कर सकते हैं।',
            },
            {
              title: 'वेटरों का लाइव बोर्ड',
              text: 'किसी भी फ़ोन या टैबलेट पर हर टेबल एक नज़र में, डिश के स्टेटस के हिसाब से रंगों में। ग्राहक वेटर बुलाएँ या बिल माँगें, तो एक बैज दिखता है।',
            },
            {
              title: 'किचन स्क्रीन',
              text: 'नए, बन रहे और तैयार के कॉलम में टिकट। पूरा टिकट या एक-एक डिश शुरू करें या पूरी करें। Growth और Pro प्लान में।',
            },
            {
              title: 'एक टैप में बिल',
              text: 'हर बिल पर GST और सर्विस चार्ज एक ही तरह से जुड़ते हैं, और बिल 80 mm या 58 mm रसीद प्रिंटर पर प्रिंट होता है। Growth और Pro प्लान में डिस्काउंट, बँटा हुआ भुगतान और बिल पर आपका UPI QR कोड भी।',
            },
            {
              title: 'फ़ोटो से मेन्यू',
              text: 'अपने छपे हुए मेन्यू की फ़ोटो लें, या PDF या CSV अपलोड करें। डिश जाँचें, फिर सब एक साथ जोड़ दें।',
            },
            {
              title: 'Wi-Fi जाए तो भी चिंता नहीं',
              text: 'स्टाफ़ बोर्ड पर डिश के अपडेट डिवाइस पर सेव रहते हैं, और कनेक्शन लौटते ही भेज दिए जाते हैं।',
            },
            {
              title: 'बिक्री और रिपोर्ट',
              text: 'आज की बिक्री और रोज़ की रिपोर्ट हर प्लान में। डिश और वेटर के हिसाब से रिपोर्ट, भीड़ के घंटे और CSV एक्सपोर्ट Growth और Pro प्लान में।',
            },
          ],
        },
        {
          heading: 'अपने रेस्टोरेंट में QR ऑर्डरिंग लाएँ',
          text: 'MenuMesh को Growth प्लान पर 14 दिन मुफ़्त आज़माएँ। आपकी बिक्री पर कोई कमीशन नहीं।',
        },
      ],
    },
  },
  {
    en: {
      name: 'Baby',
      slug: 'baby',
      tagline: 'Your personal voice assistant for Windows.',
      summary:
        'Talk to your PC in English, Hindi or Hinglish. Baby opens and closes apps, finds files, browses the web and runs longer jobs in the background, and it asks before it changes anything. Listening for the wake phrase and speech recognition run on your PC, and your chats and memory are saved there.',
      type: 'desktop',
      category: 'assistants',
      platforms: ['windows'],
      status: 'beta',
      hostingMode: 'external',
      externalUrl: null, // {{BABY_URL}}
      accentColor: '#6EA8FE', // Baby's app accent
      // Until a beta build is published here the button resolves to "Join the waitlist" (spec §8.5).
      primaryButton: { type: 'download', channel: 'beta' },
      featured: true,
      sortOrder: 3,
      ...draftHi,
      layout: [
        {
          blockType: 'productHero',
          eyebrow: 'Baby by Jainav',
          heading: 'Your personal voice assistant for Windows.',
          subheading: 'Talk to your PC in English, Hindi or Hinglish.',
          animation: 'baby',
        },
        {
          blockType: 'privacy',
          heading: 'What stays on your PC',
          local: [
            { text: 'Listening for the wake phrase' },
            { text: 'Turning your speech into text' },
            { text: 'Baby’s spoken replies' },
            { text: 'Your chats, memory and settings' },
            { text: 'Your API keys, sent only to their own provider' },
            { text: 'Files Baby reads and command results (Full install)' },
          ],
          cloud: [
            {
              text: 'Your messages, recent chat and relevant memories, to the AI provider you set up',
            },
            {
              text: 'A screenshot, if you ask about your screen and the local model can’t answer (Google Gemini)',
            },
            { text: 'Web searches and the pages you ask Baby to open' },
          ],
          note: 'Cloud models answer most messages by default because they’re faster. A cloud-only install has no local model, so everything you type or say goes to your provider as text. Skip the key on a Full install and every answer comes from your GPU. Nothing is sent to Jainav: there’s no account and no telemetry.',
        },
        {
          blockType: 'featureGrid',
          heading: 'What Baby does',
          items: [
            {
              icon: 'mic',
              title: 'Hands-free voice',
              text: 'Speech recognition runs on your PC. Talk over Baby to interrupt it.',
            },
            { icon: 'app-window', title: 'Opens, closes and switches apps' },
            { icon: 'folder-search', title: 'Finds files on your PC' },
            {
              icon: 'globe',
              title: 'Browses the web',
              text: 'Reads pages for you, and asks once before it clicks or types on a site.',
            },
            {
              icon: 'list-checks',
              title: 'Works in the background',
              text: 'Hand off a longer job, keep talking, and hear back when it’s done.',
            },
            {
              icon: 'brain',
              title: 'Remembers what you tell it',
              text: 'Across restarts, stored on your PC. Say “forget that” to remove it.',
            },
            {
              icon: 'languages',
              title: 'English, Hindi and Hinglish',
              text: 'Replies in your language, with a separate Hindi voice.',
            },
            {
              icon: 'shield-check',
              title: 'Asks before it changes anything',
              text: 'Dangerous commands are refused, and every action is logged.',
            },
            {
              icon: 'wifi-off',
              title: 'Works offline',
              text: 'On a Full install, the local model takes over when the internet drops.',
            },
          ],
        },
        {
          blockType: 'howItWorks',
          heading: 'How it works',
          steps: [
            { title: 'Say the wake phrase', text: 'Or press Ctrl+Alt+B, or just type.' },
            { title: 'Ask in your own words', text: 'In English, Hindi or Hinglish.' },
            {
              title: 'Baby does the work',
              text: 'It uses your apps, files and the web, and asks before anything changes.',
            },
            {
              title: 'Hear the answer',
              text: 'Baby replies aloud, and the activity feed shows every step.',
            },
          ],
        },
        {
          blockType: 'requirements',
          heading: 'System requirements',
          rows: [
            { label: 'Windows', minimum: 'Windows 11, 64-bit' },
            {
              label: 'Graphics',
              minimum: 'Any (cloud-only install)',
              recommended: 'NVIDIA GPU with 8 GB VRAM (Full install)',
            },
            {
              label: 'Disk space',
              minimum: 'About 3 GB (cloud-only)',
              recommended: 'About 8 GB (Full)',
            },
            {
              label: 'Internet',
              minimum: 'Needed for the first run',
              recommended: 'Optional afterwards on a Full install',
            },
            {
              label: 'AI provider key',
              minimum: 'An OpenRouter key (cloud-only)',
              recommended: 'Optional on a Full install',
            },
            { label: 'Microphone', minimum: 'Optional; you can type instead' },
            { label: 'Admin rights', minimum: 'Not needed to install' },
          ],
        },
      ],
    },
    hi: {
      tagline: 'Windows के लिए आपका पर्सनल वॉइस असिस्टेंट।',
      summary:
        'अपने PC से अंग्रेज़ी, हिंदी या हिंग्लिश में बात करें। Baby ऐप खोलता-बंद करता है, फ़ाइलें ढूँढता है, वेब ब्राउज़ करता है और लंबे काम बैकग्राउंड में करता है, और कुछ भी बदलने से पहले आपसे पूछता है। वेक फ़्रेज़ सुनना और आपकी आवाज़ को टेक्स्ट में बदलना आपके PC पर होता है, और आपकी चैट और मेमोरी वहीं सेव रहती हैं।',
      layout: [
        {
          eyebrow: 'Baby, Jainav की ओर से',
          heading: 'Windows के लिए आपका पर्सनल वॉइस असिस्टेंट।',
          subheading: 'अपने PC से अंग्रेज़ी, हिंदी या हिंग्लिश में बात करें।',
        },
        {
          heading: 'आपके PC पर क्या रहता है',
          local: [
            { text: 'वेक फ़्रेज़ के लिए सुनना' },
            { text: 'आपकी आवाज़ को टेक्स्ट में बदलना' },
            { text: 'Baby के बोले गए जवाब' },
            { text: 'आपकी चैट, मेमोरी और सेटिंग्स' },
            { text: 'आपकी API keys, जो सिर्फ़ अपने प्रोवाइडर को भेजी जाती हैं' },
            { text: 'Baby जो फ़ाइलें पढ़ता है और कमांड के नतीजे (Full इंस्टॉल)' },
          ],
          cloud: [
            { text: 'आपके मैसेज, हाल की चैट और काम की मेमोरी, आपके चुने AI प्रोवाइडर तक' },
            {
              text: 'स्क्रीनशॉट, अगर आप स्क्रीन के बारे में पूछें और लोकल मॉडल जवाब न दे पाए (Google Gemini)',
            },
            { text: 'वेब सर्च और वे पेज जो आप Baby से खुलवाते हैं' },
          ],
          note: 'ज़्यादातर मैसेज का जवाब डिफ़ॉल्ट रूप से क्लाउड मॉडल देते हैं, क्योंकि वे तेज़ हैं। सिर्फ़-क्लाउड इंस्टॉल में लोकल मॉडल नहीं होता, इसलिए आप जो भी लिखते या बोलते हैं, वह टेक्स्ट बनकर आपके प्रोवाइडर तक जाता है। Full इंस्टॉल में key न डालें, तो हर जवाब आपके GPU से आता है। Jainav को कुछ नहीं भेजा जाता: न कोई अकाउंट है, न टेलीमेट्री।',
        },
        {
          heading: 'Baby क्या करता है',
          items: [
            {
              title: 'हैंड्स-फ़्री वॉइस',
              text: 'स्पीच रिकग्निशन आपके PC पर चलती है। बीच में बोलकर Baby को रोक सकते हैं।',
            },
            { title: 'ऐप खोलता, बंद करता और बदलता है' },
            { title: 'आपके PC पर फ़ाइलें ढूँढता है' },
            {
              title: 'वेब ब्राउज़ करता है',
              text: 'आपके लिए पेज पढ़ता है, और किसी साइट पर क्लिक या टाइप करने से पहले एक बार पूछता है।',
            },
            {
              title: 'बैकग्राउंड में काम करता है',
              text: 'लंबा काम सौंपिए, बात करते रहिए, पूरा होते ही Baby बता देगा।',
            },
            {
              title: 'आपकी बताई बातें याद रखता है',
              text: 'रीस्टार्ट के बाद भी, आपके PC पर सेव। हटाने के लिए “forget that” कहें।',
            },
            {
              title: 'अंग्रेज़ी, हिंदी और हिंग्लिश',
              text: 'आपकी भाषा में जवाब देता है, हिंदी के लिए अलग आवाज़ में।',
            },
            {
              title: 'कुछ भी बदलने से पहले पूछता है',
              text: 'ख़तरनाक कमांड रोक दी जाती हैं, और हर एक्शन का रिकॉर्ड रहता है।',
            },
            {
              title: 'ऑफ़लाइन भी चलता है',
              text: 'Full इंस्टॉल में इंटरनेट जाने पर लोकल मॉडल काम संभाल लेता है।',
            },
          ],
        },
        {
          heading: 'यह कैसे काम करता है',
          steps: [
            { title: 'वेक फ़्रेज़ बोलें', text: 'या Ctrl+Alt+B दबाएँ, या सीधे टाइप करें।' },
            { title: 'अपने शब्दों में पूछें', text: 'अंग्रेज़ी, हिंदी या हिंग्लिश में।' },
            {
              title: 'Baby काम करता है',
              text: 'आपके ऐप, फ़ाइलें और वेब इस्तेमाल करता है, और कुछ भी बदलने से पहले पूछता है।',
            },
            {
              title: 'जवाब सुनें',
              text: 'Baby बोलकर जवाब देता है, और एक्टिविटी फ़ीड में हर कदम दिखता है।',
            },
          ],
        },
        {
          heading: 'सिस्टम की ज़रूरतें',
          rows: [
            { label: 'Windows', minimum: 'Windows 11, 64-bit' },
            {
              label: 'ग्राफ़िक्स',
              minimum: 'कोई भी (सिर्फ़-क्लाउड इंस्टॉल)',
              recommended: '8 GB VRAM वाला NVIDIA GPU (Full इंस्टॉल)',
            },
            {
              label: 'डिस्क स्पेस',
              minimum: 'लगभग 3 GB (सिर्फ़-क्लाउड)',
              recommended: 'लगभग 8 GB (Full)',
            },
            {
              label: 'इंटरनेट',
              minimum: 'पहली बार चलाने के लिए ज़रूरी',
              recommended: 'Full इंस्टॉल में बाद में ज़रूरी नहीं',
            },
            {
              label: 'AI प्रोवाइडर की key',
              minimum: 'OpenRouter key (सिर्फ़-क्लाउड)',
              recommended: 'Full इंस्टॉल में ज़रूरी नहीं',
            },
            { label: 'माइक्रोफ़ोन', minimum: 'ज़रूरी नहीं; टाइप भी कर सकते हैं' },
            { label: 'एडमिन अधिकार', minimum: 'इंस्टॉल के लिए ज़रूरी नहीं' },
          ],
        },
      ],
    },
  },
  {
    // Checked against Beckon's phase 3 report of 2026-12-28 (docs/decisions.md, "Beckon, coming
    // soon"). The logo is uploaded in the admin: a local page can't show a product logo yet.
    en: {
      name: 'Beckon',
      slug: 'beckon',
      tagline: 'Talk to your PC, and it gets things done.',
      summary:
        'Beckon is a voice assistant for Windows, coming soon from Jainav Infotech. Ask in English, Hindi or Hinglish: it opens apps, finds files, writes documents, sets reminders and explains what’s on your screen. By default, it asks before it moves or deletes your files.',
      type: 'desktop',
      category: 'assistants',
      platforms: ['windows'],
      status: 'coming-soon',
      hostingMode: 'external',
      externalUrl: null,
      accentColor: '#2FE0A0', // Beckon's jade
      // Coming soon turns every button into "Join the waitlist" (spec §8.5).
      primaryButton: { type: 'download', channel: 'beta' },
      featured: false,
      sortOrder: 4,
      ...draftHi,
      layout: [
        {
          blockType: 'productHero',
          eyebrow: 'Beckon by Jainav',
          heading: 'Talk to your PC, and it gets things done.',
          subheading:
            'A voice assistant for Windows that understands English, Hindi and Hinglish. A phone app is planned too.',
          animation: 'none',
        },
        {
          blockType: 'featureGrid',
          heading: 'What Beckon can do',
          intro: 'All of this is built into our test version. Details may change before launch.',
          items: [
            {
              icon: 'app-window',
              title: 'Opens, closes and switches apps',
              text: 'Call them by their usual names, in English or Hindi.',
            },
            {
              icon: 'folder-search',
              title: 'Finds your files',
              text: 'Ask for “the PDFs from yesterday”. You choose which folders it may look in.',
            },
            {
              icon: 'file-pen-line',
              title: 'Writes files for you',
              text: 'Notes, Word, Excel and PDF files, and email drafts. You send the emails yourself.',
            },
            {
              icon: 'monitor',
              title: 'Explains what’s on your screen',
              text: 'It looks only when you ask, and we don’t save the picture.',
            },
            {
              icon: 'globe',
              title: 'Answers from the web',
              text: 'Weather, news, prices and scores, with the source shown.',
            },
            {
              icon: 'bell-ring',
              title: 'Sets reminders and timers',
              text: 'Once set, they show on your PC, even if the internet drops.',
            },
            {
              icon: 'sliders-horizontal',
              title: 'Controls sound, screen and power',
              text: 'Volume, music, lock, sleep and shut down, plus brightness and Bluetooth where your PC allows.',
            },
            {
              icon: 'languages',
              title: 'English, Hindi and Hinglish',
              text: 'Switch between them in the middle of a sentence.',
            },
            {
              icon: 'shield-check',
              title: 'Asks before risky steps',
              text: 'It asks before moving, deleting or shutting down, unless you turn that off. Moves and deletions can usually be undone for 30 days.',
            },
          ],
        },
        {
          blockType: 'howItWorks',
          heading: 'How it works',
          steps: [
            { title: 'Press the shortcut', text: 'Or type, if you’d rather not talk.' },
            { title: 'Say what you need', text: 'In English, Hindi or Hinglish.' },
            {
              title: 'Approve risky steps',
              text: 'A card shows what will happen, and you hold a button to allow it.',
            },
          ],
        },
        {
          blockType: 'featureGrid',
          heading: 'What you’ll need',
          items: [
            {
              icon: 'laptop',
              title: 'A Windows PC',
              text: 'Windows 11. Support for Windows 10 (22H2) is planned too. No admin rights needed.',
            },
            {
              icon: 'wifi',
              title: 'Internet',
              text: 'Your voice and requests are processed online, by our server, AI providers and search services.',
            },
            {
              icon: 'user-round',
              title: 'An account',
              text: 'Sign in with Google or your email. For people aged 18 or older.',
            },
          ],
        },
      ],
    },
    hi: {
      tagline: 'अपने PC से बात करें, काम हो जाएगा।',
      summary:
        'Beckon Windows के लिए वॉइस असिस्टेंट है, जो Jainav Infotech की ओर से जल्द आ रहा है। अंग्रेज़ी, हिंदी या हिंग्लिश में कहें: यह ऐप खोलता है, फ़ाइलें ढूँढता है, डॉक्यूमेंट बनाता है, रिमाइंडर लगाता है और समझाता है कि आपकी स्क्रीन पर क्या है। आपकी फ़ाइलें हटाने या दूसरी जगह ले जाने से पहले यह डिफ़ॉल्ट रूप से आपसे पूछता है।',
      layout: [
        {
          eyebrow: 'Beckon, Jainav की ओर से',
          heading: 'अपने PC से बात करें, काम हो जाएगा।',
          subheading:
            'Windows के लिए वॉइस असिस्टेंट, जो अंग्रेज़ी, हिंदी और हिंग्लिश समझता है। फ़ोन ऐप की भी योजना है।',
        },
        {
          heading: 'Beckon क्या कर सकता है',
          intro: 'यह सब हमारे टेस्ट वर्ज़न में मौजूद है। लॉन्च से पहले कुछ बातें बदल सकती हैं।',
          items: [
            {
              title: 'ऐप खोलता, बंद करता और बदलता है',
              text: 'ऐप को उनके आम नाम से बुलाएँ, अंग्रेज़ी या हिंदी में।',
            },
            {
              title: 'आपकी फ़ाइलें ढूँढता है',
              text: 'कहें “कल वाली PDF फ़ाइलें”। किन फ़ोल्डरों में देखना है, यह आप चुनते हैं।',
            },
            {
              title: 'आपके लिए फ़ाइलें बनाता है',
              text: 'नोट, Word, Excel और PDF फ़ाइलें, और ईमेल के ड्राफ़्ट। ईमेल आप ख़ुद भेजते हैं।',
            },
            {
              title: 'समझाता है कि आपकी स्क्रीन पर क्या है',
              text: 'सिर्फ़ आपके पूछने पर देखता है, और हम तस्वीर सेव नहीं करते।',
            },
            { title: 'वेब से जवाब देता है', text: 'मौसम, ख़बरें, कीमतें और स्कोर, स्रोत के साथ।' },
            {
              title: 'रिमाइंडर और टाइमर लगाता है',
              text: 'एक बार लगाने के बाद ये आपके PC पर दिखते हैं, इंटरनेट चला जाए तब भी।',
            },
            {
              title: 'आवाज़, स्क्रीन और पावर संभालता है',
              text: 'वॉल्यूम, म्यूज़िक, लॉक, स्लीप और शट डाउन। जहाँ PC में सुविधा हो, वहाँ ब्राइटनेस और Bluetooth भी।',
            },
            { title: 'अंग्रेज़ी, हिंदी और हिंग्लिश', text: 'वाक्य के बीच में भी भाषा बदल सकते हैं।' },
            {
              title: 'जोखिम वाले काम से पहले पूछता है',
              text: 'फ़ाइल हटाने, दूसरी जगह ले जाने या PC बंद करने से पहले पूछता है, जब तक आप पूछने का विकल्प बंद न कर दें। हटाई या ले जाई गई फ़ाइलें आम तौर पर 30 दिन तक वापस ला सकते हैं।',
            },
          ],
        },
        {
          heading: 'यह कैसे काम करता है',
          steps: [
            { title: 'शॉर्टकट दबाएँ', text: 'या बोलना न चाहें तो टाइप करें।' },
            { title: 'अपना काम बताएँ', text: 'अंग्रेज़ी, हिंदी या हिंग्लिश में।' },
            {
              title: 'जोखिम वाले काम को मंज़ूरी दें',
              text: 'एक कार्ड बताता है कि क्या होगा, और मंज़ूरी देने के लिए आप बटन दबाए रखते हैं।',
            },
          ],
        },
        {
          heading: 'आपको क्या चाहिए होगा',
          items: [
            {
              title: 'Windows PC',
              text: 'Windows 11। Windows 10 (22H2) के लिए भी सपोर्ट की योजना है। एडमिन अधिकार ज़रूरी नहीं।',
            },
            {
              title: 'इंटरनेट',
              text: 'आपकी आवाज़ और रिक्वेस्ट हमारे सर्वर, AI प्रोवाइडरों और सर्च सेवाओं के ज़रिए ऑनलाइन प्रोसेस होती हैं।',
            },
            {
              title: 'अकाउंट',
              text: 'Google या अपने ईमेल से साइन इन करें। 18 साल या उससे ज़्यादा उम्र के लोगों के लिए।',
            },
          ],
        },
      ],
    },
  },
  {
    en: {
      name: 'Clokrix',
      slug: 'clokrix',
      tagline: 'Know your machine.',
      summary:
        'A light hardware monitor for Windows and Mac: CPU and GPU speedometers, live sensors, history, health checks, insights and alerts. On Windows it tunes your games too. No other monitoring app needed.',
      type: 'desktop',
      category: 'pc-tools',
      platforms: ['windows', 'macos'],
      status: 'live',
      // Clokrix is sold, downloaded and updated on its own site, not here (Tanishq, 2026-11-27).
      hostingMode: 'external',
      externalUrl: 'https://clokrix.jainavinfotech.in',
      accentColor: '#4CC9F0', // Clokrix's app accent
      primaryButton: { type: 'visit' },
      secondaryLinks: [
        // This page sells the Windows key; the Mac's has a page of its own, linked below.
        {
          kind: 'other',
          label: 'Buy Pro for Windows',
          url: 'https://clokrix.jainavinfotech.in/buy',
        },
        // Always the newest build, the one the app updates from.
        {
          kind: 'other',
          label: 'Download for Windows',
          url: 'https://clokrix.jainavinfotech.in/download',
        },
        // The page, not the disk image: it says how to open Clokrix the first time, and sells the
        // Mac's key.
        { kind: 'other', label: 'Clokrix for Mac', url: 'https://clokrix.jainavinfotech.in/mac' },
      ],
      featured: true,
      sortOrder: 2,
      ...draftHi,
      layout: [
        {
          blockType: 'productHero',
          eyebrow: 'Clokrix by Jainav',
          heading: 'Know your machine.',
          subheading:
            'Live temperatures, clocks and fan speeds, with history, health and insights, in one light app for Windows and Mac. On Windows it also measures frame rates, tunes your games and saves clips of them.',
          animation: 'vyro',
        },
        // The seed uploads the pictures (clokrixScreenshots, below) and puts them in here.
        { blockType: 'screenshots', heading: 'Inside Clokrix on Windows', images: [] },
        // Free is the Dashboard and Settings, everything else is Pro, and only some of Pro works
        // on a Mac, so the grids say which is which.
        {
          blockType: 'featureGrid',
          heading: 'Free: your computer at a glance',
          intro: 'The Dashboard and Settings are free, on Windows and on Mac.',
          items: [
            {
              icon: 'gauge',
              title: 'Live dashboard',
              text: 'Animated CPU and GPU speedometers and live readings, in layouts you edit.',
            },
            {
              icon: 'thermometer',
              title: 'Temperatures',
              text: 'On Windows: GPU and drives. CPU on AMD Ryzen and Intel Core. DDR5 memory on Ryzen 7000 and later, and DDR4 modules that have a sensor on AM4 and Intel 12th to 14th gen. The motherboard on boards with Nuvoton or ITE chips.',
            },
            {
              icon: 'fan',
              title: 'Fan and pump speeds',
              text: 'On Windows: GPU fans, plus motherboard fans and pumps on boards with Nuvoton chips (many MSI, most ASUS, many ASRock) or ITE chips (Gigabyte).',
            },
            {
              icon: 'zap',
              title: 'Voltages and clocks',
              text: 'Voltages on Windows, clocks on Windows and Mac.',
            },
            {
              icon: 'laptop',
              title: 'On a Mac',
              text: 'The chip’s load, clocks, temperatures and power, fan speeds where it has fans, memory, storage and network, as macOS gives them.',
            },
            {
              icon: 'palette',
              title: 'A window of glass',
              text: 'Choose how much of what’s behind the window shows, Frosted or Clear, and any accent colour.',
            },
            {
              icon: 'scan-search',
              title: 'Reads sensors directly',
              text: 'No other hardware monitoring app needed.',
            },
            {
              icon: 'feather',
              title: 'Light on your computer',
              text: 'It animates only while readings change, and shows its own CPU and memory use on the Dashboard. On Windows, it pauses its window when closed to the tray.',
            },
          ],
        },
        {
          blockType: 'featureGrid',
          heading: 'Pro: on Windows and Mac',
          intro:
            'Every PC and Mac gets Pro free for 7 days from Clokrix’s first start, with no card needed.',
          items: [
            {
              icon: 'heart-pulse',
              title: 'Health checks and alerts',
              text: 'What needs a look, in plain words. Set a limit for any sensor and get a notification when a reading crosses it. On Windows, also why the PC restarted.',
            },
            {
              icon: 'lightbulb',
              title: 'Insights and a Performance Score',
              text: 'What is unusual and why, and a score from the past week with what each fix would add to it.',
            },
            {
              icon: 'chart-line',
              title: '7 days of history',
              text: 'Charts from the last 5 minutes to the last 7 days. On Windows, the Clokrix Sensor Service records them even while the app is closed. Free keeps recording too, so your history is there when you get Pro.',
            },
            {
              icon: 'calendar-check',
              title: 'Weekly report',
              text: 'On Monday mornings: your score then and now, the hottest moment and what’s worth a look.',
            },
            {
              icon: 'settings-2',
              title: 'Windows and macOS settings',
              text: 'Change power and sleep, displays, startup apps, sound, Wi-Fi and DNS from Clokrix. Every change is listed with what it was before, and an Undo.',
            },
            {
              icon: 'cpu',
              title: 'Every part of your computer',
              text: 'Processes, storage, network, displays and devices, and what a laptop’s battery still holds of its first capacity. On Windows, also your PC in 3-D with its temperatures.',
            },
            {
              icon: 'timer',
              title: 'Benchmark',
              text: 'Measures your computer against itself: processor, graphics, memory and storage.',
            },
            {
              icon: 'app-window',
              title: 'Desktop widgets',
              text: 'Live readings on your desktop.',
            },
            {
              icon: 'smartphone',
              title: 'Phone app',
              text: 'Readings, alerts and controls on your phone, at home or away.',
            },
          ],
        },
        {
          blockType: 'featureGrid',
          heading: 'Pro on Windows: made for gaming',
          items: [
            {
              icon: 'gamepad-2',
              title: 'Frame rate and overlay',
              text: 'FPS, 1% lows and frame time, measured with Intel’s PresentMon. The overlay shows over borderless and windowed games, not exclusive fullscreen, and nothing is injected into the game.',
            },
            {
              icon: 'wand-sparkles',
              title: 'Game tuning',
              text: 'Set the FPS you want. When a game runs under it, Clokrix says what holds it back, suggests what to change and tunes the game at the press of a button. One Undo puts it all back.',
            },
            {
              icon: 'search-check',
              title: 'Hidden slowdown check',
              text: 'Finds what quietly costs every game speed: memory below its rated speed, a display below its fastest refresh rate, an old graphics driver and more. Each says how to put it right.',
            },
            {
              icon: 'library-big',
              title: 'Game library',
              text: 'Your Steam, Epic Games, GOG and Ubisoft Connect games in one place. Play starts one through its store. Tune and play gives it Windows’ fastest settings first.',
            },
            {
              icon: 'clapperboard',
              title: 'Game clips',
              text: 'Press Alt + F8 and the last moments of your game become a video, with its sound. It’s off until you turn it on, and clips stay on your PC.',
            },
            {
              icon: 'repeat',
              title: 'Automatic game profiles',
              text: 'Start a fullscreen or borderless game and Clokrix switches to its Gaming profile, or to the settings you saved for that game. Quit, and it switches back.',
            },
            {
              icon: 'rewind',
              title: 'Session replay',
              text: 'Replay your last 100 game sessions: frame rate, frame time, usage, temperatures and power on one timeline, with markers for drops, stutters and heat or power limits.',
            },
            {
              icon: 'steering-wheel',
              title: 'Your phone as a steering wheel',
              text: 'Hold it sideways and turn. Racing games see a controller, with the pedals under your thumbs.',
            },
            {
              icon: 'keyboard',
              title: 'Lights in your game’s colour',
              text: 'Your keyboard and case take the colour glowing most on the screen, through OpenRGB or MSI Center.',
            },
          ],
        },
        {
          blockType: 'featureGrid',
          heading: 'Pro on Windows: your whole PC',
          items: [
            {
              icon: 'brush-cleaning',
              title: 'Bloatware',
              text: 'How many unwanted apps and services are running, and the memory they use. Choose which to stop, turn off or remove. Your own programs and Windows’ security are never listed.',
            },
            {
              icon: 'monitor',
              title: 'Sensor screen',
              text: 'Live readings full screen on a second or in-case display: large dials, the time, and the frame rate while you play.',
            },
            {
              icon: 'sliders-horizontal',
              title: 'Fan control and GPU tuning',
              text: 'Your own fan curves, and GPU tuning on NVIDIA RTX 20 to 50, AMD Radeon RX 6000 to 9000 and Intel Arc cards, with safety limits. One click returns the fans to the BIOS settings and the GPU to stock. Fan and pump control on the MSI B650M GAMING PLUS WIFI for now, with more boards as each is checked. Changes are at your own risk: higher clocks can crash a game or the PC, and may affect the card’s warranty.',
            },
          ],
        },
        {
          blockType: 'requirements',
          heading: 'System requirements',
          rows: [
            {
              label: 'Windows',
              minimum: 'Windows 10 (21H2) or Windows 11, 64-bit (x64)',
              recommended: 'Windows 11 22H2 or later, for the see-through window',
            },
            { label: 'Mac', minimum: 'Apple silicon (M1 or later), macOS 14 Sonoma or later' },
            {
              label: 'CPU sensors on Windows',
              minimum: 'Any 64-bit CPU: usage and clocks',
              recommended: 'AMD Ryzen or Intel Core: also temperature, power and voltage',
            },
            {
              label: 'Motherboard sensors on Windows',
              minimum:
                'A board with a Nuvoton chip (many MSI, most ASUS, many ASRock) or an ITE chip (Gigabyte)',
              recommended: 'MSI B650M GAMING PLUS WIFI: also fan and pump control',
            },
            {
              label: 'Install',
              minimum: 'Windows: administrator rights. Mac: allow it once in System Settings',
            },
            {
              label: 'Internet',
              minimum: 'To turn Pro on. On a monthly plan, also at least once a month',
            },
            {
              label: 'Disk space',
              minimum: 'Up to 200 MB for history and game sessions, plus any game clips you save',
            },
          ],
        },
        {
          // As the Clokrix site and its team's update state them (2026-12-23); Pro is bought there.
          // No tier is highlighted: the badge would recommend Windows over a Mac, or the reverse.
          // No full-pricing link: the tiers have every price, and each key has a page of its own.
          blockType: 'pricing',
          heading: 'Free and Pro',
          source: 'manual',
          tiers: [
            {
              name: 'Free',
              price: '₹0',
              features: [
                { text: 'The Dashboard, with its layouts and editing, and Settings' },
                {
                  text: 'Pro free for 7 days on every PC and Mac from Clokrix’s first start, with no card needed. The app counts down the time left',
                },
              ],
            },
            {
              name: 'Pro for Windows',
              price: '₹199 a month',
              features: [
                { text: 'Charged automatically every month until you cancel' },
                { text: 'Or ₹10,000 once, for life. Both prices include all taxes' },
                {
                  text: 'Outside India: $5.99 a month, or $100 once, in US dollars, with no tax added',
                },
                { text: 'Everything in Free, plus every Pro feature above' },
                { text: 'One PC at a time: you can move it to another PC once every 30 days' },
                { text: 'Every update for as long as you have Pro' },
                {
                  text: 'Cancel a monthly plan at any time, in Clokrix or on its website: Pro stays on until the end of the month you’ve paid for, and the app counts down the time left',
                },
                {
                  text: 'Full refund for any reason if you ask within 3 days of buying, or 14 days if you live in the EU or the UK. On a monthly plan, this covers the first month’s payment only',
                },
              ],
            },
            {
              name: 'Pro for Mac',
              price: '₹299 a month',
              features: [
                { text: 'Charged automatically every month until you cancel' },
                { text: 'Or ₹15,000 once, for life. Both prices include all taxes' },
                {
                  text: 'Outside India: $8.99 a month, or $180 once, in US dollars, with no tax added',
                },
                {
                  text: 'Everything in Free, plus the features under “Pro: on Windows and Mac”. Those under “Pro on Windows” don’t work on a Mac',
                },
                {
                  text: 'One Mac at a time, with a licence key of its own: a Windows key doesn’t work on a Mac, nor a Mac key on a PC',
                },
                { text: 'The same updates, moves, cancelling and refunds as Pro for Windows' },
              ],
            },
          ],
        },
        {
          // The Clokrix team asked for links to these pages instead of copies of them.
          blockType: 'richText',
          content: richText(
            heading('Before you buy'),
            paragraph(
              'Clokrix Pro is sold by Jainav Infotech on Clokrix’s own website, where its own terms apply. Read the ',
              link('terms of sale', 'https://clokrix.jainavinfotech.in/terms'),
              ', the ',
              link('privacy page', 'https://clokrix.jainavinfotech.in/privacy'),
              ' and the ',
              link('refunds page', 'https://clokrix.jainavinfotech.in/refunds'),
              ', then buy ',
              link('Pro for Windows', 'https://clokrix.jainavinfotech.in/buy'),
              ' or ',
              link('Pro for Mac', 'https://clokrix.jainavinfotech.in/buy?p=mac'),
              '.',
            ),
          ),
        },
        {
          blockType: 'ctaBand',
          heading: 'Get Clokrix',
          text: 'Clokrix is free to download from its own website. The Windows installer isn’t code-signed yet, so SmartScreen may warn before it runs. Setup also installs the PawnIO driver (CPU, motherboard and memory sensors; it stays if Clokrix is removed) and Intel’s PresentMon (frame rates). On a Mac, Clokrix isn’t notarised by Apple, so macOS asks you to allow it once.',
          useProductButtons: true,
        },
      ],
    },
    hi: {
      tagline: 'अपनी मशीन को जानिए।',
      summary:
        'Windows और Mac के लिए एक हल्का हार्डवेयर मॉनिटर: CPU और GPU स्पीडोमीटर, लाइव सेंसर, हिस्ट्री, हेल्थ चेक, इनसाइट्स और अलर्ट। Windows पर यह आपके गेम भी ट्यून करता है। किसी दूसरे मॉनिटरिंग ऐप की ज़रूरत नहीं।',
      secondaryLinks: [
        { label: 'Windows के लिए Pro ख़रीदें' },
        { label: 'Windows के लिए डाउनलोड करें' },
        { label: 'Mac के लिए Clokrix' },
      ],
      layout: [
        {
          eyebrow: 'Clokrix, Jainav की ओर से',
          heading: 'अपनी मशीन को जानिए।',
          subheading:
            'लाइव तापमान, क्लॉक और फ़ैन स्पीड, साथ में हिस्ट्री, हेल्थ चेक और इनसाइट्स, Windows और Mac के लिए एक ही हल्के ऐप में। Windows पर यह फ़्रेम रेट भी मापता है, आपके गेम ट्यून करता है और उनकी क्लिप सेव करता है।',
        },
        { heading: 'Windows पर Clokrix, अंदर से' },
        {
          heading: 'फ़्री: आपका कंप्यूटर, एक नज़र में',
          intro: 'डैशबोर्ड और सेटिंग्स मुफ़्त हैं, Windows पर भी और Mac पर भी।',
          items: [
            {
              title: 'लाइव डैशबोर्ड',
              text: 'एनिमेटेड CPU और GPU स्पीडोमीटर और लाइव रीडिंग, ऐसे लेआउट में जिन्हें आप बदल सकते हैं।',
            },
            {
              title: 'तापमान',
              text: 'Windows पर: GPU और ड्राइव। AMD Ryzen और Intel Core पर CPU। Ryzen 7000 और उसके बाद के प्रोसेसर पर DDR5 मेमोरी, और AM4 व Intel की 12वीं से 14वीं पीढ़ी पर सेंसर वाले DDR4 मॉड्यूल। Nuvoton या ITE चिप वाले बोर्ड पर मदरबोर्ड।',
            },
            {
              title: 'फ़ैन और पंप की स्पीड',
              text: 'Windows पर: GPU फ़ैन, और Nuvoton चिप (कई MSI, ज़्यादातर ASUS, कई ASRock) या ITE चिप (Gigabyte) वाले बोर्ड पर मदरबोर्ड के फ़ैन और पंप भी।',
            },
            {
              title: 'वोल्टेज और क्लॉक',
              text: 'वोल्टेज Windows पर, क्लॉक Windows और Mac दोनों पर।',
            },
            {
              title: 'Mac पर',
              text: 'चिप का लोड, क्लॉक, तापमान और पावर, फ़ैन हों तो उनकी स्पीड, और मेमोरी, स्टोरेज व नेटवर्क, जैसा macOS बताता है।',
            },
            {
              title: 'काँच जैसी विंडो',
              text: 'चुनें कि विंडो के आर-पार कितना दिखे, धुँधला (Frosted) या साफ़ (Clear), और एक्सेंट का रंग कौन-सा हो।',
            },
            {
              title: 'सेंसर सीधे पढ़ता है',
              text: 'किसी दूसरे हार्डवेयर मॉनिटरिंग ऐप की ज़रूरत नहीं।',
            },
            {
              title: 'आपके कंप्यूटर पर हल्का',
              text: 'यह तभी एनिमेट करता है जब रीडिंग बदलती है, और डैशबोर्ड पर दिखाता है कि यह ख़ुद कितना CPU और कितनी मेमोरी ले रहा है। Windows पर विंडो को ट्रे में बंद करने पर यह उसे रोक देता है।',
            },
          ],
        },
        {
          heading: 'प्रो: Windows और Mac पर',
          intro: 'हर PC और Mac पर Clokrix के पहली बार शुरू होने से 7 दिन तक प्रो मुफ़्त, कार्ड की ज़रूरत नहीं।',
          items: [
            {
              title: 'हेल्थ चेक और अलर्ट',
              text: 'किस चीज़ पर ध्यान देना है, आसान शब्दों में। किसी भी सेंसर की सीमा तय करें; रीडिंग उसे पार करे तो नोटिफ़िकेशन मिलेगा। Windows पर यह भी कि PC रीस्टार्ट क्यों हुआ।',
            },
            {
              title: 'इनसाइट्स और परफ़ॉर्मेंस स्कोर',
              text: 'क्या असामान्य है और क्यों, और पिछले 7 दिन के हिसाब से एक स्कोर, जिसमें दिखता है कि हर सुधार से वह कितना बढ़ेगा।',
            },
            {
              title: '7 दिन की हिस्ट्री',
              text: 'पिछले 5 मिनट से 7 दिन तक के चार्ट। Windows पर Clokrix Sensor Service इन्हें ऐप बंद होने पर भी रिकॉर्ड करती है। फ़्री वर्ज़न में भी रिकॉर्डिंग चलती रहती है, इसलिए प्रो लेने पर आपकी हिस्ट्री पहले से मौजूद मिलती है।',
            },
            {
              title: 'साप्ताहिक रिपोर्ट',
              text: 'हर सोमवार सुबह: आपका स्कोर पहले और अब, कंप्यूटर सबसे ज़्यादा गर्म कब हुआ, और किस पर ध्यान देना चाहिए।',
            },
            {
              title: 'Windows और macOS की सेटिंग्स',
              text: 'पावर और स्लीप, डिस्प्ले, स्टार्टअप ऐप, साउंड, Wi-Fi और DNS, सब Clokrix से बदलें। हर बदलाव सूची में दिखता है, साथ में यह भी कि पहले क्या था, और Undo से वापस हो जाता है।',
            },
            {
              title: 'आपके कंप्यूटर का हर हिस्सा',
              text: 'प्रोसेस, स्टोरेज, नेटवर्क, डिस्प्ले और डिवाइस, और यह भी कि लैपटॉप की बैटरी में शुरुआती क्षमता का कितना हिस्सा बचा है। Windows पर आपका PC 3-D में भी, उसके तापमान के साथ।',
            },
            {
              title: 'बेंचमार्क',
              text: 'प्रोसेसर, ग्राफ़िक्स, मेमोरी और स्टोरेज की परफ़ॉर्मेंस मापता है, और उसकी तुलना आपके ही कंप्यूटर के पिछले नतीजे से करता है।',
            },
            { title: 'डेस्कटॉप विजेट', text: 'आपके डेस्कटॉप पर लाइव रीडिंग।' },
            {
              title: 'फ़ोन ऐप',
              text: 'रीडिंग, अलर्ट और कंट्रोल आपके फ़ोन पर, चाहे आप घर पर हों या बाहर।',
            },
          ],
        },
        {
          heading: 'Windows पर प्रो: गेमिंग के लिए',
          items: [
            {
              title: 'फ़्रेम रेट और ओवरले',
              text: 'FPS, 1% low और फ़्रेम टाइम, Intel के PresentMon से मापे हुए। ओवरले बॉर्डरलेस और विंडो मोड वाले गेम के ऊपर दिखता है, एक्सक्लूसिव फ़ुलस्क्रीन पर नहीं, और गेम के अंदर कुछ नहीं डाला जाता।',
            },
            {
              title: 'गेम ट्यूनिंग',
              text: 'तय करें कि आपको कितना FPS चाहिए। गेम उससे कम पर चले, तो Clokrix बताता है कि उसे क्या रोक रहा है, क्या बदलना चाहिए, और एक बटन दबाते ही गेम ट्यून कर देता है। एक Undo से सब पहले जैसा हो जाता है।',
            },
            {
              title: 'धीमेपन की छिपी वजहों की जाँच',
              text: 'वे चीज़ें ढूँढता है जो चुपचाप हर गेम को धीमा करती हैं: अपनी तय स्पीड से कम पर चल रही मेमोरी, अपने सबसे तेज़ रिफ़्रेश रेट से कम पर चल रहा डिस्प्ले, पुराना ग्राफ़िक्स ड्राइवर और दूसरी चीज़ें। हर एक के साथ उसे ठीक करने का तरीका भी।',
            },
            {
              title: 'गेम लाइब्रेरी',
              text: 'आपके Steam, Epic Games, GOG और Ubisoft Connect के गेम एक ही जगह। Play बटन गेम को उसके स्टोर से शुरू करता है। Tune and play बटन पहले गेम को Windows की सबसे तेज़ सेटिंग्स देता है, फिर उसे शुरू करता है।',
            },
            {
              title: 'गेम क्लिप',
              text: 'Alt + F8 दबाएँ, और गेम के पिछले कुछ पल आवाज़ के साथ वीडियो बन जाते हैं। जब तक आप इसे चालू न करें, यह बंद रहता है, और क्लिप आपके PC पर ही रहती हैं।',
            },
            {
              title: 'अपने-आप बदलने वाली गेम प्रोफ़ाइल',
              text: 'फ़ुलस्क्रीन या बॉर्डरलेस गेम शुरू करते ही Clokrix अपनी Gaming प्रोफ़ाइल पर, या उस गेम के लिए आपकी सेव की गई सेटिंग पर चला जाता है। गेम बंद करते ही यह पहले वाली सेटिंग पर लौट आता है।',
            },
            {
              title: 'सेशन रीप्ले',
              text: 'अपने पिछले 100 गेम सेशन दोबारा देखें: फ़्रेम रेट, फ़्रेम टाइम, इस्तेमाल, तापमान और पावर एक ही टाइमलाइन पर, फ़्रेम ड्रॉप, स्टटर और हीट या पावर लिमिट के मार्कर के साथ।',
            },
            {
              title: 'आपका फ़ोन, स्टीयरिंग व्हील',
              text: 'फ़ोन को आड़ा पकड़ें और घुमाएँ। रेसिंग गेम को वह एक कंट्रोलर लगता है, और पेडल आपके अँगूठों के नीचे होते हैं।',
            },
            {
              title: 'गेम के रंग की लाइटें',
              text: 'आपका कीबोर्ड और PC कैबिनेट वही रंग ले लेते हैं जो स्क्रीन पर सबसे ज़्यादा चमक रहा हो, OpenRGB या MSI Center के ज़रिए।',
            },
          ],
        },
        {
          heading: 'Windows पर प्रो: आपका पूरा PC',
          items: [
            {
              title: 'ब्लोटवेयर',
              text: 'कितने अनचाहे ऐप और सर्विस चल रहे हैं और कितनी मेमोरी ले रहे हैं। चुनें कि किसे रोकना, बंद करना या हटाना है। आपके अपने प्रोग्राम और Windows की सिक्योरिटी इस सूची में कभी नहीं आते।',
            },
            {
              title: 'सेंसर स्क्रीन',
              text: 'दूसरे डिस्प्ले या PC कैबिनेट में लगे डिस्प्ले पर फ़ुल स्क्रीन लाइव रीडिंग: बड़े डायल, समय, और खेलते समय फ़्रेम रेट।',
            },
            {
              title: 'फ़ैन कंट्रोल और GPU ट्यूनिंग',
              text: 'सुरक्षा सीमाओं के साथ अपने फ़ैन कर्व, और NVIDIA RTX 20 से 50, AMD Radeon RX 6000 से 9000 और Intel Arc कार्ड पर GPU ट्यूनिंग। एक क्लिक में फ़ैन BIOS सेटिंग पर और GPU स्टॉक सेटिंग पर लौट आते हैं। फ़ैन और पंप कंट्रोल अभी MSI B650M GAMING PLUS WIFI पर; जैसे-जैसे दूसरे बोर्ड जाँचे जाएँगे, वे भी जुड़ते जाएँगे। बदलाव आपकी अपनी ज़िम्मेदारी पर हैं: ज़्यादा क्लॉक से गेम या PC क्रैश हो सकता है, और कार्ड की वारंटी पर असर पड़ सकता है।',
            },
          ],
        },
        {
          heading: 'सिस्टम की ज़रूरतें',
          rows: [
            {
              label: 'Windows',
              minimum: 'Windows 10 (21H2) या Windows 11, 64-bit (x64)',
              recommended: 'आर-पार दिखने वाली विंडो के लिए Windows 11 22H2 या उसके बाद का वर्ज़न',
            },
            {
              label: 'Mac',
              minimum: 'Apple silicon (M1 या उसके बाद), macOS 14 Sonoma या उसके बाद का वर्ज़न',
            },
            {
              label: 'Windows पर CPU सेंसर',
              minimum: 'कोई भी 64-bit CPU: इस्तेमाल और क्लॉक',
              recommended: 'AMD Ryzen या Intel Core: साथ में तापमान, पावर और वोल्टेज',
            },
            {
              label: 'Windows पर मदरबोर्ड सेंसर',
              minimum:
                'Nuvoton चिप (कई MSI, ज़्यादातर ASUS, कई ASRock) या ITE चिप (Gigabyte) वाला बोर्ड',
              recommended: 'MSI B650M GAMING PLUS WIFI: साथ में फ़ैन और पंप कंट्रोल',
            },
            {
              label: 'इंस्टॉल',
              minimum: 'Windows: एडमिनिस्ट्रेटर अनुमति। Mac: System Settings में एक बार अनुमति दें',
            },
            {
              label: 'इंटरनेट',
              minimum: 'प्रो चालू करने के लिए। मासिक प्लान में हर महीने कम से कम एक बार भी',
            },
            {
              label: 'डिस्क स्पेस',
              minimum: 'हिस्ट्री और गेम सेशन के लिए 200 MB तक, और आपकी सेव की गई गेम क्लिप के लिए अलग से',
            },
          ],
        },
        {
          heading: 'Free और Pro',
          tiers: [
            {
              name: 'फ़्री',
              price: '₹0',
              features: [
                { text: 'डैशबोर्ड (उसके लेआउट और एडिटिंग के साथ) और सेटिंग्स' },
                {
                  text: 'हर PC और Mac पर Clokrix के पहली बार शुरू होने से 7 दिन तक प्रो मुफ़्त, कार्ड की ज़रूरत नहीं। ऐप बचा हुआ समय दिखाता रहता है',
                },
              ],
            },
            {
              name: 'Windows के लिए प्रो',
              price: '₹199 प्रति माह',
              features: [
                { text: 'रद्द करने तक हर महीने भुगतान अपने-आप होता है' },
                { text: 'या ₹10,000 एक बार, हमेशा के लिए। दोनों कीमतों में सभी टैक्स शामिल हैं' },
                {
                  text: 'भारत के बाहर: $5.99 प्रति माह, या $100 एक बार, अमेरिकी डॉलर में, ऊपर से कोई टैक्स नहीं',
                },
                { text: 'फ़्री का सब कुछ, साथ में ऊपर बताए गए सभी प्रो फ़ीचर' },
                { text: 'एक समय में एक PC पर: हर 30 दिन में एक बार इसे दूसरे PC पर ले जा सकते हैं' },
                { text: 'जब तक आपके पास प्रो है, तब तक हर अपडेट' },
                {
                  text: 'मासिक प्लान कभी भी रद्द करें, Clokrix में या उसकी वेबसाइट पर: जिस महीने का भुगतान हो चुका है, उसके आख़िर तक प्रो चालू रहता है, और ऐप बचा हुआ समय दिखाता रहता है',
                },
                {
                  text: 'ख़रीदने के 3 दिन के अंदर माँगने पर, वजह चाहे जो हो, पूरा रिफ़ंड; अगर आप EU या UK में रहते हैं, तो 14 दिन के अंदर। मासिक प्लान में यह सिर्फ़ पहले महीने के भुगतान पर लागू है',
                },
              ],
            },
            {
              name: 'Mac के लिए प्रो',
              price: '₹299 प्रति माह',
              features: [
                { text: 'रद्द करने तक हर महीने भुगतान अपने-आप होता है' },
                { text: 'या ₹15,000 एक बार, हमेशा के लिए। दोनों कीमतों में सभी टैक्स शामिल हैं' },
                {
                  text: 'भारत के बाहर: $8.99 प्रति माह, या $180 एक बार, अमेरिकी डॉलर में, ऊपर से कोई टैक्स नहीं',
                },
                {
                  text: 'फ़्री का सब कुछ, साथ में “प्रो: Windows और Mac पर” वाले फ़ीचर। “Windows पर प्रो” वाले फ़ीचर Mac पर नहीं चलते',
                },
                {
                  text: 'एक समय में एक Mac पर, अपनी अलग लाइसेंस कुंजी के साथ: Windows वाली कुंजी Mac पर नहीं चलती, और Mac वाली कुंजी PC पर नहीं',
                },
                { text: 'अपडेट, दूसरे Mac पर ले जाना, रद्द करना और रिफ़ंड: सब Windows वाले प्रो जैसा' },
              ],
            },
          ],
        },
        {
          content: richTextHi(
            ['ख़रीदने से पहले'],
            [
              'Clokrix Pro को Jainav Infotech, Clokrix की अपनी वेबसाइट पर बेचता है, और वहाँ उसी वेबसाइट की शर्तें लागू होती हैं। पहले ',
              ['बिक्री की शर्तें'],
              ', ',
              ['गोपनीयता पेज'],
              ' और ',
              ['रिफ़ंड पेज'],
              ' पढ़ें, फिर ',
              ['Windows के लिए प्रो'],
              ' या ',
              ['Mac के लिए प्रो'],
              ' ख़रीदें।',
            ],
          ),
        },
        {
          heading: 'Clokrix पाएँ',
          text: 'Clokrix अपनी वेबसाइट पर मुफ़्त डाउनलोड के लिए उपलब्ध है। Clokrix का Windows वाला इंस्टॉलर अभी कोड-साइन नहीं है, इसलिए चलाने से पहले SmartScreen चेतावनी दिखा सकता है। सेटअप PawnIO ड्राइवर (CPU, मदरबोर्ड और मेमोरी के सेंसर के लिए; Clokrix हटाने पर भी यह बना रहता है) और Intel का PresentMon (फ़्रेम रेट के लिए) भी इंस्टॉल करता है। Mac पर Clokrix, Apple से नोटराइज़ नहीं है, इसलिए macOS एक बार आपसे इसकी अनुमति माँगता है।',
        },
      ],
    },
  },
]

/**
 * Clokrix's screenshots, from its own site (2026-12-23), made with simulated readings. The seed
 * uploads them when it creates Clokrix and puts them in its page's "Inside Clokrix" gallery.
 */
export const clokrixScreenshots: { file: string; alt: { en: string; hi: string } }[] = [
  {
    file: 'clokrix-dashboard.webp',
    alt: {
      en: 'The Dashboard: CPU and GPU speedometers over live readings',
      hi: 'डैशबोर्ड: CPU और GPU स्पीडोमीटर, और उनके नीचे लाइव रीडिंग',
    },
  },
  {
    file: 'clokrix-gaming.webp',
    alt: {
      en: 'Gaming: a game’s frame rates and frame times, and what limits them',
      hi: 'Gaming: गेम के फ़्रेम रेट और फ़्रेम टाइम, और उन्हें क्या रोक रहा है',
    },
  },
  {
    file: 'clokrix-insights.webp',
    alt: {
      en: 'Insights: the Performance Score in a ring, with how to raise it',
      hi: 'Insights: एक घेरे में परफ़ॉर्मेंस स्कोर, और उसे बढ़ाने के तरीके',
    },
  },
  {
    file: 'clokrix-health.webp',
    alt: {
      en: 'Health: what needs a look, part by part, and why the PC restarted',
      hi: 'Health: PC के किस हिस्से पर ध्यान देना है, और PC रीस्टार्ट क्यों हुआ',
    },
  },
  {
    file: 'clokrix-system.webp',
    alt: {
      en: 'System: the power mode and plan, screen and sleep times, and startup apps',
      hi: 'System: पावर मोड और प्लान, स्क्रीन और स्लीप का समय, और स्टार्टअप ऐप',
    },
  },
  {
    file: 'clokrix-appearance.webp',
    alt: {
      en: 'Settings, Appearance: themes and a colour circle for the accent',
      hi: 'Settings में Appearance: थीम, और एक्सेंट चुनने के लिए रंगों का घेरा',
    },
  },
]

// ─── Redirects ───────────────────────────────────────────────────────────────

/**
 * Paths that send visitors to a product's page with a 308 (spec §7, §8.6). The site follows them
 * for unknown paths and unknown product slugs, keeping the visitor's language.
 */
export const redirects: { from: string; product: string }[] = [
  // Clokrix's vanity path.
  { from: '/clokrix', product: 'clokrix' },
  // The vanity path from when Clokrix was called VYRO.
  { from: '/vyro', product: 'clokrix' },
  // Clokrix's page until 2026-11-27; its old sub-pages (/products/vyro/pricing…) land here too.
  { from: '/products/vyro', product: 'clokrix' },
]

// ─── Services ────────────────────────────────────────────────────────────────

export const services: (SeedDoc<'services'> & { related: string[] })[] = [
  {
    related: ['menumesh', 'clokrix', 'baby'],
    en: {
      title: 'Custom software & SaaS',
      slug: 'custom-software',
      summary: 'Web apps, SaaS platforms, and mobile and desktop apps.',
      icon: 'code',
      sortOrder: 1,
      capabilities: [
        { text: 'Web apps' },
        { text: 'SaaS platforms' },
        { text: 'Mobile and desktop apps' },
      ],
      ...draftHi,
    },
    hi: {
      title: 'कस्टम सॉफ़्टवेयर और SaaS',
      summary: 'वेब ऐप, SaaS प्लेटफ़ॉर्म, और मोबाइल व डेस्कटॉप ऐप।',
      capabilities: [{ text: 'वेब ऐप' }, { text: 'SaaS प्लेटफ़ॉर्म' }, { text: 'मोबाइल और डेस्कटॉप ऐप' }],
    },
  },
  {
    related: ['baby'],
    en: {
      title: 'AI & ML solutions',
      slug: 'ai-ml',
      summary: 'LLM apps and assistants, search and RAG, automation, forecasting and analytics.',
      icon: 'brain',
      sortOrder: 2,
      capabilities: [
        { text: 'LLM apps and assistants' },
        { text: 'Search and RAG' },
        { text: 'Automation' },
        { text: 'Forecasting and analytics' },
      ],
      ...draftHi,
    },
    hi: {
      title: 'AI और ML समाधान',
      summary: 'LLM ऐप और असिस्टेंट, सर्च और RAG, ऑटोमेशन, फ़ोरकास्टिंग और एनालिटिक्स।',
      capabilities: [
        { text: 'LLM ऐप और असिस्टेंट' },
        { text: 'सर्च और RAG' },
        { text: 'ऑटोमेशन' },
        { text: 'फ़ोरकास्टिंग और एनालिटिक्स' },
      ],
    },
  },
  {
    related: [],
    en: {
      title: 'Cloud & DevOps',
      slug: 'cloud-devops',
      summary: 'CI/CD, containers, cloud setup, monitoring and cost tuning.',
      icon: 'cloud-cog',
      sortOrder: 3,
      capabilities: [
        { text: 'CI/CD' },
        { text: 'Containers' },
        { text: 'Cloud setup' },
        { text: 'Monitoring' },
        { text: 'Cost tuning' },
      ],
      ...draftHi,
    },
    hi: {
      title: 'क्लाउड और DevOps',
      summary: 'CI/CD, कंटेनर, क्लाउड सेटअप, मॉनिटरिंग और लागत अनुकूलन।',
      capabilities: [
        { text: 'CI/CD' },
        { text: 'कंटेनर' },
        { text: 'क्लाउड सेटअप' },
        { text: 'मॉनिटरिंग' },
        { text: 'लागत अनुकूलन' },
      ],
    },
  },
  {
    related: ['menumesh'],
    en: {
      title: 'E-commerce & web platforms',
      slug: 'ecommerce-web',
      summary: 'Online stores, marketplaces, portals and fast marketing sites.',
      icon: 'shopping-cart',
      sortOrder: 4,
      capabilities: [
        { text: 'Online stores' },
        { text: 'Marketplaces' },
        { text: 'Portals' },
        { text: 'Fast marketing sites' },
      ],
      ...draftHi,
    },
    hi: {
      title: 'ई-कॉमर्स और वेब प्लेटफ़ॉर्म',
      summary: 'ऑनलाइन स्टोर, मार्केटप्लेस, पोर्टल और तेज़ मार्केटिंग साइट।',
      capabilities: [
        { text: 'ऑनलाइन स्टोर' },
        { text: 'मार्केटप्लेस' },
        { text: 'पोर्टल' },
        { text: 'तेज़ मार्केटिंग साइट' },
      ],
    },
  },
]

// ─── Team, FAQs ──────────────────────────────────────────────────────────────

export const founder: SeedDoc<'team'> = {
  en: {
    name: 'Tanishq Jain',
    role: 'Founder',
    // From Tanishq's resume and the MenuMesh and VYRO (now Clokrix) repos (2026-10-16); written
    // without pronouns.
    bio: 'Tanishq Jain founded Jainav Infotech and builds its products. MenuMesh is a QR table-ordering platform for restaurants, built with Next.js and Supabase, that takes an order from the guest’s phone through the kitchen to a GST bill. Clokrix is a light hardware monitor for Windows and Mac, written in Rust and Svelte, with live sensors, history, health alerts and, on Windows, in-game frame rates. Baby is a voice assistant for Windows that keeps speech recognition and memory on the PC.\n\nBefore Jainav, Tanishq spent a year and a half as a software engineer at Bosch Global Software Technologies in Bangalore, building CI/CD pipelines and moving services to Docker and Kubernetes, then built a complete online counselling platform as a freelancer, from bookings to Razorpay payments. Tanishq was selected for Google Summer of Code 2022 (the PEcAn project) and studied Computer Science and Engineering at Bangalore Institute of Technology.',
    quote:
      'If a hardware monitor slows down the game it’s measuring, it isn’t doing its job. I try to hold everything I build to tests that simple.',
    links: [
      { label: 'LinkedIn', url: 'https://www.linkedin.com/in/tanishqjain010' },
      { label: 'Instagram', url: 'https://www.instagram.com/tan.ishq_1605/' },
    ],
    founder: true,
    sortOrder: 1,
  },
  hi: {
    role: 'संस्थापक',
    bio: 'तनिष्क जैन Jainav Infotech के संस्थापक हैं, और इसके प्रोडक्ट इन्हीं के बनाए हैं। MenuMesh रेस्टोरेंट के लिए QR टेबल-ऑर्डरिंग प्लैटफ़ॉर्म है, जो Next.js और Supabase पर बना है और ऑर्डर को ग्राहक के फ़ोन से किचन होते हुए GST बिल तक ले जाता है। Clokrix एक हल्का हार्डवेयर मॉनिटर है, जो Windows और Mac पर चलता है और Rust व Svelte में लिखा गया है। इसमें लाइव सेंसर, हिस्ट्री और हेल्थ अलर्ट हैं, और Windows पर गेम के फ़्रेम रेट भी दिखते हैं। Baby, Windows के लिए वॉइस असिस्टेंट है, जो स्पीच रिकग्निशन और मेमोरी PC पर ही रखता है।\n\nJainav से पहले तनिष्क ने बेंगलुरु में Bosch Global Software Technologies में डेढ़ साल सॉफ़्टवेयर इंजीनियर के रूप में काम किया: CI/CD पाइपलाइन बनाईं और सर्विसेज़ को Docker और Kubernetes पर चलाया। फिर फ़्रीलांसर के तौर पर एक पूरा ऑनलाइन काउंसलिंग प्लैटफ़ॉर्म बनाया, बुकिंग से लेकर Razorpay पेमेंट तक। Google Summer of Code 2022 (PEcAn प्रोजेक्ट) में तनिष्क का चयन हुआ था, और पढ़ाई Bangalore Institute of Technology से कंप्यूटर साइंस एंड इंजीनियरिंग में की।',
    quote:
      'अगर हार्डवेयर मॉनिटर उसी गेम को धीमा कर दे जिसे वह माप रहा है, तो वह अपना काम ठीक से नहीं कर रहा। मेरी कोशिश रहती है कि मैं जो भी बनाऊँ, वह ऐसी ही सीधी कसौटियों पर खरा उतरे।',
  },
}

export const faqs: SeedDoc<'faqs'>[] = [
  {
    en: {
      question: 'What does Jainav Infotech do?',
      answer:
        'We build our own software products, MenuMesh, Clokrix and Baby, and custom software for businesses.',
      category: 'general',
      sortOrder: 1,
    },
    hi: {
      question: 'Jainav Infotech क्या करता है?',
      answer:
        'हम अपने सॉफ़्टवेयर प्रोडक्ट, MenuMesh, Clokrix और Baby, और व्यवसायों के लिए कस्टम सॉफ़्टवेयर बनाते हैं।',
    },
  },
  {
    en: {
      question: 'Where is Jainav Infotech based?',
      answer: 'Indore, Madhya Pradesh, India.',
      category: 'general',
      sortOrder: 2,
    },
    hi: { question: 'Jainav Infotech कहाँ स्थित है?', answer: 'इंदौर, मध्य प्रदेश, भारत।' },
  },
  {
    en: {
      question: 'Can you build custom software for my business?',
      answer:
        'Yes. We take on custom software and SaaS, AI and ML, cloud and DevOps, and e-commerce projects. Tell us about yours through the contact form.',
      category: 'services',
      sortOrder: 3,
    },
    hi: {
      question: 'क्या आप मेरे व्यवसाय के लिए कस्टम सॉफ़्टवेयर बना सकते हैं?',
      answer:
        'हाँ। हम कस्टम सॉफ़्टवेयर और SaaS, AI और ML, क्लाउड और DevOps, और ई-कॉमर्स प्रोजेक्ट करते हैं। संपर्क फ़ॉर्म से हमें अपने प्रोजेक्ट के बारे में बताएँ।',
    },
  },
]

// ─── Pages ───────────────────────────────────────────────────────────────────

const whyJainav = {
  en: [
    { icon: 'shield', title: 'Privacy by default', text: 'Data stays where it belongs.' },
    {
      icon: 'feather',
      title: 'Fast, light software',
      text: 'Small, quick apps that respect your machine.',
    },
    { icon: 'map-pin', title: 'Built in Indore, for the world' },
    { icon: 'package-check', title: 'We ship our own products', text: 'We build what we use.' },
  ],
  hi: [
    { title: 'प्राइवेसी पहले से', text: 'डेटा वहीं रहता है जहाँ उसे रहना चाहिए।' },
    { title: 'तेज़, हल्का सॉफ़्टवेयर', text: 'छोटे, तेज़ ऐप जो आपकी मशीन का ध्यान रखते हैं।' },
    { title: 'इंदौर में बना, दुनिया के लिए' },
    { title: 'हम अपने प्रोडक्ट खुद बनाते हैं', text: 'हम वही बनाते हैं जो खुद इस्तेमाल करते हैं।' },
  ],
}

const processSteps = {
  en: [
    { title: 'Discover', text: 'We learn your goals, users and constraints.' },
    { title: 'Design', text: 'We agree on scope, flows and a plan.' },
    { title: 'Build', text: 'We ship in small, reviewable steps.' },
    { title: 'Support', text: 'We keep it running and improving.' },
  ],
  hi: [
    { title: 'समझना', text: 'हम आपके लक्ष्य, उपयोगकर्ता और सीमाएँ समझते हैं।' },
    { title: 'डिज़ाइन', text: 'हम दायरा, फ़्लो और योजना तय करते हैं।' },
    { title: 'निर्माण', text: 'हम छोटे, जाँचने योग्य चरणों में काम पहुँचाते हैं।' },
    { title: 'सहायता', text: 'हम इसे चलाते और बेहतर बनाते रहते हैं।' },
  ],
}

const contactCta = {
  en: {
    blockType: 'cta' as const,
    heading: 'Have a project in mind?',
    text: 'Tell us what you need and we’ll take it from there.',
    primary: { label: 'Start a project', href: '/services#start' },
    showNewsletter: true,
  },
  hi: {
    heading: 'कोई प्रोजेक्ट सोच रहे हैं?',
    text: 'हमें बताइए आपको क्या चाहिए, आगे हम संभाल लेंगे।',
    primary: { label: 'प्रोजेक्ट शुरू करें' },
  },
}

export const pages: SeedDoc<'pages'>[] = [
  {
    en: {
      title: 'Home',
      slug: 'home',
      ...draftHi,
      layout: [
        {
          blockType: 'hero',
          headline: 'Software we build, and software we build for you.',
          subheadline:
            'Products like MenuMesh, Clokrix and Baby, plus custom software for your business.',
          primary: { label: 'Explore products', href: '/products' },
          secondary: { label: 'Build with us', href: '/services' },
          chips: [
            { label: 'My restaurant', href: '/products/menumesh' },
            { label: 'My PC', href: '/products/clokrix' },
            { label: 'A private assistant', href: '/products/baby' },
            { label: 'Custom software', href: '/services' },
          ],
        },
        { blockType: 'productShowcase', heading: 'Our products', mode: 'featured' },
        { blockType: 'servicesOverview', heading: 'What we build for you' },
        { blockType: 'principles', heading: 'Why Jainav', items: whyJainav.en },
        { blockType: 'process', heading: 'How we work', steps: processSteps.en },
        { blockType: 'latest', heading: 'Latest', postsCount: 2, changelogCount: 3 },
        contactCta.en,
      ],
    },
    hi: {
      title: 'होम',
      layout: [
        {
          headline: 'सॉफ़्टवेयर जो हम बनाते हैं, और जो हम आपके लिए बनाते हैं।',
          subheadline: 'MenuMesh, Clokrix और Baby जैसे प्रोडक्ट, और आपके व्यवसाय के लिए कस्टम सॉफ़्टवेयर।',
          primary: { label: 'प्रोडक्ट देखें' },
          secondary: { label: 'हमारे साथ बनाएँ' },
          chips: [
            { label: 'मेरा रेस्टोरेंट' },
            { label: 'मेरा PC' },
            { label: 'एक निजी असिस्टेंट' },
            { label: 'कस्टम सॉफ़्टवेयर' },
          ],
        },
        { heading: 'हमारे प्रोडक्ट' },
        { heading: 'हम आपके लिए क्या बनाते हैं' },
        { heading: 'Jainav क्यों', items: whyJainav.hi },
        { heading: 'हम कैसे काम करते हैं', steps: processSteps.hi },
        { heading: 'नया क्या है' },
        contactCta.hi,
      ],
    },
  },
  {
    en: {
      title: 'About',
      slug: 'about',
      ...draftHi,
      layout: [
        {
          blockType: 'hero',
          headline: 'About Jainav Infotech',
          subheadline: 'A product company from Indore, Madhya Pradesh.',
        },
        { blockType: 'principles', heading: 'What we value', items: whyJainav.en },
        { blockType: 'team', heading: 'Founder' },
        { blockType: 'companyFacts', heading: 'Company facts' },
        contactCta.en,
      ],
    },
    hi: {
      title: 'हमारे बारे में',
      layout: [
        {
          headline: 'Jainav Infotech के बारे में',
          subheadline: 'इंदौर, मध्य प्रदेश की एक प्रोडक्ट कंपनी।',
        },
        { heading: 'हमारे मूल्य', items: whyJainav.hi },
        { heading: 'संस्थापक' },
        { heading: 'कंपनी की जानकारी' },
        contactCta.hi,
      ],
    },
  },
  {
    en: {
      title: 'Services',
      slug: 'services',
      ...draftHi,
      layout: [
        {
          blockType: 'hero',
          headline: 'We built these. We can build yours.',
          subheadline: 'Custom software from the team behind MenuMesh, Clokrix and Baby.',
          primary: { label: 'Start a project', href: '/services#start' },
        },
        { blockType: 'servicesOverview', heading: 'What we do' },
        { blockType: 'process', heading: 'How we work', steps: processSteps.en },
        {
          blockType: 'principles',
          heading: 'Ways to work with us',
          items: [
            { icon: 'clipboard-check', title: 'Fixed-scope project' },
            { icon: 'calendar-sync', title: 'Monthly retainer' },
            { icon: 'user-round-cog', title: 'Dedicated developer' },
          ],
        },
        { blockType: 'faq', heading: 'Questions' },
        contactCta.en,
      ],
    },
    hi: {
      title: 'सेवाएँ',
      layout: [
        {
          headline: 'ये हमने बनाए। आपका भी बना सकते हैं।',
          subheadline: 'MenuMesh, Clokrix और Baby बनाने वाली टीम से कस्टम सॉफ़्टवेयर।',
          primary: { label: 'प्रोजेक्ट शुरू करें' },
        },
        { heading: 'हम क्या करते हैं' },
        { heading: 'हम कैसे काम करते हैं', steps: processSteps.hi },
        {
          heading: 'हमारे साथ काम करने के तरीके',
          items: [
            { title: 'तय दायरे वाला प्रोजेक्ट' },
            { title: 'मासिक रिटेनर' },
            { title: 'समर्पित डेवलपर' },
          ],
        },
        { heading: 'सवाल' },
        contactCta.hi,
      ],
    },
  },
]

// ─── Legal drafts (Owner approves by publishing, spec §8.13) ─────────────────

/** Their text is in ./legal/{slug}.{en,hi}.md (seed.ts legalBody). */
export const legalPages: DraftSeedDoc<'legal-pages'>[] = [
  ['privacy', 'Privacy Policy', 'गोपनीयता नीति'],
  ['terms', 'Terms of Service', 'सेवा की शर्तें'],
  ['refunds-cancellation', 'Refunds and Cancellation', 'रिफ़ंड और रद्दीकरण'],
  ['shipping-delivery', 'Shipping and Delivery', 'शिपिंग और डिलीवरी'],
  ['cookies', 'Cookie Policy', 'कुकी नीति'],
  ['privacy-requests', 'Privacy Requests and Grievances', 'गोपनीयता अनुरोध और शिकायतें'],
].map(([slug, title, titleHi]) => ({
  en: { title, slug, version: '0.1', ...draftHi },
  hi: { title: titleHi },
}))

/**
 * Commerce settings (spec §9.2): the schema defaults, plus the versions checkout records with each
 * order: the seeded Terms draft's, and 0.1 for the EULA of a product sold here. No product EULA is
 * seeded: since 2026-11-27 Clokrix is sold on its own site (`pnpm seed:store` adds a sample
 * product's EULA locally). Also the refund window that Refunds and Cancellation states (7 days,
 * set by Tanishq on 2026-11-26; nothing enforces it) and the SAC code from the CA (2026-12-11).
 * "Charge GST" stays off here, so local runs and the store e2e keep a tax-free checkout; a real
 * database turns it on by hand at 18% (docs/decisions.md, "GST and the SAC code").
 */
export const commerceSettings = {
  currentTermsVersion: '0.1',
  currentEulaVersion: '0.1',
  refundWindowDays: 7,
  sacCode: '998313',
}

// ─── Globals ─────────────────────────────────────────────────────────────────

export const siteSettings = {
  en: {
    company: {
      legalName: 'Jainav Infotech Private Limited',
      cin: 'U62099MP2026PTC087972',
      gstin: '23AAHCJ6800H1ZS',
      registeredAddress:
        '8A Brejeshwary annex, near bangali square, Indore, Madhya Pradesh, 452016',
      phone: '+91 92441 17127',
      whatsapp: '919244117127',
      // One inbox for now: every form's alerts and replies go to it.
      emails: {
        hello: 'support@jainavinfotech.in',
        sales: 'support@jainavinfotech.in',
        support: 'support@jainavinfotech.in',
        careers: 'support@jainavinfotech.in',
        privacy: 'support@jainavinfotech.in',
      },
      businessHours: 'Monday to Saturday, 9:00 am – 6:00 pm IST',
      grievanceOfficer: { name: 'Tanishq Jain', title: 'Director' },
    },
    storeEnabled: false,
    maintenanceMode: false,
    defaultSeo: {
      title: 'Jainav Infotech',
      description: 'Software products and custom software from Indore, India.',
    },
  },
  hi: {
    company: {
      businessHours: 'सोमवार से शनिवार, सुबह 9:00 बजे से शाम 6:00 बजे तक (IST)',
      grievanceOfficer: { name: 'तनिष्क जैन', title: 'निदेशक' },
    },
    defaultSeo: {
      title: 'Jainav Infotech',
      description: 'इंदौर, भारत से सॉफ़्टवेयर प्रोडक्ट और कस्टम सॉफ़्टवेयर।',
    },
  },
}

export const navigation = {
  en: {
    header: [
      { label: 'Products', href: '/products', megaMenu: 'products' as const },
      { label: 'Services', href: '/services' },
      { label: 'About', href: '/about' },
      { label: 'Blog', href: '/blog' },
      { label: 'Contact', href: '/contact' },
    ],
    footer: [
      {
        title: 'Products',
        links: [
          { label: 'MenuMesh', href: '/products/menumesh' },
          { label: 'Clokrix', href: '/products/clokrix' },
          { label: 'Baby', href: '/products/baby' },
        ],
      },
      {
        title: 'Company',
        links: [
          { label: 'About', href: '/about' },
          { label: 'Services', href: '/services' },
          { label: 'Careers', href: '/careers' },
          { label: 'Blog', href: '/blog' },
          { label: 'Changelog', href: '/changelog' },
          { label: 'Contact', href: '/contact' },
        ],
      },
      {
        title: 'Legal',
        links: [
          { label: 'Privacy', href: '/legal/privacy' },
          { label: 'Terms', href: '/legal/terms' },
          { label: 'Refunds', href: '/legal/refunds-cancellation' },
          { label: 'Shipping', href: '/legal/shipping-delivery' },
          { label: 'Cookies', href: '/legal/cookies' },
          { label: 'Privacy requests', href: '/legal/privacy-requests' },
        ],
      },
    ],
  },
  hi: {
    header: [
      { label: 'प्रोडक्ट' },
      { label: 'सेवाएँ' },
      { label: 'हमारे बारे में' },
      { label: 'ब्लॉग' },
      { label: 'संपर्क' },
    ],
    footer: [
      {
        title: 'प्रोडक्ट',
        links: [{ label: 'MenuMesh' }, { label: 'Clokrix' }, { label: 'Baby' }],
      },
      {
        title: 'कंपनी',
        links: [
          { label: 'हमारे बारे में' },
          { label: 'सेवाएँ' },
          { label: 'करियर' },
          { label: 'ब्लॉग' },
          { label: 'चेंजलॉग' },
          { label: 'संपर्क' },
        ],
      },
      {
        title: 'कानूनी',
        links: [
          { label: 'गोपनीयता' },
          { label: 'शर्तें' },
          { label: 'रिफ़ंड' },
          { label: 'शिपिंग' },
          { label: 'कुकी' },
          { label: 'गोपनीयता अनुरोध' },
        ],
      },
    ],
  },
}
