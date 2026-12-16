// ইউজারের একাডেমিক অবস্থা ও ডাইনামিক ব্যাজ হিসাব করার হেল্পার

export function calculateAcademicStatus(profile) {
  if (!profile) {
    return {
      badgeKey: 'freshers',
      badgeLabel: '🌱 Freshers',
      badgeColor: '#3b82f6',
      badgeBg: '#dbeafe',
      currentYear: 1,
      currentSemester: 1,
      effectiveRole: 'junior',
    };
  }

  const { account_type, role, admission_year, degree_duration_years = 4, semester_duration_months = 6 } = profile;

  // ১. শিক্ষক (Teacher)
  if (account_type === 'teacher' || role === 'teacher') {
    return {
      badgeKey: 'teacher',
      badgeLabel: '👨‍🏫 Teacher',
      badgeColor: '#b45309',
      badgeBg: '#fef3c7',
      currentYear: null,
      currentSemester: null,
      effectiveRole: 'teacher',
    };
  }

  // ২. টিচিং অ্যাসিস্ট্যান্ট / সিনিয়র ফেলো (TA)
  if (account_type === 'ta') {
    return {
      badgeKey: 'ta',
      badgeLabel: '🧑‍🏫 TA / Senior Fellow',
      badgeColor: '#6d28d9',
      badgeBg: '#ede9fe',
      currentYear: null,
      currentSemester: null,
      effectiveRole: 'teacher', // মেন্টর হিসেবে দেখাবে
    };
  }

  // ৩. অ্যালামনাই (Alumni)
  if (account_type === 'alumni' || role === 'alumni') {
    return {
      badgeKey: 'alumni',
      badgeLabel: '🎓 Alumni',
      badgeColor: '#0f766e',
      badgeBg: '#ccfbf1',
      currentYear: null,
      currentSemester: null,
      effectiveRole: 'senior', // জুনিয়রদের মেন্টর করতে পারবে
    };
  }

  // ৪. স্টুডেন্টদের জন্য সেশন ও সেমিস্টার হিসাব
  const now = new Date();
  const currentYearNum = now.getFullYear();
  const currentMonth = now.getMonth(); // 0 = Jan, 6 = July

  // ভর্তির বছর না থাকলে ডিফল্ট ১ম বর্ষ ধরা হবে
  const startYear = admission_year || currentYearNum;
  const degreeYears = Number(degree_duration_years) || 4;
  const semMonths = Number(semester_duration_months) || 6;

  // ভর্তির বছরের মাঝামাঝি (ধরি জুলাই) থেকে সময় গণনা
  const elapsedMonths = (currentYearNum - startYear) * 12 + (currentMonth - 6);
  const totalDegreeMonths = degreeYears * 12;

  // যদি কোর্সের মেয়াদের চেয়ে অনেক বেশি সময় পার হয়ে যায় এবং এখনো স্টুডেন্ট -> Super Senior
  if (elapsedMonths >= totalDegreeMonths) {
    return {
      badgeKey: 'super_senior',
      badgeLabel: '👑 Super Senior',
      badgeColor: '#b91c1c',
      badgeBg: '#fee2e2',
      currentYear: degreeYears,
      currentSemester: Math.ceil(totalDegreeMonths / semMonths),
      effectiveRole: 'senior',
    };
  }

  // বর্তমান বর্ষ (1 থেকে degreeYears)
  const rawYear = Math.floor(Math.max(0, elapsedMonths) / 12) + 1;
  const currentYear = Math.min(Math.max(1, rawYear), degreeYears);

  // বর্তমান সেমিস্টার
  const monthsInCurrentYear = Math.max(0, elapsedMonths) % 12;
  const currentSemester = Math.min(
    Math.floor(monthsInCurrentYear / semMonths) + 1,
    Math.floor(12 / semMonths)
  );

  let badgeKey = 'freshers';
  let badgeLabel = '🌱 Freshers';
  let badgeColor = '#2563eb';
  let badgeBg = '#dbeafe';
  let effectiveRole = 'junior';

  if (currentYear === 1) {
    badgeKey = 'freshers';
    badgeLabel = '🌱 Freshers';
    badgeColor = '#2563eb';
    badgeBg = '#dbeafe';
    effectiveRole = 'junior';
  } else if (currentYear === 2) {
    badgeKey = 'rising_junior';
    badgeLabel = '📈 Rising Junior';
    badgeColor = '#0284c7';
    badgeBg = '#e0f2fe';
    effectiveRole = 'junior';
  } else if (currentYear >= 3 && currentYear < degreeYears) {
    badgeKey = 'rising_senior';
    badgeLabel = '🚀 Rising Senior';
    badgeColor = '#7c3aed';
    badgeBg = '#ede9fe';
    effectiveRole = 'senior';
  } else if (currentYear === degreeYears) {
    badgeKey = 'finalist';
    badgeLabel = '🎯 Finalist';
    badgeColor = '#059669';
    badgeBg = '#d1fae5';
    effectiveRole = 'senior';
  }

  // পুরোনো role='senior' থাকলে তাও সিনিয়র হিসেবে গণ্য হবে
  if (role === 'senior') {
    effectiveRole = 'senior';
  }

  return {
    badgeKey,
    badgeLabel,
    badgeColor,
    badgeBg,
    currentYear,
    currentSemester,
    effectiveRole,
  };
}

// অন্য স্ক্রিনের জন্য নতুন account_type/academic_badge থেকে effectiveRole বের করার শর্টকাট
export function getEffectiveRole(role, accountType, badge) {
  if (role === 'teacher' || accountType === 'teacher' || accountType === 'ta' || badge === 'teacher' || badge === 'ta') {
    return 'teacher';
  }
  if (badge === 'rising_senior' || badge === 'finalist' || badge === 'super_senior' || badge === 'alumni') {
    return 'senior';
  }
  if (role === 'senior') return 'senior';
  return 'junior';
}