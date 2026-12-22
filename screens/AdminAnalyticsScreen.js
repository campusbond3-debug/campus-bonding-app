import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, ScrollView, 
  TouchableOpacity, ActivityIndicator, Platform, RefreshControl 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';

export default function AdminAnalyticsScreen({ navigation }) {
  const { theme, darkMode } = useSettings();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    React.useCallback(() => {
      fetchAnalytics();
    }, [])
  );

  async function fetchAnalytics() {
    try {
      setLoading(true);
      const { data, error } = await supabase.rpc('get_admin_analytics');
      if (error) throw error;
      setStats(data);
    } catch (e) {
      console.log('Analytics error:', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function onRefresh() {
    setRefreshing(true);
    fetchAnalytics();
  }

  if (loading && !stats) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  const cardBg = theme.card;
  const borderColor = theme.border;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: borderColor }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>📊 Analytics</Text>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 15, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Scope Banner */}
        <View style={styles.scopeBanner}>
          <Text style={styles.scopeTitle}>
            {stats?.scope === 'global' ? '🌍 Global Analytics (Super Admin)' : '🏛️ University Analytics'}
          </Text>
          {stats?.scope_faculty ? (
            <Text style={styles.scopeSub}>📚 Faculty Scope: {stats.scope_faculty}</Text>
          ) : null}
        </View>

        {/* Users Section */}
        <Text style={[styles.sectionTitle, { color: theme.subText }]}>👥 USERS</Text>
        <View style={styles.grid}>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>👥</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.users?.total || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Total Users</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>🌱</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.users?.juniors || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Juniors</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>🚀</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.users?.seniors || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Seniors</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>👨‍🏫</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.users?.teachers || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Teachers / TA</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>🎓</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.users?.alumni || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Alumni</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>🛡️</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.users?.admins || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Admins / Mods</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#fef3c7', borderColor: '#fde68a' }]}>
            <Text style={styles.statIcon}>⏳</Text>
            <Text style={[styles.statNumber, { color: '#92400e' }]}>{stats?.users?.pending_approvals || 0}</Text>
            <Text style={[styles.statLabel, { color: '#92400e' }]}>Pending Approvals</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#fee2e2', borderColor: '#fecaca' }]}>
            <Text style={styles.statIcon}>🚫</Text>
            <Text style={[styles.statNumber, { color: '#991b1b' }]}>{stats?.users?.suspended || 0}</Text>
            <Text style={[styles.statLabel, { color: '#991b1b' }]}>Suspended</Text>
          </View>
        </View>

        {/* Reports Section */}
        <Text style={[styles.sectionTitle, { color: theme.subText }]}>🚨 SAFETY & REPORTS</Text>
        <View style={[styles.wideCard, { backgroundColor: cardBg, borderColor }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.wideLabel, { color: theme.text }]}>Total Reports</Text>
            <Text style={[styles.wideValue, { color: theme.text }]}>{stats?.reports?.total || 0}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.pendingText}>⏳ Pending</Text>
            <Text style={styles.pendingText}>{stats?.reports?.pending || 0}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.reviewedText}>👁️ Reviewed</Text>
            <Text style={styles.reviewedText}>{stats?.reports?.reviewed || 0}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.actionText}>⚖️ Action Taken</Text>
            <Text style={styles.actionText}>{stats?.reports?.action_taken || 0}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={[styles.dismissedText, { color: theme.subText }]}>🗑️ Dismissed</Text>
            <Text style={[styles.dismissedText, { color: theme.subText }]}>{stats?.reports?.dismissed || 0}</Text>
          </View>
        </View>

        {/* Community & Engagement */}
        <Text style={[styles.sectionTitle, { color: theme.subText }]}>💬 COMMUNITY & ENGAGEMENT</Text>
        <View style={styles.grid}>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>🤝</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.connections?.accepted || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Connections ({stats?.connections?.pending || 0} pending)</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>✉️</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.messages?.total || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Total Messages</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>📚</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.resources?.total || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Resources</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>❓</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{(stats?.qa?.questions || 0) + (stats?.qa?.answers || 0)}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Q&A Posts ({stats?.qa?.questions || 0}Q / {stats?.qa?.answers || 0}A)</Text>
          </View>
        </View>

        {/* Clubs & Events */}
        <Text style={[styles.sectionTitle, { color: theme.subText }]}>🏛️ CLUBS & EVENTS</Text>
        <View style={styles.grid}>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>🏛️</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.clubs?.approved || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Active Clubs ({stats?.clubs?.pending || 0} pending)</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>👥</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.clubs?.members || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Club Members ({stats?.clubs?.pending_applications || 0} pending apps)</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>📅</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{stats?.events?.total || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>Events</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={styles.statIcon}>👍</Text>
            <Text style={[styles.statNumber, { color: theme.text }]}>{(stats?.events?.going || 0) + (stats?.events?.interested || 0)}</Text>
            <Text style={[styles.statLabel, { color: theme.subText }]}>RSVPs ({stats?.events?.going || 0} going)</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, borderBottomWidth: 1, paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  scopeBanner: {
    backgroundColor: '#ede9fe', padding: 14, borderRadius: 14, marginBottom: 15,
    borderWidth: 1, borderColor: '#c4b5fd',
  },
  scopeTitle: { fontSize: 14, fontWeight: 'bold', color: '#5b21b6' },
  scopeSub: { fontSize: 12, color: '#6d28d9', marginTop: 4 },
  sectionTitle: { fontSize: 12, fontWeight: 'bold', marginTop: 10, marginBottom: 8, letterSpacing: 0.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 10 },
  statCard: {
    width: '48%', padding: 14, borderRadius: 14, borderWidth: 1, marginBottom: 10,
    alignItems: 'center',
  },
  statIcon: { fontSize: 22, marginBottom: 6 },
  statNumber: { fontSize: 22, fontWeight: 'bold' },
  statLabel: { fontSize: 11, textAlign: 'center', marginTop: 4 },

  wideCard: { padding: 16, borderRadius: 14, borderWidth: 1, marginBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  wideLabel: { fontSize: 14, fontWeight: 'bold' },
  wideValue: { fontSize: 16, fontWeight: 'bold' },
  pendingText: { fontSize: 13, fontWeight: 'bold', color: '#92400e' },
  reviewedText: { fontSize: 13, fontWeight: 'bold', color: '#0369a1' },
  actionText: { fontSize: 13, fontWeight: 'bold', color: '#166534' },
  dismissedText: { fontSize: 13, fontWeight: 'bold' },
});