import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

export default function ClubApplicationsReviewScreen({ route, navigation }) {
  const { club } = route.params;
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  useFocusEffect(
    React.useCallback(() => {
      fetchApplications();
    }, [])
  );

  async function fetchApplications() {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('club_applications')
        .select(`
          *,
          user:user_id (
            full_name, username, email, faculty, department, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months
          )
        `)
        .eq('club_id', club.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setApplications(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleAction(appId, status) {
    setProcessingId(appId);
    try {
      const { error } = await supabase
        .from('club_applications')
        .update({ status })
        .eq('id', appId);

      if (error) throw error;

      Alert.alert(
        status === 'approved' ? 'Approved ✅' : 'Rejected ❌',
        status === 'approved'
          ? 'সদস্য অনুমোদিত হয়েছে এবং রোস্টারে যুক্ত হয়েছে।'
          : 'আবেদনটি প্রত্যাখ্যান করা হয়েছে।'
      );
      fetchApplications();
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setProcessingId(null);
    }
  }

  const renderApplication = ({ item }) => {
    const u = item.user || {};
    const displayName = u.full_name || u.username || 'Applicant';
    const badge = calculateAcademicStatus(u);
    const fd = item.form_data || {};
    const isPending = item.status === 'pending';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{displayName}</Text>
            <Text style={styles.meta}>@{u.username} • {u.email}</Text>
            <Text style={styles.meta}>📚 {u.faculty || 'N/A'} • {u.department || ''}</Text>
            <View style={[styles.badgeInline, { backgroundColor: badge.badgeBg, marginTop: 6 }]}>
              <Text style={[styles.badgeInlineText, { color: badge.badgeColor }]}>
                {badge.badgeLabel}
              </Text>
            </View>
          </View>
          <View style={[
            styles.statusBadge,
            isPending ? styles.statusPending : item.status === 'approved' ? styles.statusApproved : styles.statusRejected
          ]}>
            <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
          </View>
        </View>

        {/* সংবেদনশীল PII তথ্য */}
        <View style={styles.piiBox}>
          <Text style={styles.piiTitle}>🔒 Private Form Details</Text>
          {fd.student_id ? <Text style={styles.piiText}>🆔 Student ID: {fd.student_id}</Text> : null}
          {fd.phone ? <Text style={styles.piiText}>📱 Mobile: {fd.phone}</Text> : null}
          {fd.blood_group ? <Text style={styles.piiText}>🩸 Blood Group: {fd.blood_group}</Text> : null}
          {fd.present_address ? <Text style={styles.piiText}>🏠 Address: {fd.present_address}</Text> : null}
          {fd.father_name ? <Text style={styles.piiText}>👨 Father's Name: {fd.father_name}</Text> : null}
          {fd.why_join ? <Text style={styles.piiText}>💬 Motivation: {fd.why_join}</Text> : null}
        </View>

        {isPending && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.rejectBtn}
              onPress={() => handleAction(item.id, 'rejected')}
              disabled={processingId === item.id}
            >
              <Text style={styles.rejectText}>Reject</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.approveBtn}
              onPress={() => handleAction(item.id, 'approved')}
              disabled={processingId === item.id}
            >
              {processingId === item.id ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.approveText}>Approve</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>Applications</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.clubInfoBar}>
        <Text style={styles.clubInfoText} numberOfLines={1}>🏛️ {club.name}</Text>
        <Text style={styles.clubInfoCount}>{applications.filter(a => a.status === 'pending').length} pending</Text>
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={applications}
          keyExtractor={(item) => item.id}
          renderItem={renderApplication}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No applications yet.</Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
    paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', flex: 1, textAlign: 'center' },
  clubInfoBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 15, paddingVertical: 10, backgroundColor: '#ede9fe',
  },
  clubInfoText: { fontSize: 13, fontWeight: 'bold', color: '#5b21b6', flex: 1 },
  clubInfoCount: { fontSize: 12, fontWeight: 'bold', color: '#6d28d9' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  card: { backgroundColor: '#fff', padding: 15, borderRadius: 15, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  name: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', textTransform: 'capitalize' },
  meta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  badgeInline: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginLeft: 8 },
  statusPending: { backgroundColor: '#fef3c7' },
  statusApproved: { backgroundColor: '#dcfce7' },
  statusRejected: { backgroundColor: '#fee2e2' },
  statusText: { fontSize: 10, fontWeight: 'bold', color: '#1e293b' },
  piiBox: { backgroundColor: '#f8fafc', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 10 },
  piiTitle: { fontSize: 12, fontWeight: 'bold', color: '#475569', marginBottom: 6 },
  piiText: { fontSize: 13, color: '#334155', marginBottom: 4 },
  actionRow: { flexDirection: 'row', marginTop: 6 },
  approveBtn: { flex: 1, backgroundColor: '#10b981', paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginLeft: 6 },
  approveText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  rejectBtn: { flex: 1, backgroundColor: '#fee2e2', paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginRight: 6 },
  rejectText: { color: '#dc2626', fontWeight: 'bold', fontSize: 14 },
  emptyText: { textAlign: 'center', color: '#64748b', marginTop: 40 },
});