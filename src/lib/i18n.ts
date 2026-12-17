import { useEffect, useState } from "react";

export type LocaleCode = "en" | "hi" | "ta" | "te";

export const LOCALES: Array<{ code: LocaleCode; label: string }> = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "ta", label: "தமிழ்" },
  { code: "te", label: "తెలుగు" },
];

const MESSAGES: Record<LocaleCode, Record<string, string>> = {
  en: {
    "nav.dashboard": "Dashboard",
    "nav.customers": "Customers",
    "nav.suppliers": "Suppliers",
    "nav.inventory": "Inventory",
    "nav.purchases": "Purchases",
    "nav.billing": "POS Billing",
    "nav.quotations": "Quotations",
    "nav.orders": "Sales Orders",
    "nav.invoices": "GST Invoices",
    "nav.payments": "Payments",
    "nav.accounting": "Accounting & Tax",
    "nav.logistics": "Logistics & Fleet",
    "nav.reports": "Reports",
    "nav.analytics": "AI & Analytics",
    "nav.notifications": "Notifications",
    "nav.activity": "Activity & Notes",
    "nav.settings": "Settings",
    "nav.search": "Search App",
    "nav.shortcuts": "Shortcuts",
    "nav.logout": "Logout",
  },
  hi: {
    "nav.dashboard": "डैशबोर्ड",
    "nav.customers": "ग्राहक",
    "nav.suppliers": "आपूर्तिकर्ता",
    "nav.inventory": "इन्वेंटरी",
    "nav.purchases": "खरीद (Purchase)",
    "nav.billing": "POS बिलिंग",
    "nav.quotations": "कोटेशन",
    "nav.orders": "बिक्री ऑर्डर",
    "nav.invoices": "GST चालान",
    "nav.payments": "भुगतान",
    "nav.accounting": "लेखांकन और कर",
    "nav.logistics": "लॉजिस्टिक्स",
    "nav.reports": "रिपोर्ट्स",
    "nav.analytics": "AI विश्लेषण",
    "nav.notifications": "सूचनाएं",
    "nav.activity": "गतिविधि और नोट्स",
    "nav.settings": "सेटिंग्स",
    "nav.search": "ऐप खोजें",
    "nav.shortcuts": "शॉर्टकट",
    "nav.logout": "लॉग आउट",
  },
  ta: {
    "nav.dashboard": "டாஷ்போர்டு",
    "nav.customers": "வாடிக்கையாளர்கள்",
    "nav.suppliers": "சப்ளையர்கள்",
    "nav.inventory": "சரக்கு (Inventory)",
    "nav.purchases": "கொள்முதல்",
    "nav.billing": "POS பில்லிங்",
    "nav.quotations": "விலைப்புள்ளி",
    "nav.orders": "விற்பனை ஆர்டர்கள்",
    "nav.invoices": "GST பில்கள்",
    "nav.payments": "பணம் செலுத்துதல்",
    "nav.accounting": "கணக்கியல் & வரி",
    "nav.logistics": "லாஜிஸ்டிக்ஸ்",
    "nav.reports": "அறிக்கைகள்",
    "nav.analytics": "AI பகுப்பாய்வு",
    "nav.notifications": "அறிவிப்புகள்",
    "nav.activity": "செயல்பாடு",
    "nav.settings": "அமைப்புகள்",
    "nav.search": "தேடு",
    "nav.shortcuts": "குறுக்குவழிகள்",
    "nav.logout": "வெளியேறு",
  },
  te: {
    "nav.dashboard": "డ్యాష్‌బోర్డ్",
    "nav.customers": "కస్టమర్లు",
    "nav.suppliers": "సరఫరాదారులు",
    "nav.inventory": "ఇన్వెంటరీ",
    "nav.purchases": "కొనుగోళ్లు",
    "nav.billing": "POS బిల్లింగ్",
    "nav.quotations": "కొటేషన్లు",
    "nav.orders": "సేల్స్ ఆర్డర్లు",
    "nav.invoices": "GST ఇన్‌వాయిస్‌లు",
    "nav.payments": "చెల్లింపులు",
    "nav.accounting": "అకౌంటింగ్ & పన్ను",
    "nav.logistics": "లాజిస్టిక్స్",
    "nav.reports": "నివేదికలు",
    "nav.analytics": "AI విశ్లేషణ",
    "nav.notifications": "నోటిఫికేషన్లు",
    "nav.activity": "కార్యకలాపాలు",
    "nav.settings": "సెట్టింగ్‌లు",
    "nav.search": "శోధించండి",
    "nav.shortcuts": "షార్ట్‌కట్‌లు",
    "nav.logout": "లాగ్ అవుట్",
  },
};

const STORAGE_KEY = "fk_locale";
const EVENT_NAME = "fk-locale-changed";

export function getLocale(): LocaleCode {
  const saved = localStorage.getItem(STORAGE_KEY) as LocaleCode | null;
  return saved && MESSAGES[saved] ? saved : "en";
}

export function setLocale(next: LocaleCode) {
  localStorage.setItem(STORAGE_KEY, next);
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: next }));
}

export function useLocale() {
  const [locale, setLoc] = useState<LocaleCode>(() => getLocale());

  useEffect(() => {
    const onChange = () => setLoc(getLocale());
    window.addEventListener(EVENT_NAME, onChange);
    return () => window.removeEventListener(EVENT_NAME, onChange);
  }, []);

  const t = (key: string, fallback?: string) => MESSAGES[locale]?.[key] || MESSAGES.en[key] || fallback || key;

  return { locale, setLocale, t };
}
