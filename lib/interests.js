// lib/interests.js
// আগ্রহের তালিকা এবং মেন্টর ম্যাচিংয়ের স্কোরিং হেল্পার

export const INTERESTS = [
  'Programming', 'AI & ML', 'Web Development', 'Mobile Apps',
  'Data Science', 'Robotics', 'Cybersecurity', 'Cloud & DevOps',
  'Debate', 'Public Speaking', 'Literature', 'Music', 'Film',
  'Sports', 'Photography', 'Entrepreneurship', 'Design & Art',
  'Research', 'Higher Studies Abroad', 'Career & CV',
  'BCS & Govt Job', 'Volunteering', 'Language Learning',
  'Teaching', 'Social Work', 'Environment',
];

/**
 * দুইজন প্রোফাইলের মধ্যে compatibility হিসাব করে।
 * @param {Object} me - আমার প্রোফাইল (university_id, department, faculty, interests, points)
 * @param {Object} other - প্রার্থীর প্রোফাইল (একই ফিল্ডগুলো)
 * @returns {{ score: number, percent: number, reasons: string[] }}
 */
export function calculateCompatibility(me, other) {
  if (!me || !other) return { score: 0, percent: 0, reasons: [] };

  let score = 0;
  const reasons = [];

  // ১. একই বিশ্ববিদ্যালয় (+৩০)
  if (me.university_id && other.university_id && me.university_id === other.university_id) {
    score += 30;
    reasons.push('🏛️ Same university');
  }

  // ২. একই ডিপার্টমেন্ট (+৪০)
  const myDept = (me.department || '').trim().toLowerCase();
  const otherDept = (other.department || '').trim().toLowerCase();
  if (myDept && otherDept && myDept === otherDept) {
    score += 40;
    reasons.push('📚 Same department');
  }

  // ৩. একই ফ্যাকাল্টি (+২০)
  const myFac = (me.faculty || '').trim().toLowerCase();
  const otherFac = (other.faculty || '').trim().toLowerCase();
  if (myFac && otherFac && myFac === otherFac) {
    score += 20;
    reasons.push('🎓 Same faculty');
  }

  // ৪. শেয়ার্ড ইন্টারেস্ট (প্রতি ম্যাচে +১০, সর্বোচ্চ +৪০)
  const myInt = (me.interests || []).map((s) => s.toLowerCase());
  const otherInt = (other.interests || []).map((s) => s.toLowerCase());
  const shared = myInt.filter((i) => otherInt.includes(i));
  if (shared.length > 0) {
    const sharedPoints = Math.min(shared.length * 10, 40);
    score += sharedPoints;
    const preview = shared.slice(0, 3).join(', ');
    reasons.push(
      `💡 ${shared.length} shared interest${shared.length > 1 ? 's' : ''}: ${preview}${shared.length > 3 ? '…' : ''}`
    );
  }

  // ৫. সক্রিয় অবদান (+সর্বোচ্চ ১০)
  const pts = Number(other.points) || 0;
  if (pts > 0) {
    const bonus = Math.min(Math.floor(pts / 10), 10);
    score += bonus;
    if (pts >= 50) reasons.push('⭐ Active contributor');
  }

  // ৬. শিক্ষক/TA হলে অগ্রাধিকার (+১০)
  if (other.account_type === 'teacher' || other.account_type === 'ta') {
    score += 10;
  }

  const MAX_SCORE = 150; // 30+40+20+40+10+10
  const percent = Math.min(Math.round((score / MAX_SCORE) * 100), 100);

  return { score, percent, reasons };
}