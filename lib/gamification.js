// পয়েন্ট থেকে লেভেল ও ব্যাজ নির্ধারণের হেল্পার

export function getLevelInfo(points = 0) {
  const p = Number(points) || 0;
  if (p >= 200) return { level: 5, title: '👑 Campus Legend', color: '#b45309', bg: '#fef3c7' };
  if (p >= 100) return { level: 4, title: '💎 Campus Star', color: '#0369a1', bg: '#e0f2fe' };
  if (p >= 50) return { level: 3, title: '🚀 Active Member', color: '#6d28d9', bg: '#ede9fe' };
  if (p >= 20) return { level: 2, title: '🌟 Contributor', color: '#047857', bg: '#d1fae5' };
  return { level: 1, title: '🌱 Newcomer', color: '#475569', bg: '#f1f5f9' };
}

export function getUserBadges(profile) {
  if (!profile) return [];
  const badges = [];
  const p = Number(profile.points) || 0;

  if (profile.is_super_admin) badges.push({ key: 'super_admin', label: '👑 Super Admin', color: '#6d28d9', bg: '#ede9fe' });
  else if (profile.is_admin) badges.push({ key: 'moderator', label: '🛡️ Moderator', color: '#0369a1', bg: '#e0f2fe' });

  const level = getLevelInfo(p);
  if (level.level >= 2) badges.push({ key: 'contributor', label: level.title, color: level.color, bg: level.bg });
  if (p >= 50) badges.push({ key: 'resource_guru', label: '📚 Active Contributor', color: '#0f766e', bg: '#ccfbf1' });
  if (profile.role === 'teacher') badges.push({ key: 'teacher', label: '👨‍🏫 Teacher', color: '#b45309', bg: '#fef3c7' });

  return badges;
}