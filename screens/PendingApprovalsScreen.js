import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

export default function PendingApprovalsScreen({ navigation }) {
  const [pendingUsers, setPendingUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    React.useCallback(() => {
      fetchPending();
    }, [])
  );

  async function fetchPending() {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          *,
          university:university_id (name, short_name)
        `)
        .eq('is_approved', false)
        .in('account_type', ['teacher', 'ta'])
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPendingUsers(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleAction(userId, approve) {
    const actionText = approve ? 'Approve' : 'Reject';
    Alert.alert(
      `${actionText} Account`,
      `Are you sure you want to ${actionText.toLowerCase()} this account?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: actionText,
          style: approve ? 'default' : 'destructive',
          onPress: async () => {
            try {
              const updates = approve
                ? { is_approved: true }
                : { is_approved: false, is_suspended: true };

              const { error } = await supabase
                .from('profiles')
                .update(updates)
                .eq('id', userId);

              if (error) throw error;
              Alert.alert('Success', `Account ${approve ? 'approved' : 'rejected'}.`);
              fetchPending();
            } catch (err) {
              Alert.alert('Error', err.message);
            }
          }
        }
      ]
    );
  }

  const renderItem = ({ item }) => {
    const name = item.full_name || item.username || item.email;
    const uni = item.university?.short_name || item.university?.name || 'Unknown University';
    const roleLabel = item.account_type === 'ta' ? 'TA / Fellow' : 'Teacher';

    return (
      <View style={styles.card}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.meta}>@{item.username} • {item.email}</Text>
        <Text style={styles.meta}>🏛️ {uni} • 📚 {item.department || item.faculty}</Text>
        <Text style={styles.meta}>👨‍🏫 {roleLabel} • {item.designation || 'N/A'}</Text>
        
        <View style={styles.buttonRow}>
          <TouchableOpacity 
            style={[styles.btn, styles.rejectBtn]} 
            onPress={() => handleAction(item.id, false)}
          >
            <Text style={styles.rejectText}>Reject</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.btn, styles.approveBtn]} 
            onPress={() => handleAction(item.id, true)}
          >
            <Text style={styles.approveText}>Approve</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pending Approvals</Text>
        <View style={{ width: 50 }} />
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={pendingUsers}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No pending teacher/TA approvals.</Text>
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
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  card: {
    backgroundColor: '#fff', padding: 15, borderRadius: 15, marginBottom: 12,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  name: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  meta: { fontSize: 13, color: '#475569', marginTop: 4 },
  buttonRow: { flexDirection: 'row', marginTop: 12 },
  btn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  rejectBtn: { backgroundColor: '#fee2e2', marginRight: 10 },
  rejectText: { color: '#dc2626', fontWeight: 'bold' },
  approveBtn: { backgroundColor: '#10b981' },
  approveText: { color: '#fff', fontWeight: 'bold' },
  emptyText: { textAlign: 'center', color: '#64748b', marginTop: 40 },
});