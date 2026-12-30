import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

const SAFETY_CATEGORIES = ['ragging', 'harassment', 'fake_account', 'abusive_content', 'other', 'campus_tv'];
const FUNZONE_CATEGORIES = ['meme', 'anonymous'];

export default function AdminReportsScreen({ navigation }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [reportTab, setReportTab] = useState('safety');
  const [isSuperAdmin, setIsSuperAdmin] = useState(null);

  useFocusEffect(
    React.useCallback(() => {
      checkSuperAdmin();
      fetchReports();
    }, [showAll, reportTab])
  );

  async function checkSuperAdmin() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setIsSuperAdmin(false);
      const { data } = await supabase
        .from('profiles')
        .select('is_super_admin')
        .eq('id', user.id)
        .single();
      const isSuper = !!data?.is_super_admin;
      setIsSuperAdmin(isSuper);
      if (!isSuper && reportTab === 'funzone') {
        setReportTab('safety');
      }
    } catch (_) {
      setIsSuperAdmin(false);
    }
  }

  async function fetchReports() {
    try {
      setLoading(true);
      let query = supabase
        .from('reports')
        .select(`
          *,
          reporter:reporter_id (id, full_name, username, email),
          reported:reported_user_id (
            id, full_name, username, email, role, is_suspended, is_admin, is_super_admin,
            university:university_id (name, short_name)
          )
        `)
        .order('created_at', { ascending: false });

      if (!showAll) {
        query = query.eq('status', 'pending');
      }

      if (reportTab === 'safety') {
        query = query.in('category', SAFETY_CATEGORIES);
      } else {
        query = query.in('category', FUNZONE_CATEGORIES);
      }

      const { data, error } = await query;
      if (error) throw error;
      setReports(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function updateReportStatus(reportId, status) {
    const { error } = await supabase
      .from('reports')
      .update({ status })
      .eq('id', reportId);

    if (error) Alert.alert('Error', error.message);
    else fetchReports();
  }

  async function handleSuspend(report) {
    const reportedId = report.reported_user_id;
    Alert.alert(
      'Suspend User',
      `Are you sure you want to suspend ${report.reported?.full_name || report.reported?.username}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Suspend',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error: suspendErr } = await supabase
                .from('profiles')
                .update({ is_suspended: true })
                .eq('id', reportedId);

              if (suspendErr) throw suspendErr;

              await supabase
                .from('reports')
                .update({ status: 'action_taken' })
                .eq('id', report.id);

              Alert.alert('Success', 'User suspended and report marked as action taken.');
              fetchReports();
            } catch (err) {
              Alert.alert('Error', err.message);
            }
          }
        }
      ]
    );
  }

  async function handleUnsuspend(report) {
    const reportedId = report.reported_user_id;
    const { error } = await supabase
      .from('profiles')
      .update({ is_suspended: false })
      .eq('id', reportedId);

    if (error) Alert.alert('Error', error.message);
    else {
      Alert.alert('Success', 'User unsuspended.');
      fetchReports();
    }
  }

  const renderReport = ({ item }) => {
    const reported = item.reported || {};
    const reporter = item.reporter || {};
    const reportedName = reported.full_name || reported.username || reported.email || 'Unknown User';
    const reporterName = reporter.full_name || reporter.username || `ID: ${item.reporter_id.slice(0, 6)}...`;
    const uni = reported.university?.short_name || reported.university?.name || 'N/A';

    const catLabel = (() => {
      switch (item.category) {
        case 'ragging': return '🚫 Ragging';
        case 'harassment': return '😠 Harassment';
        case 'fake_account': return '🎭 Fake Account';
        case 'abusive_content': return '🤬 Abusive Content';
        case 'meme': return '😂 Meme Post';
        case 'anonymous': return '🕵️ Anonymous';
        case 'campus_tv': return '📺 Campus TV';
        default: return '📌 Other';
      }
    })();

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.category}>{catLabel}</Text>
          <Text style={styles.status}>{item.status.toUpperCase()}</Text>
        </View>

        <Text style={styles.description}>{item.description}</Text>

        <View style={styles.metaBox}>
          <Text style={styles.meta}><Text style={styles.bold}>Reported:</Text> {reportedName} ({uni})</Text>
          <Text style={styles.meta}><Text style={styles.bold}>Reporter:</Text> {reporterName}</Text>
        </View>

        {item.context_data && item.source_type === 'anonymous_message' && (
          <View style={styles.contextBox}>
            <Text style={styles.contextTitle}>🕵️ Anonymous Message Content</Text>
            <Text style={styles.contextText}>"{item.context_data.message_content}"</Text>
            <Text style={styles.contextMeta}>
              <Text style={styles.bold}>Real Sender:</Text> {item.context_data.sender_full_name || item.context_data.sender_username || 'N/A'}
              {item.context_data.sender_username ? ` (@${item.context_data.sender_username})` : ''}
            </Text>
            <Text style={styles.contextMeta}>
              🏛️ {item.context_data.sender_university_short || item.context_data.sender_university_full || 'N/A'}
              {'  '}• 🎓 {item.context_data.sender_badge || item.context_data.sender_account_type || 'N/A'}
            </Text>
            {item.context_data.sender_admission_year && (
              <Text style={styles.contextMeta}>📅 Batch: {item.context_data.sender_admission_year}</Text>
            )}
          </View>
        )}

        {item.context_data && item.source_type === 'fun_post' && (
          <View style={styles.contextBox}>
            <Text style={styles.contextTitle}>😂 Meme Post</Text>
            {item.context_data.post_caption ? (
              <Text style={styles.contextText}>"{item.context_data.post_caption}"</Text>
            ) : null}
            <Text style={styles.contextMeta}>
              <Text style={styles.bold}>Author:</Text> {item.context_data.author_full_name || item.context_data.author_username}
              {item.context_data.author_username ? ` (@${item.context_data.author_username})` : ''}
            </Text>
            <Text style={styles.contextMeta}>
              🏛️ {item.context_data.author_university_short || item.context_data.author_university_full || 'N/A'}
              {'  '}• 🎓 {item.context_data.author_badge || 'N/A'}
            </Text>
          </View>
        )}

        {item.context_data && item.source_type === 'campus_tv_post' && (
          <View style={styles.contextBox}>
            <Text style={styles.contextTitle}>📺 Campus TV Post</Text>
            {item.context_data.tv_post_caption ? (
              <Text style={styles.contextText}>"{item.context_data.tv_post_caption}"</Text>
            ) : null}
            <Text style={styles.contextMeta}>
              <Text style={styles.bold}>Author:</Text> {item.context_data.author_full_name || item.context_data.author_username}
              {item.context_data.author_username ? ` (@${item.context_data.author_username})` : ''}
            </Text>
            <Text style={styles.contextMeta}>
              🏛️ {item.context_data.author_university_short || item.context_data.author_university_full || 'N/A'}
              {'  '}• 🎓 {item.context_data.author_badge || 'N/A'}
            </Text>
          </View>
        )}

        {item.status === 'pending' && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.smallBtn, { backgroundColor: '#e2e8f0' }]}
              onPress={() => updateReportStatus(item.id, 'dismissed')}
            >
              <Text style={{ color: '#475569', fontWeight: 'bold' }}>Dismiss</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.smallBtn, { backgroundColor: '#dbeafe' }]}
              onPress={() => updateReportStatus(item.id, 'reviewed')}
            >
              <Text style={{ color: '#1d4ed8', fontWeight: 'bold' }}>Reviewed</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.smallBtn, { backgroundColor: '#fee2e2' }]}
              onPress={() => handleSuspend(item)}
            >
              <Text style={{ color: '#dc2626', fontWeight: 'bold' }}>Suspend User</Text>
            </TouchableOpacity>
          </View>
        )}

        {item.status === 'action_taken' && reported.is_suspended && (
          <TouchableOpacity
            style={[styles.smallBtn, { backgroundColor: '#dcfce7', marginTop: 10 }]}
            onPress={() => handleUnsuspend(item)}
          >
            <Text style={{ color: '#166534', fontWeight: 'bold', textAlign: 'center' }}>Unsuspend User</Text>
          </TouchableOpacity>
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
        <Text style={styles.headerTitle}>Reports Review</Text>
        <TouchableOpacity onPress={() => setShowAll(!showAll)} style={styles.filterToggle}>
          <Text style={styles.filterToggleText}>{showAll ? 'Pending Only' : 'Show All'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, reportTab === 'safety' && styles.tabBtnActive]}
          onPress={() => setReportTab('safety')}
        >
          <Text style={[styles.tabText, reportTab === 'safety' && styles.tabTextActive]}>
            🚨 Safety Reports
          </Text>
        </TouchableOpacity>
        {isSuperAdmin === true && (
          <TouchableOpacity
            style={[styles.tabBtn, reportTab === 'funzone' && styles.tabBtnActive]}
            onPress={() => setReportTab('funzone')}
          >
            <Text style={[styles.tabText, reportTab === 'funzone' && styles.tabTextActive]}>
              😂 Fun Zone Reports
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={reports}
          keyExtractor={(item) => item.id}
          renderItem={renderReport}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {reportTab === 'safety'
                ? 'No safety reports found.'
                : 'No Fun Zone reports found.'}
            </Text>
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
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  filterToggle: { padding: 6, backgroundColor: '#f1f5f9', borderRadius: 8 },
  filterToggleText: { fontSize: 12, color: '#8b5cf6', fontWeight: 'bold' },

  tabRow: {
    flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  tabBtn: {
    flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10,
    marginHorizontal: 4, backgroundColor: '#f1f5f9',
  },
  tabBtnActive: { backgroundColor: '#ede9fe' },
  tabText: { fontSize: 12, fontWeight: 'bold', color: '#64748b' },
  tabTextActive: { color: '#6d28d9' },

  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  card: {
    backgroundColor: '#fff', padding: 15, borderRadius: 15, marginBottom: 12,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  category: { fontSize: 13, fontWeight: 'bold', color: '#dc2626' },
  status: { fontSize: 11, fontWeight: 'bold', color: '#64748b' },
  description: { fontSize: 14, color: '#1e293b', marginBottom: 10, lineHeight: 20 },
  metaBox: { backgroundColor: '#f8fafc', padding: 10, borderRadius: 8, marginBottom: 10 },
  meta: { fontSize: 12, color: '#475569', marginBottom: 3 },
  bold: { fontWeight: 'bold', color: '#1e293b' },

  contextBox: {
    backgroundColor: '#fef9c3', padding: 12, borderRadius: 10, marginBottom: 10,
    borderWidth: 1, borderColor: '#fde047',
  },
  contextTitle: { fontSize: 12, fontWeight: 'bold', color: '#854d0e', marginBottom: 6 },
  contextText: { fontSize: 13, color: '#1e293b', fontStyle: 'italic', marginBottom: 8, lineHeight: 19 },
  contextMeta: { fontSize: 12, color: '#475569', marginBottom: 3 },

  actionRow: { flexDirection: 'row', justifyContent: 'space-between' },
  smallBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', marginHorizontal: 3 },
  emptyText: { textAlign: 'center', color: '#64748b', marginTop: 40 },
});