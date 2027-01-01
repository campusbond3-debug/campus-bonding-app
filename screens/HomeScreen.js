import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  ActivityIndicator, ScrollView, Image 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { useSettings } from '../lib/SettingsContext';
import { AnimatedCard } from '../lib/AnimatedCard';
import CampusTvFrame from '../lib/CampusTvFrame';

export default function HomeScreen({ navigation }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [badges, setBadges] = useState({ inbox: 0, studyRooms: 0, funZone: 0 });
  const { t, theme, darkMode } = useSettings();

  useFocusEffect(
    React.useCallback(() => {
      getUserData();
    }, [])
  );

  async function getUserData() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profileData } = await supabase
        .from('profiles')
        .select(`
          *,
          university:university_id (name, short_name)
        `)
        .eq('id', user.id)
        .maybeSingle();

      if (profileData) {
        setProfile({ ...profileData, email: user.email });
      }

      // Load badges independently
      loadBadges(user.id);
    } catch (e) {
      console.log('Home fetch error:', e.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadBadges(userId) {
    try {
      const [inboxRes, roomsRes, anonRes] = await Promise.allSettled([
        supabase
          .from('connections')
          .select('id', { count: 'exact', head: true })
          .eq('receiver_id', userId)
          .eq('status', 'pending'),
        supabase.rpc('list_study_rooms', { p_search: null }),
        supabase
          .from('anonymous_messages')
          .select('id', { count: 'exact', head: true })
          .eq('receiver_id', userId)
          .eq('is_read', false),
      ]);

      const inboxCount =
        inboxRes.status === 'fulfilled' ? (inboxRes.value.count || 0) : 0;

      let roomsUnread = 0;
      if (roomsRes.status === 'fulfilled' && Array.isArray(roomsRes.value.data)) {
        roomsUnread = roomsRes.value.data
          .filter((r) => r.my_status === 'approved')
          .reduce((sum, r) => sum + (Number(r.unread_count) || 0), 0);
      }

      const anonCount =
        anonRes.status === 'fulfilled' ? (anonRes.value.count || 0) : 0;

      setBadges({ inbox: inboxCount, studyRooms: roomsUnread, funZone: anonCount });
    } catch (_) {}
  }

  if (loading && !profile) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  const status = calculateAcademicStatus(profile);
  const displayName = profile?.full_name || profile?.username || (profile?.email ? profile.email.split('@')[0] : 'User');
  const firstLetter = displayName.charAt(0).toUpperCase();
  const effectiveRole = status.effectiveRole;
  const isAdmin = profile?.is_admin || profile?.is_super_admin;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.topBlueBorder} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Top Nav */}
        <View style={[styles.topNav, { backgroundColor: theme.background }]}>
          <Text style={styles.appName}>{t('appName')}</Text>
          <View style={styles.navActions}>
            <TouchableOpacity onPress={() => navigation.navigate('Requests')} style={styles.inboxBtn}>
              <Text style={styles.inboxText}>{t('inbox')} 📥</Text>
              {badges.inbox > 0 && (
                <View style={styles.inboxBadge}>
                  <Text style={styles.inboxBadgeText}>
                    {badges.inbox > 99 ? '99+' : badges.inbox}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('Settings')}
              style={styles.settingsBtn}
            >
              <Text style={styles.settingsIcon}>⚙️</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Profile Card */}
        <AnimatedCard
          style={[
            styles.profileCard, 
            { backgroundColor: theme.card, borderWidth: darkMode ? 1 : 0, borderColor: theme.border }
          ]}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('Profile')}
          delay={0}
        >
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{firstLetter}</Text>
            </View>
          )}
          
          <View style={styles.userInfo}>
            <Text style={[styles.greeting, { color: theme.text }]} numberOfLines={1}>
              {t('hello')}, {displayName}! 👋
            </Text>
            
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              <View style={[styles.roleBadge, { backgroundColor: status.badgeBg, marginRight: 6 }]}>
                <Text style={[styles.roleText, { color: status.badgeColor }]}>
                  {status.badgeLabel}
                </Text>
              </View>
              {profile?.is_super_admin && (
                <View style={[styles.roleBadge, { backgroundColor: '#ede9fe' }]}>
                  <Text style={[styles.roleText, { color: '#6d28d9' }]}>👑 Super Admin</Text>
                </View>
              )}
              {!profile?.is_super_admin && profile?.is_admin && (
                <View style={[styles.roleBadge, { backgroundColor: '#e0f2fe' }]}>
                  <Text style={[styles.roleText, { color: '#0369a1' }]}>🛡️ Moderator</Text>
                </View>
              )}
            </View>

            {profile?.university?.name ? (
              <Text style={[styles.uniSubText, { color: theme.subText }]} numberOfLines={1}>
                {profile.university.short_name || profile.university.name} • {profile.department || profile.faculty || ''}
              </Text>
            ) : null}

            <Text style={styles.pointsHint}>🏆 {profile?.points || 0} pts</Text>
            <Text style={styles.tapHint}>{t('tapProfile')}</Text>
          </View>
        </AnimatedCard>

        {/* Campus TV 3D LED Frame */}
        <CampusTvFrame />

        {/* Moderation Panel Button */}
        {isAdmin && (
          <AnimatedCard
            style={styles.moderationBanner}
            onPress={() => navigation.navigate('ModerationDashboard')}
            delay={80}
          >
            <Text style={styles.moderationBannerTitle}>🛡️ {t('moderation')}</Text>
            <Text style={styles.moderationBannerSub}>{t('moderationSub')}</Text>
          </AnimatedCard>
        )}

        {/* Anti-Ragging Safety Banner */}
        <View style={styles.safetyCard}>
          <Text style={styles.safetyTitle}>{t('safetyTitle')}</Text>
          <Text style={styles.safetyText}>{t('safetyText')}</Text>
        </View>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('whatTodo')}</Text>

        <View style={styles.gridContainer}>
          {/* 1. Mentorship */}
          <AnimatedCard
            style={[styles.card, { backgroundColor: darkMode ? '#1e293b' : '#eff6ff' }]}
            onPress={() => navigation.navigate('MentorList')}
            delay={0}
          >
            <Text style={styles.cardIcon}>🤝</Text>
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {effectiveRole === 'senior' ? t('findJunior') : effectiveRole === 'teacher' ? t('browseStudents') : t('findSenior')}
            </Text>
            <Text style={[styles.cardSubtitle, { color: theme.subText }]}>
              {effectiveRole === 'senior' ? 'Mentor juniors' : effectiveRole === 'teacher' ? 'Connect with all' : 'Connect with seniors'}
            </Text>
          </AnimatedCard>

          {/* 2. Connections */}
          <AnimatedCard
            style={[styles.card, { backgroundColor: darkMode ? '#1e293b' : '#f3e8ff' }]}
            onPress={() => navigation.navigate('Connections')}
            delay={60}
          >
            <Text style={styles.cardIcon}>🧑‍🤝‍🧑</Text>
            <Text style={[styles.cardTitle, { color: theme.text }]}>{t('connections')}</Text>
            <Text style={[styles.cardSubtitle, { color: theme.subText }]}>View accepted buddies</Text>
          </AnimatedCard>

          {/* 3. Resources */}
          <AnimatedCard
            style={[styles.card, { backgroundColor: darkMode ? '#1e293b' : '#f0fdf4' }]}
            onPress={() => navigation.navigate('Resources')}
            delay={120}
          >
            <Text style={styles.cardIcon}>📚</Text>
            <Text style={[styles.cardTitle, { color: theme.text }]}>{t('resources')}</Text>
            <Text style={[styles.cardSubtitle, { color: theme.subText }]}>Notes & questions</Text>
          </AnimatedCard>

          {/* 4. Q&A Board */}
          <AnimatedCard
            style={[styles.card, { backgroundColor: darkMode ? '#1e293b' : '#fef2f2' }]}
            onPress={() => navigation.navigate('QABoard')}
            delay={180}
          >
            <Text style={styles.cardIcon}>💬</Text>
            <Text style={[styles.cardTitle, { color: theme.text }]}>{t('qaBoard')}</Text>
            <Text style={[styles.cardSubtitle, { color: theme.subText }]}>Ask the community</Text>
          </AnimatedCard>

          {/* 5. Events */}
          <AnimatedCard
            style={[styles.card, { backgroundColor: darkMode ? '#1e293b' : '#fffbeb' }]}
            onPress={() => navigation.navigate('Events')}
            delay={240}
          >
            <Text style={styles.cardIcon}>📅</Text>
            <Text style={[styles.cardTitle, { color: theme.text }]}>{t('events')}</Text>
            <Text style={[styles.cardSubtitle, { color: theme.subText }]}>Campus activities</Text>
          </AnimatedCard>

          {/* 6. Clubs & Societies */}
          <AnimatedCard
            style={[styles.card, { backgroundColor: darkMode ? '#1e293b' : '#f0f9ff' }]}
            onPress={() => navigation.navigate('Clubs')}
            delay={300}
          >
            <Text style={styles.cardIcon}>🏛️</Text>
            <Text style={[styles.cardTitle, { color: theme.text }]}>{t('clubs')}</Text>
            <Text style={[styles.cardSubtitle, { color: theme.subText }]}>Associations & membership</Text>
          </AnimatedCard>

          {/* 7. Weekly Quiz */}
          <AnimatedCard
            style={[styles.card, { backgroundColor: darkMode ? '#1e293b' : '#ede9fe' }]}
            onPress={() => navigation.navigate('Quiz')}
            delay={360}
          >
            <Text style={styles.cardIcon}>🧠</Text>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Weekly Quiz</Text>
            <Text style={[styles.cardSubtitle, { color: theme.subText }]}>Test your knowledge</Text>
          </AnimatedCard>

          {/* 8. Study Rooms */}
          <AnimatedCard
            style={[styles.card, { backgroundColor: darkMode ? '#1e293b' : '#ecfeff' }]}
            onPress={() => navigation.navigate('StudyRooms')}
            delay={420}
          >
            {badges.studyRooms > 0 && (
              <View style={styles.cardBadge}>
                <Text style={styles.cardBadgeText}>
                  {badges.studyRooms > 99 ? '99+' : badges.studyRooms}
                </Text>
              </View>
            )}
            <Text style={styles.cardIcon}>📚</Text>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Study Rooms</Text>
            <Text style={[styles.cardSubtitle, { color: theme.subText }]}>Join group study chats</Text>
          </AnimatedCard>

          {/* 9. Random Chat */}
          <AnimatedCard
            style={[styles.card, { backgroundColor: darkMode ? '#1e293b' : '#fce7f3' }]}
            onPress={() => navigation.navigate('RandomChat')}
            delay={480}
          >
            <Text style={styles.cardIcon}>🎲</Text>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Random Chat</Text>
            <Text style={[styles.cardSubtitle, { color: theme.subText }]}>Meet a random stranger</Text>
          </AnimatedCard>

          {/* 10. Fun Zone */}
          <AnimatedCard
            style={[styles.card, { backgroundColor: darkMode ? '#1e293b' : '#fff7ed' }]}
            onPress={() => navigation.navigate('FunZone')}
            delay={540}
          >
            {badges.funZone > 0 && (
              <View style={styles.cardBadge}>
                <Text style={styles.cardBadgeText}>
                  {badges.funZone > 99 ? '99+' : badges.funZone}
                </Text>
              </View>
            )}
            <Text style={styles.cardIcon}>🎉</Text>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Fun Zone</Text>
            <Text style={[styles.cardSubtitle, { color: theme.subText }]}>Memes & anonymous</Text>
          </AnimatedCard>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBlueBorder: { height: 6, backgroundColor: '#3b82f6', width: '100%' },
  scrollContent: { paddingBottom: 30 },
  topNav: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12,
  },
  appName: { fontSize: 20, fontWeight: '900', color: '#8b5cf6' },
  navActions: { flexDirection: 'row', alignItems: 'center' },
  inboxBtn: {
    backgroundColor: '#f3e8ff', paddingVertical: 6, paddingHorizontal: 12,
    borderRadius: 15, marginRight: 10, position: 'relative',
  },
  inboxText: { color: '#8b5cf6', fontSize: 12, fontWeight: 'bold' },
  inboxBadge: {
    position: 'absolute', top: -6, right: -6,
    backgroundColor: '#dc2626', minWidth: 20, height: 20, borderRadius: 10,
    justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 5, borderWidth: 2, borderColor: '#ffffff',
  },
  inboxBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  settingsBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#f1f5f9',
    justifyContent: 'center', alignItems: 'center',
  },
  settingsIcon: { fontSize: 18 },

  profileCard: {
    flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, marginTop: 8,
    padding: 20, borderRadius: 20, shadowColor: '#8b5cf6',
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 5,
  },
  avatar: {
    width: 60, height: 60, borderRadius: 30, backgroundColor: '#8b5cf6',
    justifyContent: 'center', alignItems: 'center', marginRight: 15,
  },
  avatarImage: { width: 60, height: 60, borderRadius: 30, marginRight: 15, backgroundColor: '#e2e8f0' },
  avatarText: { color: '#ffffff', fontSize: 26, fontWeight: 'bold' },
  userInfo: { justifyContent: 'center', flex: 1 },
  greeting: { fontSize: 20, fontWeight: 'bold', marginBottom: 6, textTransform: 'capitalize' },
  roleBadge: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, marginBottom: 4 },
  roleText: { fontSize: 12, fontWeight: 'bold' },
  uniSubText: { fontSize: 12, marginTop: 4 },
  pointsHint: { fontSize: 11, color: '#b45309', marginTop: 4, fontWeight: 'bold' },
  tapHint: { fontSize: 11, color: '#8b5cf6', marginTop: 3, fontWeight: '600' },

  moderationBanner: {
    backgroundColor: '#ede9fe', marginHorizontal: 20, marginTop: 15,
    padding: 15, borderRadius: 15, borderWidth: 1, borderColor: '#c4b5fd',
  },
  moderationBannerTitle: { fontSize: 16, fontWeight: 'bold', color: '#5b21b6' },
  moderationBannerSub: { fontSize: 12, color: '#6d28d9', marginTop: 3 },
  safetyCard: {
    backgroundColor: '#fef2f2', marginHorizontal: 20, marginTop: 15,
    padding: 15, borderRadius: 15, borderWidth: 1, borderColor: '#fecaca',
  },
  safetyTitle: { fontSize: 14, fontWeight: 'bold', color: '#b91c1c', marginBottom: 4 },
  safetyText: { fontSize: 12, color: '#7f1d1d', lineHeight: 18 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginHorizontal: 20, marginTop: 30, marginBottom: 15 },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 20 },
  card: {
    width: '48%', padding: 20, borderRadius: 20, marginBottom: 15,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05, shadowRadius: 5, elevation: 3,
    position: 'relative',
  },
  cardBadge: {
    position: 'absolute', top: 10, right: 10,
    backgroundColor: '#dc2626', minWidth: 22, height: 22, borderRadius: 11,
    justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 6, zIndex: 2,
  },
  cardBadgeText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
  cardIcon: { fontSize: 32, marginBottom: 15 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 5 },
  cardSubtitle: { fontSize: 12 },
});