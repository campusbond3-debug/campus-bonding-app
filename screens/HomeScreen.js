import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  Alert, ActivityIndicator, ScrollView, Image 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

export default function HomeScreen({ navigation }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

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
    } catch (e) {
      console.log('Home fetch error:', e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();
    if (error) Alert.alert('Error', error.message);
    else navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
  }

  if (loading && !profile) {
    return (
      <View style={styles.loaderContainer}>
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
    <SafeAreaView style={styles.container}>
      <View style={styles.topBlueBorder} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Top Nav */}
        <View style={styles.topNav}>
          <Text style={styles.appName}>Campus Bonding</Text>
          <View style={styles.navActions}>
            <TouchableOpacity onPress={() => navigation.navigate('Requests')} style={styles.inboxBtn}>
              <Text style={styles.inboxText}>Inbox 📥</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleLogout} style={styles.logoutIconBtn}>
              <Text style={styles.logoutIconText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Profile Card */}
        <TouchableOpacity 
          style={styles.profileCard}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('Profile')}
        >
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{firstLetter}</Text>
            </View>
          )}
          
          <View style={styles.userInfo}>
            <Text style={styles.greeting} numberOfLines={1}>Hello, {displayName}! 👋</Text>
            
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
              <Text style={styles.uniSubText} numberOfLines={1}>
                {profile.university.short_name || profile.university.name} • {profile.department || profile.faculty || ''}
              </Text>
            ) : null}
            <Text style={styles.tapHint}>Tap to view profile & edit photo →</Text>
          </View>
        </TouchableOpacity>

        {/* Moderation Panel Button (Admins Only) */}
        {isAdmin && (
          <TouchableOpacity
            style={styles.moderationBanner}
            onPress={() => navigation.navigate('ModerationDashboard')}
          >
            <Text style={styles.moderationBannerTitle}>🛡️ Moderation Panel</Text>
            <Text style={styles.moderationBannerSub}>
              Approvals, Reports & Admin Tools →
            </Text>
          </TouchableOpacity>
        )}

        {/* Anti-Ragging Safety Banner */}
        <View style={styles.safetyCard}>
          <Text style={styles.safetyTitle}>🛡️ Zero Tolerance Against Ragging</Text>
          <Text style={styles.safetyText}>
            র‍্যাগিং একটি আইনত দণ্ডনীয় অপরাধ। কেউ হয়রানি করলে চ্যাট বা প্রোফাইল থেকে রিপোর্ট করুন।
          </Text>
        </View>

        <Text style={styles.sectionTitle}>What would you like to do?</Text>

        <View style={styles.gridContainer}>
          {/* 1. Mentorship */}
          <TouchableOpacity
            style={[styles.card, { backgroundColor: '#eff6ff' }]}
            onPress={() => navigation.navigate('MentorList')}
          >
            <Text style={styles.cardIcon}>🤝</Text>
            <Text style={styles.cardTitle}>
              {effectiveRole === 'senior' ? 'Find a Junior' : effectiveRole === 'teacher' ? 'Browse Students' : 'Find a Senior'}
            </Text>
            <Text style={styles.cardSubtitle}>
              {effectiveRole === 'senior' ? 'Mentor juniors' : effectiveRole === 'teacher' ? 'Connect with all' : 'Connect with seniors'}
            </Text>
          </TouchableOpacity>

          {/* 2. Connections */}
          <TouchableOpacity
            style={[styles.card, { backgroundColor: '#f3e8ff' }]}
            onPress={() => navigation.navigate('Connections')}
          >
            <Text style={styles.cardIcon}>🧑‍🤝‍🧑</Text>
            <Text style={styles.cardTitle}>My Connections</Text>
            <Text style={styles.cardSubtitle}>View accepted buddies</Text>
          </TouchableOpacity>

          {/* 3. Resources */}
          <TouchableOpacity
            style={[styles.card, { backgroundColor: '#f0fdf4' }]}
            onPress={() => navigation.navigate('Resources')}
          >
            <Text style={styles.cardIcon}>📚</Text>
            <Text style={styles.cardTitle}>Resources</Text>
            <Text style={styles.cardSubtitle}>Notes & questions</Text>
          </TouchableOpacity>

          {/* 4. Q&A Board */}
          <TouchableOpacity
            style={[styles.card, { backgroundColor: '#fef2f2' }]}
            onPress={() => navigation.navigate('QABoard')}
          >
            <Text style={styles.cardIcon}>💬</Text>
            <Text style={styles.cardTitle}>Q&A Board</Text>
            <Text style={styles.cardSubtitle}>Ask the community</Text>
          </TouchableOpacity>

          {/* 5. Events */}
          <TouchableOpacity
            style={[styles.card, { backgroundColor: '#fffbeb' }]}
            onPress={() => navigation.navigate('Events')}
          >
            <Text style={styles.cardIcon}>📅</Text>
            <Text style={styles.cardTitle}>Events</Text>
            <Text style={styles.cardSubtitle}>Campus activities</Text>
          </TouchableOpacity>

          {/* 6. Clubs & Societies (৬টি ফাইলের প্রবেশদ্বার) */}
          <TouchableOpacity
            style={[styles.card, { backgroundColor: '#f0f9ff' }]}
            onPress={() => navigation.navigate('Clubs')}
          >
            <Text style={styles.cardIcon}>🏛️</Text>
            <Text style={styles.cardTitle}>Clubs & Societies</Text>
            <Text style={styles.cardSubtitle}>Associations & membership</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBlueBorder: { height: 6, backgroundColor: '#3b82f6', width: '100%' },
  scrollContent: { paddingBottom: 30 },
  topNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 25,
    paddingBottom: 15,
    backgroundColor: '#f8fafc',
  },
  appName: { fontSize: 20, fontWeight: '900', color: '#8b5cf6' },
  navActions: { flexDirection: 'row', alignItems: 'center' },
  inboxBtn: {
    backgroundColor: '#f3e8ff',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 15,
    marginRight: 12,
  },
  inboxText: { color: '#8b5cf6', fontSize: 12, fontWeight: 'bold' },
  logoutIconBtn: { padding: 5 },
  logoutIconText: { color: '#ef4444', fontSize: 14, fontWeight: 'bold' },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    marginHorizontal: 20,
    marginTop: 10,
    padding: 20,
    borderRadius: 20,
    shadowColor: '#8b5cf6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#8b5cf6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  avatarImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginRight: 15,
    backgroundColor: '#e2e8f0',
  },
  avatarText: { color: '#ffffff', fontSize: 26, fontWeight: 'bold' },
  userInfo: { justifyContent: 'center', flex: 1 },
  greeting: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1e293b',
    marginBottom: 6,
    textTransform: 'capitalize',
  },
  roleBadge: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    marginBottom: 4,
  },
  roleText: { fontSize: 12, fontWeight: 'bold' },
  uniSubText: { fontSize: 12, color: '#64748b', marginTop: 4 },
  tapHint: { fontSize: 11, color: '#8b5cf6', marginTop: 6, fontWeight: '600' },
  moderationBanner: {
    backgroundColor: '#ede9fe',
    marginHorizontal: 20,
    marginTop: 15,
    padding: 15,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#c4b5fd',
  },
  moderationBannerTitle: { fontSize: 16, fontWeight: 'bold', color: '#5b21b6' },
  moderationBannerSub: { fontSize: 12, color: '#6d28d9', marginTop: 3 },
  safetyCard: {
    backgroundColor: '#fef2f2',
    marginHorizontal: 20,
    marginTop: 15,
    padding: 15,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  safetyTitle: { fontSize: 14, fontWeight: 'bold', color: '#b91c1c', marginBottom: 4 },
  safetyText: { fontSize: 12, color: '#7f1d1d', lineHeight: 18 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1e293b',
    marginHorizontal: 20,
    marginTop: 30,
    marginBottom: 15,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  card: {
    width: '48%',
    padding: 20,
    borderRadius: 20,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 3,
  },
  cardIcon: { fontSize: 32, marginBottom: 15 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', marginBottom: 5 },
  cardSubtitle: { fontSize: 12, color: '#64748b' },
});