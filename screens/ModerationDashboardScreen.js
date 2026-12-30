import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  ActivityIndicator, Alert, Platform, ScrollView 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

const SAFETY_CATEGORIES = ['ragging', 'harassment', 'fake_account', 'abusive_content', 'other', 'campus_tv'];

export default function ModerationDashboardScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [pendingReportsCount, setPendingReportsCount] = useState(0);
  const [suspendedCount, setSuspendedCount] = useState(0);
  const [pendingTvCount, setPendingTvCount] = useState(0);

  useFocusEffect(
    React.useCallback(() => {
      loadDashboard();
    }, [])
  );

  async function loadDashboard() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: myProfile } = await supabase
        .from('profiles')
        .select('is_super_admin, is_admin')
        .eq('id', user.id)
        .single();

      if (!myProfile || (!myProfile.is_admin && !myProfile.is_super_admin)) {
        Alert.alert('Access Denied', 'You do not have moderation permissions.');
        navigation.goBack();
        return;
      }

      const superAdmin = !!myProfile.is_super_admin;
      setIsSuperAdmin(superAdmin);

      const { count: approvals } = await supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('is_approved', false)
        .in('account_type', ['teacher', 'ta']);

      let reportsQuery = supabase
        .from('reports')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending');

      if (!superAdmin) {
        reportsQuery = reportsQuery.in('category', SAFETY_CATEGORIES);
      }

      const { count: reports } = await reportsQuery;

      const { count: suspended } = await supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('is_suspended', true);

      setPendingApprovalsCount(approvals || 0);
      setPendingReportsCount(reports || 0);
      setSuspendedCount(suspended || 0);

      if (superAdmin) {
        const { count: tvPending } = await supabase
          .from('campus_tv_posts')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending');
        setPendingTvCount(tvPending || 0);
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Moderation Panel</Text>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {isSuperAdmin && (
          <View style={styles.superAdminBanner}>
            <Text style={styles.superAdminText}>👑 Super Admin Access</Text>
          </View>
        )}

        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: '#fef3c7' }]}>
            <Text style={styles.statNumber}>{pendingApprovalsCount}</Text>
            <Text style={styles.statLabel}>Pending Approvals</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#fee2e2' }]}>
            <Text style={styles.statNumber}>{pendingReportsCount}</Text>
            <Text style={styles.statLabel}>Pending Reports</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#e2e8f0' }]}>
            <Text style={styles.statNumber}>{suspendedCount}</Text>
            <Text style={styles.statLabel}>Suspended</Text>
          </View>
        </View>

        <TouchableOpacity 
          style={styles.actionCard}
          onPress={() => navigation.navigate('PendingApprovals')}
        >
          <Text style={styles.actionIcon}>⏳</Text>
          <View style={styles.actionTextContainer}>
            <Text style={styles.actionTitle}>Teacher / TA Approvals</Text>
            <Text style={styles.actionSubtitle}>Review pending accounts</Text>
          </View>
          <Text style={styles.actionArrow}>→</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.actionCard}
          onPress={() => navigation.navigate('AdminReports')}
        >
          <Text style={styles.actionIcon}>🚨</Text>
          <View style={styles.actionTextContainer}>
            <Text style={styles.actionTitle}>Reports Review</Text>
            <Text style={styles.actionSubtitle}>Handle ragging & harassment reports</Text>
          </View>
          <Text style={styles.actionArrow}>→</Text>
        </TouchableOpacity>

        {isSuperAdmin && (
          <TouchableOpacity 
            style={[styles.actionCard, { borderColor: '#f59e0b', backgroundColor: '#fffbeb' }]}
            onPress={() => navigation.navigate('ManageTv')}
          >
            <Text style={styles.actionIcon}>📺</Text>
            <View style={styles.actionTextContainer}>
              <Text style={[styles.actionTitle, { color: '#92400e' }]}>
                Campus TV Approvals{pendingTvCount > 0 ? ` (${pendingTvCount})` : ''}
              </Text>
              <Text style={styles.actionSubtitle}>Review student TV submissions (Super Admin)</Text>
            </View>
            <Text style={[styles.actionArrow, { color: '#92400e' }]}>→</Text>
          </TouchableOpacity>
        )}

        {isSuperAdmin && (
          <TouchableOpacity 
            style={[styles.actionCard, { borderColor: '#3b82f6', backgroundColor: '#eff6ff' }]}
            onPress={() => navigation.navigate('AdminAnalytics')}
          >
            <Text style={styles.actionIcon}>📊</Text>
            <View style={styles.actionTextContainer}>
              <Text style={[styles.actionTitle, { color: '#1d4ed8' }]}>Analytics Dashboard</Text>
              <Text style={styles.actionSubtitle}>Users, reports, clubs & events stats</Text>
            </View>
            <Text style={[styles.actionArrow, { color: '#1d4ed8' }]}>→</Text>
          </TouchableOpacity>
        )}

        {isSuperAdmin && (
          <TouchableOpacity 
            style={[styles.actionCard, { borderColor: '#8b5cf6', backgroundColor: '#f5f3ff' }]}
            onPress={() => navigation.navigate('AdminManagement')}
          >
            <Text style={styles.actionIcon}>👑</Text>
            <View style={styles.actionTextContainer}>
              <Text style={[styles.actionTitle, { color: '#6d28d9' }]}>Manage Moderators</Text>
              <Text style={styles.actionSubtitle}>Assign or remove university moderators</Text>
            </View>
            <Text style={[styles.actionArrow, { color: '#6d28d9' }]}>→</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
    paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  content: { padding: 20 },
  superAdminBanner: {
    backgroundColor: '#ede9fe', padding: 10, borderRadius: 10,
    marginBottom: 15, alignItems: 'center',
  },
  superAdminText: { color: '#5b21b6', fontWeight: 'bold', fontSize: 14 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  statCard: {
    flex: 1, padding: 15, borderRadius: 15, alignItems: 'center', marginHorizontal: 4,
  },
  statNumber: { fontSize: 24, fontWeight: 'bold', color: '#1e293b' },
  statLabel: { fontSize: 11, color: '#475569', marginTop: 4, textAlign: 'center' },
  actionCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    padding: 18, borderRadius: 15, marginBottom: 12,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  actionIcon: { fontSize: 28, marginRight: 15 },
  actionTextContainer: { flex: 1 },
  actionTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  actionSubtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  actionArrow: { fontSize: 20, color: '#94a3b8', fontWeight: 'bold' },
});