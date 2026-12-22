import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SettingsContext = createContext();

const translations = {
  en: {
    appName: 'Campus Bonding',
    inbox: 'Inbox',
    settings: 'Settings',
    hello: 'Hello',
    whatTodo: 'What would you like to do?',
    profile: 'My Profile',
    logout: 'Logout',
    darkMode: 'Dark Mode',
    language: 'Language',
    bangla: 'বাংলা',
    english: 'English',
    tapProfile: 'Tap to view profile & edit photo →',
    moderation: 'Moderation Panel',
    moderationSub: 'Approvals, Reports & Admin Tools →',
    safetyTitle: '🛡️ Zero Tolerance Against Ragging',
    safetyText: 'Ragging is a punishable offense. Report harassment from chat or profile.',
    findJunior: 'Find a Junior',
    findSenior: 'Find a Senior',
    browseStudents: 'Browse Students',
    connections: 'My Connections',
    resources: 'Resources',
    qaBoard: 'Q&A Board',
    events: 'Events',
    clubs: 'Clubs & Societies',
    accountSection: 'Account',
    preferences: 'Preferences',
    changePassword: 'Change Password',
  },
  bn: {
    appName: 'ক্যাম্পাস বন্ডিং',
    inbox: 'ইনবক্স',
    settings: 'সেটিংস',
    hello: 'হ্যালো',
    whatTodo: 'আপনি কী করতে চান?',
    profile: 'আমার প্রোফাইল',
    logout: 'লগআউট',
    darkMode: 'ডার্ক মোড',
    language: 'ভাষা',
    bangla: 'বাংলা',
    english: 'English',
    tapProfile: 'প্রোফাইল দেখতে ও ছবি বদলাতে ট্যাপ করুন →',
    moderation: 'মডারেশন প্যানেল',
    moderationSub: 'অনুমোদন, রিপোর্ট ও অ্যাডমিন টুলস →',
    safetyTitle: '🛡️ র‍্যাগিংয়ের বিরুদ্ধে জিরো টলারেন্স',
    safetyText: 'র‍্যাগিং একটি আইনত দণ্ডনীয় অপরাধ। চ্যাট বা প্রোফাইল থেকে রিপোর্ট করুন।',
    findJunior: 'জুনিয়র খুঁজুন',
    findSenior: 'সিনিয়র খুঁজুন',
    browseStudents: 'শিক্ষার্থী দেখুন',
    connections: 'আমার কানেকশন',
    resources: 'রিসোর্স',
    qaBoard: 'প্রশ্নোত্তর বোর্ড',
    events: 'ইভেন্ট',
    clubs: 'ক্লাব ও সংগঠন',
    accountSection: 'অ্যাকাউন্ট',
    preferences: 'পছন্দসমূহ',
    changePassword: 'পাসওয়ার্ড পরিবর্তন',
  },
};

export function SettingsProvider({ children }) {
  const [darkMode, setDarkMode] = useState(false);
  const [language, setLanguageState] = useState('en');

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    try {
      const savedDark = await AsyncStorage.getItem('@campus_dark_mode');
      const savedLang = await AsyncStorage.getItem('@campus_language');
      if (savedDark !== null) setDarkMode(savedDark === 'true');
      if (savedLang === 'en' || savedLang === 'bn') setLanguageState(savedLang);
    } catch (e) {
      console.log('Settings load error:', e.message);
    }
  }

  async function toggleDarkMode() {
    const next = !darkMode;
    setDarkMode(next);
    await AsyncStorage.setItem('@campus_dark_mode', next ? 'true' : 'false');
  }

  async function setLanguage(lang) {
    setLanguageState(lang);
    await AsyncStorage.setItem('@campus_language', lang);
  }

  const t = (key) => translations[language]?.[key] || translations.en[key] || key;

  const theme = darkMode
    ? {
        background: '#0f172a',
        card: '#1e293b',
        text: '#f8fafc',
        subText: '#94a3b8',
        border: '#334155',
        inputBg: '#1e293b',
        headerBg: '#1e293b',
      }
    : {
        background: '#f8fafc',
        card: '#ffffff',
        text: '#1e293b',
        subText: '#64748b',
        border: '#e2e8f0',
        inputBg: '#f1f5f9',
        headerBg: '#ffffff',
      };

  return (
    <SettingsContext.Provider
      value={{
        darkMode,
        toggleDarkMode,
        language,
        setLanguage,
        t,
        theme,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}