import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  TextInput, Alert, ActivityIndicator, Platform, Modal 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

export default function AdminManagementScreen({ navigation }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Faculty modal
  const [facultyModalVisible, setFacultyModalVisible] = useState(false);
  const [pendingUser, setPendingUser] = useState(null);
  const [facultyInput, setFacultyInput] = useState('');

  useFocusEffect(
    React.useCallback(() => {
      fetchUsers();
    }, [])
  );

  async function fetchUsers() {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id, full_name, username, email, role, account_type, faculty, department,
          is_admin, is_super_admin, moderator_university_id, moderator_faculty,
          university_id,
          university:university_id (name, short_name)
        `)
        .order('full_name', { ascending: true });

      if (error) throw error;
      setUsers(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  function openMakeModeratorModal(user) {
    if (user.is_super_admin) {
      return Alert.alert('Not Allowed', 'Super Admin cannot be modified.');
    }
    if (!user.university_id) {
      return Alert.alert('No University', 'This user has no university assigned.');
    }
    setPendingUser(user);
    setFacultyInput(user.moderator_faculty || '');
    setFacultyModalVisible(true);
  }

  async function confirmMakeModerator() {
    const user = pendingUser;
    const faculty = facultyInput.trim() || null;

    const { error } = await supabase
      .from('profiles')
      .update({
        is_admin: true,
        moderator_university_id: user.university_id,
        moderator_faculty: faculty,
      })
      .eq('id', user.id);

    setFacultyModalVisible(false);
    setPendingUser(null);

    if (error) Alert.alert('Error', error.message);
    else {
      Alert.alert(
        'Success',
        faculty
          ? `Moderator assigned for ${faculty}.`
          : 'University-wide moderator assigned.'
      );
      fetchUsers();
    }
  }

  async function removeModerator(user) {
    Alert.alert(
      'Remove Moderator',
      `Remove moderator privileges from ${user.full_name || user.username}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('profiles')
              .update({
                is_admin: false,
                moderator_university_id: null,
                moderator_faculty: null,
              })
              .eq('id', user.id);

            if (error) Alert.alert('Error', error.message);
            else {
              Alert.alert('Success', 'Moderator privileges removed.');
              fetchUsers();
            }
          }
        }
      ]
    );
  }

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
    );
  });

  const renderUser = ({ item }) => {
    const name = item.full_name || item.username || item.email;
    const uni = item.university?.short_name || item.university?.name || 'No University';
    const faculty = item.faculty || 'No Faculty';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.meta}>@{item.username} • {item.email}</Text>
            <Text style={styles.meta}>🏛️ {uni} • 📚 {faculty}</Text>
            <Text style={styles.meta}>🎓 {item.account_type}</Text>
          </View>
          {item.is_super_admin && (
            <View style={styles.superBadge}>
              <Text style={styles.superBadgeText}>👑 Super</Text>
            </View>
          )}
          {!item.is_super_admin && item.is_admin && (
            <View style={styles.modBadge}>
              <Text style={styles.modBadgeText}>🛡️ Moderator</Text>
            </View>
          )}
        </View>

        {!item.is_super_admin && (
          item.university_id ? (
            item.is_admin ? (
              <TouchableOpacity
                style={[styles.toggleBtn, styles.removeBtn]}
                onPress={() => removeModerator(item)}
              >
                <Text style={[styles.toggleBtnText, { color: '#dc2626' }]}>
                  Remove Moderator
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.toggleBtn, styles.promoteBtn]}
                onPress={() => openMakeModeratorModal(item)}
              >
                <Text style={styles.toggleBtnText}>Make Moderator</Text>
              </TouchableOpacity>
            )
          ) : (
            <View style={[styles.toggleBtn, { backgroundColor: '#e2e8f0' }]}>
              <Text style={[styles.toggleBtnText, { color: '#64748b' }]}>
                No University Assigned
              </Text>
            </View>
          )
        )}
        
        {item.is_admin && !item.is_super_admin && item.moderator_faculty && (
          <Text style={styles.scopeText}>Scope: {item.moderator_faculty} only</Text>
        )}
        {item.is_admin && !item.is_super_admin && !item.moderator_faculty && (
          <Text style={styles.scopeText}>Scope: University-wide</Text>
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
        <Text style={styles.headerTitle}>Manage Moderators</Text>
        <View style={{ width: 50 }} />
      </View>

      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, username, email..."
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
        />
      </View>

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#8b5cf6" />
        </View>
      ) : (
        <FlatList
          data={filteredUsers}
          keyExtractor={(item) => item.id}
          renderItem={renderUser}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.emptyText}>No users found.</Text>}
        />
      )}

      {/* Faculty Modal */}
      <Modal
        visible={facultyModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setFacultyModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Assign Moderator Scope</Text>
            <Text style={styles.modalSubtitle}>
              User: {pendingUser?.full_name || pendingUser?.username}
            </Text>
            <Text style={styles.modalSubtitle}>
              University: {pendingUser?.university?.name || 'N/A'}
            </Text>

            <Text style={styles.label}>Faculty (leave empty for university-wide)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Science / Business Studies"
              placeholderTextColor="#94a3b8"
              value={facultyInput}
              onChangeText={setFacultyInput}
            />
            <Text style={styles.hintText}>
              💡 খালি রাখলে মডারেটর পুরো বিশ্ববিদ্যালয়ের জন্য ক্ষমতা পাবে। ফ্যাকাল্টি লিখলে শুধু সেই ফ্যাকাল্টির ইউজারদের নিয়ন্ত্রণ করবে।
            </Text>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setFacultyModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={confirmMakeModerator}
              >
                <Text style={styles.confirmBtnText}>Confirm</Text>
              </TouchableOpacity>
            </View>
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
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  searchContainer: {
    padding: 15, backgroundColor: '#fff',
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  searchInput: {
    backgroundColor: '#f1f5f9', borderRadius: 10, paddingHorizontal: 15,
    paddingVertical: 10, fontSize: 15, color: '#1e293b',
  },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  card: {
    backgroundColor: '#fff', padding: 15, borderRadius: 15, marginBottom: 12,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  name: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  meta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  superBadge: { backgroundColor: '#ede9fe', padding: 6, borderRadius: 8, marginLeft: 8 },
  superBadgeText: { fontSize: 11, fontWeight: 'bold', color: '#6d28d9' },
  modBadge: { backgroundColor: '#e0f2fe', padding: 6, borderRadius: 8, marginLeft: 8 },
  modBadgeText: { fontSize: 11, fontWeight: 'bold', color: '#0369a1' },
  toggleBtn: { paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  promoteBtn: { backgroundColor: '#8b5cf6' },
  removeBtn: { backgroundColor: '#fee2e2' },
  toggleBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  scopeText: { fontSize: 11, color: '#8b5cf6', marginTop: 6, fontStyle: 'italic' },
  emptyText: { textAlign: 'center', color: '#64748b', marginTop: 40 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '90%', backgroundColor: '#fff', borderRadius: 15, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', marginBottom: 8 },
  modalSubtitle: { fontSize: 13, color: '#475569', marginBottom: 4 },
  label: { fontSize: 13, fontWeight: 'bold', color: '#475569', marginTop: 15, marginBottom: 6 },
  modalInput: {
    backgroundColor: '#f1f5f9', borderRadius: 10, paddingHorizontal: 12,
    paddingVertical: 10, fontSize: 15, color: '#1e293b',
  },
  hintText: { fontSize: 11, color: '#64748b', marginTop: 8, lineHeight: 16 },
  modalButtons: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 20 },
  cancelBtn: { paddingVertical: 10, paddingHorizontal: 20, marginRight: 8 },
  cancelBtnText: { color: '#64748b', fontWeight: 'bold' },
  confirmBtn: { backgroundColor: '#8b5cf6', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10 },
  confirmBtnText: { color: '#fff', fontWeight: 'bold' },
});