import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, Modal, TextInput 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

const ROLES = [
  { key: 'advisor', label: '👨‍🏫 Advisor' },
  { key: 'president', label: '👑 President' },
  { key: 'general_secretary', label: '📝 General Secretary' },
  { key: 'committee', label: '🛡️ Committee Member' },
  { key: 'member', label: '👤 General Member' },
];

export default function ManageClubCommitteeScreen({ route, navigation }) {
  const { club } = route.params;
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [search, setSearch] = useState('');

  useFocusEffect(
    React.useCallback(() => {
      fetchMembers();
    }, [])
  );

  async function fetchMembers() {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('club_members')
        .select(`
          *,
          user:user_id (
            full_name, username, email, faculty, account_type
          )
        `)
        .eq('club_id', club.id)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setMembers(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function assignRole(memberId, newRole) {
    setModalVisible(false);
    try {
      const { error } = await supabase
        .from('club_members')
        .update({ role: newRole, status: 'approved' })
        .eq('id', memberId);

      if (error) throw error;
      Alert.alert('Updated ✅', 'Role updated successfully.');
      fetchMembers();
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  }

  async function removeMember(memberId) {
    Alert.alert('Remove Member', 'Are you sure you want to remove this member from the club?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('club_members').delete().eq('id', memberId);
          if (error) Alert.alert('Error', error.message);
          else fetchMembers();
        }
      }
    ]);
  }

  const filteredMembers = members.filter(m => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const u = m.user || {};
    return (
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q)
    );
  });

  const renderMember = ({ item }) => {
    const u = item.user || {};
    const displayName = u.full_name || u.username || 'User';
    const roleObj = ROLES.find(r => r.key === (item.role || 'member')) || ROLES[4];

    return (
      <View style={styles.card}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.meta}>@{u.username} • {u.faculty || 'N/A'}</Text>
          <Text style={styles.roleLabel}>{roleObj.label}</Text>
        </View>
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.roleBtn}
            onPress={() => { setSelectedMember(item); setModalVisible(true); }}
          >
            <Text style={styles.roleBtnText}>Change Role</Text>
          </TouchableOpacity>
          {item.user_id !== club.created_by && (
            <TouchableOpacity
              style={styles.removeBtn}
              onPress={() => removeMember(item.id)}
            >
              <Text style={styles.removeBtnText}>Remove</Text>
            </TouchableOpacity>
          )}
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
        <Text style={styles.headerTitle} numberOfLines={1}>Manage Committee</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search members..."
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={filteredMembers}
          keyExtractor={(item) => item.id}
          renderItem={renderMember}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.emptyText}>No members to manage.</Text>}
        />
      )}

      {/* Role Picker Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Assign Role</Text>
            <Text style={styles.modalSubtitle}>
              {selectedMember?.user?.full_name || selectedMember?.user?.username}
            </Text>

            {ROLES.map(r => (
              <TouchableOpacity
                key={r.key}
                style={[
                  styles.roleOption,
                  selectedMember?.role === r.key && styles.roleOptionActive
                ]}
                onPress={() => assignRole(selectedMember.id, r.key)}
              >
                <Text style={[
                  styles.roleOptionText,
                  selectedMember?.role === r.key && styles.roleOptionTextActive
                ]}>
                  {r.label}
                </Text>
              </TouchableOpacity>
            ))}

            <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  searchContainer: { padding: 15, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  searchInput: { backgroundColor: '#f1f5f9', borderRadius: 10, paddingHorizontal: 15, paddingVertical: 10, fontSize: 15, color: '#1e293b' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    padding: 14, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0',
  },
  name: { fontSize: 15, fontWeight: 'bold', color: '#1e293b' },
  meta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  roleLabel: { fontSize: 12, color: '#6d28d9', fontWeight: 'bold', marginTop: 4 },
  actions: { alignItems: 'flex-end' },
  roleBtn: { backgroundColor: '#ede9fe', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, marginBottom: 6 },
  roleBtnText: { color: '#6d28d9', fontSize: 12, fontWeight: 'bold' },
  removeBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  removeBtnText: { color: '#dc2626', fontSize: 12, fontWeight: 'bold' },
  emptyText: { textAlign: 'center', color: '#64748b', marginTop: 40 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '85%', backgroundColor: '#fff', borderRadius: 15, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', marginBottom: 4 },
  modalSubtitle: { fontSize: 13, color: '#64748b', marginBottom: 15 },
  roleOption: { padding: 12, borderRadius: 10, backgroundColor: '#f1f5f9', marginBottom: 8 },
  roleOptionActive: { backgroundColor: '#8b5cf6' },
  roleOptionText: { fontSize: 14, fontWeight: 'bold', color: '#334155' },
  roleOptionTextActive: { color: '#fff' },
  cancelBtn: { marginTop: 8, alignItems: 'center', paddingVertical: 10 },
  cancelBtnText: { color: '#64748b', fontWeight: 'bold' },
});